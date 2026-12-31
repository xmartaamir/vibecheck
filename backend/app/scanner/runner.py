"""Runs one scan through 8 steps, updating status/progress/current_step in
the DB at each step so the frontend polls real progress."""
import datetime as dt

from ..db import SessionLocal
from ..config import settings
from ..models import Alert, Finding, Scan, audit, utcnow
from ..safe_engine import BlockedError, FetchError
from ..scoring import compute_score
from . import backups, cookies, cors, exposed_files, headers, secrets, source_maps, tls
from .common import ScanContext

STEPS = ["connecting", "headers", "tls", "cookies", "cors",
         "exposed files", "secrets", "report"]


def _set_step(db, scan, index):
    scan.current_step = STEPS[index]
    scan.progress = round((index + 1) / len(STEPS) * 100)
    db.commit()


def run_scan(scan_id):
    db = SessionLocal()
    try:
        scan = db.get(Scan, scan_id)
        if scan is None:
            return
        domain = scan.domain
        # Re-enforce verification at run time too (expiry between queue/run).
        if not domain.verified:
            scan.status = "failed"
            scan.error = "Domain is not verified (or verification expired)"
            scan.completed_at = utcnow()
            db.commit()
            audit(db, "scan_failed", domain.hostname, scan.error, user_id=scan.user_id)
            return
        scan.status = "running"
        db.commit()
        audit(db, "scan_started", domain.hostname, f"scan {scan.id}", user_id=scan.user_id)
        ctx = ScanContext(domain=domain)
        findings = []
        try:
            _set_step(db, scan, 0)  # connecting
            ctx.homepage = ctx.fetch("/")
            _set_step(db, scan, 1)
            findings += headers.check(ctx)
            _set_step(db, scan, 2)
            findings += tls.check(ctx)
            _set_step(db, scan, 3)
            findings += cookies.check(ctx)
            _set_step(db, scan, 4)
            findings += cors.check(ctx)
            _set_step(db, scan, 5)  # exposed files (+ backups + source maps)
            findings += exposed_files.check(ctx)
            findings += backups.check(ctx)
            findings += source_maps.check(ctx)
            _set_step(db, scan, 6)
            findings += secrets.check(ctx)
        except BlockedError as exc:
            scan.status = "failed"
            scan.error = f"Blocked by safety policy: {exc}"
            scan.completed_at = utcnow()
            db.commit()
            audit(db, "blocked_request", domain.hostname, str(exc), user_id=scan.user_id)
            audit(db, "scan_failed", domain.hostname, scan.error, user_id=scan.user_id)
            return
        except FetchError as exc:
            scan.status = "failed"
            scan.error = str(exc)
            scan.completed_at = utcnow()
            db.commit()
            audit(db, "scan_failed", domain.hostname, scan.error, user_id=scan.user_id)
            return
        _set_step(db, scan, 7)  # report
        for f in findings:
            db.add(Finding(scan_id=scan.id, **f))
        scan.score = compute_score(findings)
        scan.status = "done"
        scan.progress = 100
        scan.completed_at = utcnow()
        db.commit()
        audit(db, "scan_completed", domain.hostname,
              f"scan {scan.id} score {scan.score} findings {len(findings)}", user_id=scan.user_id)
        if scan.user_id:
            db.add(Alert(user_id=scan.user_id, scan_id=scan.id, kind="scan_completed",
                         message=f"Scan of {domain.hostname} finished: score {scan.score}/100, {len(findings)} findings",
                         channel="in_app", status="recorded"))
            # Email alert record: actually sent only when SMTP is configured.
            db.add(Alert(user_id=scan.user_id, scan_id=scan.id, kind="scan_completed_email",
                         message=f"Email alert for {domain.hostname} score {scan.score}/100",
                         channel="email",
                         status="pending_smtp" if not settings.smtp_host else "queued"))
            db.commit()
    finally:
        db.close()
