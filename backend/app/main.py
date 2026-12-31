"""VibeCheck API Phase 3: accounts, plan gating, PDF, schedules, alerts.
Verified-domain + SSRF safety from Phase 2 unchanged."""
import datetime as dt
import ipaddress
import re
import secrets as secrets_module

from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Header, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session

from . import verification
from .config import settings
from .db import SessionLocal, get_db, init_db
from .auth import create_magic_token, create_token, current_user, decode_token, hash_password, user_out, verify_password
from .models import DISCLAIMER, Alert, AuditLog, Domain, Finding, Scan, Schedule, User, audit, utcnow
from .pdf_report import build_pdf
from .queueing import enqueue_scan
from .scoring import risk_band, severity_counts

@asynccontextmanager
async def lifespan(_app):
    try:
        init_db()
        seed_demo_domain()
        seed_owner_account()
    except Exception:
        pass  # health still answers; DB routes surface the error
    yield


app = FastAPI(title="VibeCheck API", version="0.3.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:4173", "http://127.0.0.1:4173"],
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["*"],
)

HOSTNAME_RE = re.compile(
    r"^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$")


class DomainCreate(BaseModel):
    hostname: str


class VerifyRequest(BaseModel):
    method: str  # "dns" | "http"


class ScanCreate(BaseModel):
    domain_id: int


class AuthRequest(BaseModel):
    email: str
    password: str
    name: str = ""


class ScheduleCreate(BaseModel):
    domain_id: int
    interval_hours: int = 24


class UpgradeRequest(BaseModel):
    plan: str = "basic"


PLANS = {"basic": 30, "standard": 80, "premium": 150, "enterprise": 0}  # enterprise = custom/owner, price on request
ORDER_EMAIL = "akbus.1318855@gmail.com"


def own_domain(db, user, domain_id):
    d = db.get(Domain, domain_id)
    if d is None or (d.user_id not in (None, user.id)):
        raise HTTPException(404, "Domain not found")
    if d.user_id is None and not d.is_demo:
        raise HTTPException(404, "Domain not found")
    return d


def own_scan(db, user, scan_id):
    scan = db.get(Scan, scan_id)
    if scan is None or scan.user_id != user.id:
        raise HTTPException(404, "Scan not found")
    return scan


def require_paid(user, feature):
    if not user.is_paid:
        raise HTTPException(403, f"{feature} is a paid-plan feature. Upgrade to unlock it.")


def parse_hostname(raw):
    """Return (hostname, scheme, port, is_demo). Real domains: https/443,
    no scheme/path/port. In TEST MODE only, the configured demo host may be
    given as host[:port] and is reached over http."""
    value = (raw or "").strip().lower().rstrip(".")
    if not value or "://" in value or "/" in value or "@" in value or " " in value:
        raise HTTPException(400, "Enter a bare hostname like example.com (no https:// or path)")
    host, port = value, None
    if ":" in value:
        host, _, port_str = value.rpartition(":")
        if not port_str.isdigit():
            raise HTTPException(400, "Invalid port in hostname")
        port = int(port_str)
    if settings.test_mode and host == settings.demo_hostname:
        return host, "http", port or settings.demo_port, True
    if port is not None:
        raise HTTPException(400, "Ports are not allowed; enter a bare hostname")
    try:
        ipaddress.ip_address(host)
        raise HTTPException(400, "IP addresses cannot be verified; enter a domain name")
    except ValueError:
        pass
    if not HOSTNAME_RE.match(host):
        raise HTTPException(400, "That does not look like a valid domain name")
    return host, "https", 443, False


def domain_out(d: Domain):
    return {
        "id": d.id,
        "hostname": d.hostname,
        "token": d.token,
        "verified": d.verified,
        "verified_at": d.verified_at.isoformat() if d.verified_at else None,
        "expires_at": d.expires_at.isoformat() if d.expires_at else None,
        "created_at": d.created_at.isoformat() if d.created_at else None,
        "is_demo": bool(d.is_demo),
        "dns_txt": {
            "name": verification.dns_txt_name(d.hostname),
            "value": verification.dns_txt_value(d.token),
        },
        "well_known": {
            "url": f"{d.scheme}://{d.hostname}/.well-known/vibecheck.txt",
            "content": d.token,
        },
    }


def scan_out(s: Scan):
    return {
        "id": s.id,
        "domain_id": s.domain_id,
        "domain": s.domain.hostname if s.domain else None,
        "status": s.status,
        "progress": s.progress,
        "current_step": s.current_step,
        "score": s.score,
        "risk_band": risk_band(s.score),
        "error": s.error,
        "created_at": s.created_at.isoformat() if s.created_at else None,
        "completed_at": s.completed_at.isoformat() if s.completed_at else None,
    }


def seed_demo_domain():
    """TEST MODE ONLY: seed the demo domain pre-verified, clearly labelled.
    Never runs in production (test mode defaults off)."""
    if not settings.test_mode:
        return
    db = SessionLocal()
    try:
        existing = db.query(Domain).filter_by(
            hostname=settings.demo_hostname, is_demo=True).first()
        if existing:
            existing.port = settings.demo_port
            existing.verified_at = utcnow()
            db.commit()
            return
        demo = Domain(
            hostname=settings.demo_hostname, scheme="http",
            port=settings.demo_port, is_demo=True,
            token=secrets_module.token_urlsafe(32), verified_at=utcnow(),
        )
        db.add(demo)
        db.commit()
        audit(db, "demo_domain_seeded", demo.hostname,
              "TEST MODE: demo domain seeded verified (labelled is_demo)")
    finally:
        db.close()



def seed_owner_account():
    """Owner enterprise account: set VIBECHECK_OWNER_EMAIL in production.
    Same email+password as every tool when VIBECHECK_OWNER_PASSWORD_HASH
    is set (hash only); otherwise random/unknown + private magic link."""
    email = settings.owner_email
    if not email:
        return
    db = SessionLocal()
    try:
        user = db.query(User).filter_by(email=email).first()
        if user is None:
            user = User(email=email, name="Aamir Khan",
                        password_hash=settings.owner_password_hash or hash_password(secrets_module.token_urlsafe(32)))
            db.add(user)
        elif settings.owner_password_hash:
            user.password_hash = settings.owner_password_hash
        user.plan, user.plan_name = "paid", "enterprise"
        db.commit()
    finally:
        db.close()


class MagicRequest(BaseModel):
    token: str


@app.post("/api/admin/owner-magic-link")
def owner_magic_link(x_admin_key: str = Header(default=""),
                     db: Session = Depends(get_db)):
    """Generate a private 30-minute owner login link. Admin key required;
    deliver the link to the owner privately only, never publish it."""
    if not settings.admin_key or x_admin_key != settings.admin_key:
        raise HTTPException(403, "Admin key required")
    if not settings.owner_email:
        raise HTTPException(400, "Set VIBECHECK_OWNER_EMAIL first")
    seed_owner_account()
    user = db.query(User).filter_by(email=settings.owner_email).first()
    return {"email": user.email, "plan_name": user.plan_name,
            "magic_token": create_magic_token(user), "expires_minutes": 30}


@app.post("/api/auth/magic")
def magic_login(payload: MagicRequest, db: Session = Depends(get_db)):
    data = decode_token(payload.token)
    if not data or data.get("purpose") != "magic_login":
        raise HTTPException(401, "Invalid or expired login link")
    user = db.get(User, data["sub"])
    if user is None:
        raise HTTPException(401, "Invalid or expired login link")
    audit(db, "owner_magic_login", "", user.email, user_id=user.id)
    return {"token": create_token(user), "user": user_out(user)}


@app.post("/api/auth/register", status_code=201)
def register(payload: AuthRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(400, "Enter a valid email address")
    if len(payload.password) < 8:
        raise HTTPException(400, "Password must be at least 8 characters")
    if db.query(User).filter_by(email=email).first():
        raise HTTPException(409, "An account with this email already exists. Please log in.")
    user = User(email=email, name=payload.name.strip()[:120],
                password_hash=hash_password(payload.password))
    db.add(user); db.commit(); db.refresh(user)
    audit(db, "user_registered", "", email, user_id=user.id)
    return {"token": create_token(user), "user": user_out(user)}


@app.post("/api/auth/login")
def login(payload: AuthRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter_by(email=payload.email.strip().lower()).first()
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(401, "Invalid email or password")
    audit(db, "user_login", "", user.email, user_id=user.id)
    return {"token": create_token(user), "user": user_out(user)}


@app.get("/api/auth/me")
def me(user: User = Depends(current_user)):
    return user_out(user)


@app.post("/api/admin/users/{user_id}/plan")
def admin_set_plan(user_id: int, payload: UpgradeRequest,
                   x_admin_key: str = Header(default=""),
                   db: Session = Depends(get_db)):
    """Owner-only plan activation after private payment (no fake checkout)."""
    if not settings.admin_key or x_admin_key != settings.admin_key:
        raise HTTPException(403, "Admin key required")
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(404, "User not found")
    if payload.plan == "free":
        user.plan, user.plan_name = "free", "free"
    elif payload.plan in PLANS:
        user.plan, user.plan_name = "paid", payload.plan
    else:
        raise HTTPException(400, "plan must be free|basic|standard|premium|enterprise")
    db.commit(); db.refresh(user)
    audit(db, "plan_changed", "", f"{user.email} -> {user.plan_name}", user_id=user.id)
    return user_out(user)


@app.post("/api/billing/upgrade-request")
def upgrade_request(payload: UpgradeRequest, user: User = Depends(current_user),
                    db: Session = Depends(get_db)):
    plan = payload.plan.lower()
    if plan not in PLANS:
        raise HTTPException(400, "plan must be basic|standard|premium|enterprise")
    subject = f"VibeCheck {plan.capitalize()} plan order" + (f" (${PLANS[plan]})" if PLANS[plan] else " (custom)")
    price_label = f"${PLANS[plan]}" if PLANS[plan] else "custom pricing"
    body = (f"Hi, I want to upgrade my VibeCheck account ({user.email}) "
            f"to the {plan.capitalize()} plan ({price_label}). "
            "Please send me the payment link and next steps.")
    db.add(Alert(user_id=user.id, kind="upgrade_request",
                 message=f"{plan} {price_label} order requested", status="recorded"))
    db.commit()
    audit(db, "upgrade_requested", "", f"{plan} {price_label}", user_id=user.id)
    return {"order_email": ORDER_EMAIL, "subject": subject, "body": body,
            "plan": plan, "price_usd": PLANS[plan]}


@app.get("/api/health")
def health():
    return {"status": "ok", "test_mode": settings.test_mode}


@app.get("/api/stats")
def stats(user: User = Depends(current_user), db: Session = Depends(get_db)):
    domains = db.query(Domain).filter((Domain.user_id == user.id) | (Domain.is_demo.is_(True))).all()
    recent = db.query(Scan).filter(Scan.user_id == user.id).order_by(Scan.created_at.desc()).limit(10 if user.is_paid else 1).all()
    trend_rows = (
        db.query(func.date(Scan.created_at), func.avg(Scan.score))
        .filter(Scan.status == "done", Scan.score.isnot(None), Scan.user_id == user.id)
        .group_by(func.date(Scan.created_at))
        .order_by(func.date(Scan.created_at))
        .all()
    )
    return {
        "verified_domains": sum(1 for d in domains if d.verified),
        "total_scans": db.query(Scan).filter(Scan.user_id == user.id).count(),
        "plan": user.plan, "plan_name": user.plan_name,
        "findings_found": db.query(Finding).join(Scan).filter(Scan.user_id == user.id).count(),
        "recent_scans": [
            {"id": s.id, "domain": s.domain.hostname if s.domain else None,
             "status": s.status, "score": s.score,
             "created_at": s.created_at.isoformat() if s.created_at else None}
            for s in recent
        ],
        "trend": [
            {"date": str(day), "score": round(float(avg), 1)}
            for day, avg in trend_rows
        ],
    }


@app.post("/api/domains", status_code=201)
def create_domain(payload: DomainCreate, user: User = Depends(current_user), db: Session = Depends(get_db)):
    hostname, scheme, port, is_demo = parse_hostname(payload.hostname)
    existing = db.query(Domain).filter_by(hostname=hostname, port=port).filter(
        (Domain.user_id == user.id) | (Domain.is_demo.is_(True))).first()
    if existing:
        return domain_out(existing)
    if not user.is_paid and not is_demo:
        owned = db.query(Domain).filter(Domain.user_id == user.id, Domain.is_demo.is_(False)).count()
        if owned >= 1:
            raise HTTPException(403, "Free plan includes 1 domain. Upgrade for more domains.")
    domain = Domain(
        hostname=hostname, scheme=scheme, port=port, is_demo=is_demo,
        token=secrets_module.token_urlsafe(32), user_id=None if is_demo else user.id,
    )
    db.add(domain)
    db.commit()
    db.refresh(domain)
    audit(db, "domain_created", hostname, f"domain {domain.id}", user_id=user.id)
    return domain_out(domain)


@app.get("/api/domains")
def list_domains(user: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.query(Domain).filter((Domain.user_id == user.id) | (Domain.is_demo.is_(True))).order_by(Domain.created_at).all()
    return [domain_out(d) for d in rows]


@app.post("/api/domains/{domain_id}/verify")
def verify_domain(domain_id: int, payload: VerifyRequest,
                  user: User = Depends(current_user), db: Session = Depends(get_db)):
    domain = own_domain(db, user, domain_id)
    # "well_known"/"file" are accepted aliases for the HTTP file check so an
    # older cached frontend cannot break verification with a naming mismatch.
    method = {"well_known": "http", "file": "http"}.get(payload.method, payload.method)
    if method not in ("dns", "http"):
        raise HTTPException(400, "method must be 'dns' or 'http'")
    audit(db, "verification_attempt", domain.hostname, f"method={method}", user_id=user.id)
    ok, detail = (verification.verify_dns(domain) if method == "dns"
                  else verification.verify_http(domain))
    if not ok:
        audit(db, "verification_failed", domain.hostname, detail, user_id=user.id)
        raise HTTPException(400, detail)
    domain.verified_at = utcnow()
    db.commit()
    db.refresh(domain)
    audit(db, "verification_success", domain.hostname, detail, user_id=user.id)
    return domain_out(domain)


@app.post("/api/scans", status_code=201)
def create_scan(payload: ScanCreate, user: User = Depends(current_user), db: Session = Depends(get_db)):
    domain = own_domain(db, user, payload.domain_id)
    if not domain.verified:
        audit(db, "scan_rejected_unverified", domain.hostname,
              "scan refused: domain unverified or verification expired")
        raise HTTPException(
            403, "Domain is not verified (or verification expired after 30 days). "
                 "Verify ownership before scanning.")
    now = utcnow()
    recent = (db.query(Scan).filter(Scan.domain_id == domain.id)
              .order_by(Scan.created_at.desc()).all())
    if recent:
        last = recent[0].created_at
        if last.tzinfo is None:
            last = last.replace(tzinfo=dt.timezone.utc)
        wait = settings.min_scan_interval_seconds - (now - last).total_seconds()
        if wait > 0:
            raise HTTPException(429, f"Please wait {int(wait) + 1}s before scanning this domain again")
    hour_ago = now - dt.timedelta(hours=1)
    in_hour = sum(1 for s in recent
                  if (s.created_at.replace(tzinfo=dt.timezone.utc)
                      if s.created_at.tzinfo is None else s.created_at) > hour_ago)
    if in_hour >= settings.max_scans_per_hour:
        raise HTTPException(429, "Hourly scan limit reached for this domain")
    scan = Scan(domain_id=domain.id, user_id=user.id, status="queued", progress=0,
                current_step="queued")
    db.add(scan)
    db.commit()
    db.refresh(scan)
    audit(db, "scan_created", domain.hostname, f"scan {scan.id}", user_id=user.id)
    enqueue_scan(scan.id)
    db.refresh(scan)
    return scan_out(scan)


@app.get("/api/scans")
def list_scans(user: User = Depends(current_user), db: Session = Depends(get_db)):
    scans = db.query(Scan).filter(Scan.user_id == user.id).order_by(Scan.created_at.desc()).limit(100 if user.is_paid else 1).all()
    return [scan_out(s) for s in scans]


@app.get("/api/scans/{scan_id}")
def get_scan(scan_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    scan = own_scan(db, user, scan_id)
    findings = sorted(scan.findings,
                      key=lambda f: {"critical": 0, "high": 1, "medium": 2, "low": 3}
                      .get(f.severity, 4))
    out = scan_out(scan)
    if user.is_paid:
        out["findings"] = [
            {"id": f.id, "severity": f.severity, "title": f.title,
             "evidence": f.evidence, "risk": f.risk, "fix_steps": f.fix_steps,
             "ai_fix_prompt": f.ai_fix_prompt}
            for f in findings
        ]
        out["plan_limited"] = False
    else:  # Free: summary only (titles + severity), full detail is paid
        out["findings"] = [{"id": f.id, "severity": f.severity, "title": f.title}
                           for f in findings]
        out["plan_limited"] = True
    out["severity_counts"] = severity_counts(findings)
    out["disclaimer"] = DISCLAIMER
    return out


@app.get("/api/audit-log")
def audit_log(user: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.query(AuditLog).filter(AuditLog.user_id == user.id).order_by(AuditLog.created_at.desc()).limit(200).all()
    return [
        {"id": r.id, "event": r.event, "domain": r.domain, "detail": r.detail,
         "created_at": r.created_at.isoformat() if r.created_at else None}
        for r in rows
    ]


@app.get("/api/scans/{scan_id}/pdf")
def scan_pdf(scan_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_paid(user, "Branded PDF report")
    scan = own_scan(db, user, scan_id)
    findings = sorted(scan.findings, key=lambda f: {"critical":0,"high":1,"medium":2,"low":3}.get(f.severity,4))
    pdf = build_pdf(scan, findings, severity_counts(findings), user)
    audit(db, "pdf_downloaded", scan.domain.hostname if scan.domain else "", f"scan {scan.id}", user_id=user.id)
    return Response(content=pdf, media_type="application/pdf",
                    headers={"Content-Disposition": f'attachment; filename="vibecheck-report-{scan.id}.pdf"'})


def schedule_out(sch):
    return {"id": sch.id, "domain_id": sch.domain_id,
            "domain": sch.domain.hostname if sch.domain else None,
            "interval_hours": sch.interval_hours, "enabled": sch.enabled,
            "next_run_at": sch.next_run_at.isoformat() if sch.next_run_at else None,
            "last_run_at": sch.last_run_at.isoformat() if sch.last_run_at else None}


@app.get("/api/schedules")
def list_schedules(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return [schedule_out(s) for s in db.query(Schedule).filter(Schedule.user_id == user.id).all()]


@app.post("/api/schedules", status_code=201)
def create_schedule(payload: ScheduleCreate, user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_paid(user, "Scheduled scans")
    domain = own_domain(db, user, payload.domain_id)
    if payload.interval_hours not in (6, 12, 24, 72, 168):
        raise HTTPException(400, "interval_hours must be 6, 12, 24, 72 or 168")
    sch = Schedule(user_id=user.id, domain_id=domain.id,
                   interval_hours=payload.interval_hours,
                   next_run_at=utcnow() + dt.timedelta(hours=payload.interval_hours))
    db.add(sch); db.commit(); db.refresh(sch)
    audit(db, "schedule_created", domain.hostname, f"every {payload.interval_hours}h", user_id=user.id)
    return schedule_out(sch)


@app.delete("/api/schedules/{schedule_id}")
def delete_schedule(schedule_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    sch = db.get(Schedule, schedule_id)
    if sch is None or sch.user_id != user.id:
        raise HTTPException(404, "Schedule not found")
    db.delete(sch); db.commit()
    return {"deleted": schedule_id}


def run_due_schedules(db):
    """Create scans for due schedules + alert records. Returns count."""
    now = utcnow(); created = 0
    for sch in db.query(Schedule).filter(Schedule.enabled.is_(True)).all():
        nxt = sch.next_run_at
        if nxt is not None and nxt.tzinfo is None:
            nxt = nxt.replace(tzinfo=dt.timezone.utc)
        if nxt and nxt <= now and sch.domain and sch.domain.verified:
            scan = Scan(domain_id=sch.domain_id, user_id=sch.user_id,
                        status="queued", progress=0, current_step="queued", scheduled=True)
            db.add(scan); db.commit(); db.refresh(scan)
            sch.last_run_at = now
            sch.next_run_at = now + dt.timedelta(hours=sch.interval_hours)
            db.add(Alert(user_id=sch.user_id, scan_id=scan.id, kind="scheduled_scan",
                         message=f"Scheduled scan started for {sch.domain.hostname}", status="recorded"))
            db.commit()
            audit(db, "scheduled_scan_created", sch.domain.hostname, f"scan {scan.id}", user_id=sch.user_id)
            enqueue_scan(scan.id)
            created += 1
    return created


@app.post("/api/schedules/run-due")
def run_due(user: User = Depends(current_user), db: Session = Depends(get_db)):
    require_paid(user, "Scheduled scans")
    return {"created": run_due_schedules(db)}


@app.get("/api/alerts")
def list_alerts(user: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.query(Alert).filter(Alert.user_id == user.id).order_by(Alert.created_at.desc()).limit(100).all()
    return [{"id": a.id, "scan_id": a.scan_id, "kind": a.kind, "message": a.message,
             "channel": a.channel, "status": a.status,
             "created_at": a.created_at.isoformat() if a.created_at else None} for a in rows]


# --- Single-service production serving (Render free tier) -------------------
# The root Dockerfile builds the React frontend into ./static next to the
# backend; FastAPI serves it on the same origin as /api, so one free web
# service runs the whole tool. Locally (no static/ dir) this is a no-op and
# Vite dev on :5173 works as before. Registered last so /api wins.
import os as _os

from fastapi.responses import FileResponse as _FileResponse
from fastapi.staticfiles import StaticFiles as _StaticFiles

_STATIC_DIR = _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))), "static")
if _os.path.isdir(_STATIC_DIR):
    _assets = _os.path.join(_STATIC_DIR, "assets")
    if _os.path.isdir(_assets):
        app.mount("/assets", _StaticFiles(directory=_assets), name="assets")
    _fonts = _os.path.join(_STATIC_DIR, "fonts")
    if _os.path.isdir(_fonts):
        app.mount("/fonts", _StaticFiles(directory=_fonts), name="fonts")

    @app.get("/{full_path:path}", include_in_schema=False)
    def spa_fallback(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(404, "Not found")
        candidate = _os.path.normpath(_os.path.join(_STATIC_DIR, full_path))
        if candidate.startswith(_STATIC_DIR) and _os.path.isfile(candidate):
            return _FileResponse(candidate)
        return _FileResponse(_os.path.join(_STATIC_DIR, "index.html"))
