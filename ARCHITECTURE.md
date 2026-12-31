# VibeCheck — Architecture (Phase 1 + Phase 2)

VibeCheck is a read-only external security scanner for AI-built websites.
Phase 1 = architecture/threat model. Phase 2 = ownership verification +
scanner core. **No accounts, payments, or PDF reports in this phase.**
A clean result never means "secure" — the API returns that disclaimer with
every scan.

## Diagram

```
Browser (React/Vite :5173)
   |  REST /api/*  (CORS: localhost:5173 only)
   v
FastAPI backend (:8000) ---- PostgreSQL (domains, scans, findings, audit_log)
   |                              ^
   | enqueue (Redis/RQ)           | status/progress per step (frontend polls)
   v                              |
RQ worker ------------------------+
   |
   |  SSRF-safe engine ONLY (GET/HEAD/OPTIONS, verified host, pinned IP,
   |  TLS SNI + cert verification, redirects revalidated, 2MB cap)
   v
Verified target website        (demo-site, test profile only, is weak on purpose)
```

If Redis is unreachable (local dev/tests), scans run in a background thread
inside the API process instead — same DB progress updates either way. This
fallback is for development; production should run the worker.

## Folder tree

```
vibecheck/
  docker-compose.yml        db, redis, backend, worker, frontend, demo-site (profile: test)
  ARCHITECTURE.md           this file
  BACKEND_README.md         exact run/test commands
  backend/
    Dockerfile  requirements.txt  worker.py   (RQ worker entry point)
    app/
      main.py               API routes + contract
      config.py             env settings (test mode OFF by default)
      db.py  models.py      SQLAlchemy (Postgres; SQLite via DATABASE_URL)
      verification.py       DNS TXT + /.well-known/vibecheck.txt
      safe_engine.py        SSRF-safe pinned-IP HTTP engine
      queueing.py           Redis/RQ enqueue + inline fallback
      scoring.py            score formula + risk band
      scanner/
        runner.py           8 steps, DB progress per step
        headers.py tls.py cookies.py cors.py
        exposed_files.py backups.py source_maps.py secrets.py
    tests/                  pytest (SQLite + test mode + demo fixture)
  demo/
    server.py  Dockerfile   deliberately weak site, FAKE pattern-matching secrets
  frontend/                 built separately (React/Vite)
```

## Ownership verification

`POST /api/domains {hostname}` creates a domain with a
`secrets.token_urlsafe(32)` token. The owner proves control by either:

- **DNS TXT**: record `_vibecheck.<host>` = `vibecheck-verify=<token>`
  (checked with dnspython), or
- **HTTP file**: `https://<host>/.well-known/vibecheck.txt` containing the
  token — fetched through the same SSRF-safe engine as scans.

Verification lasts **30 days** (`verified_at` + 30d = `expires_at`), enforced
server-side when a scan is created **and** again when the worker runs it.
Unverified/expired → `403`. No scan ever runs against an unverified host.

## Scan steps and checks

8 steps, progress written to the DB at each: `connecting, headers, tls,
cookies, cors, exposed files, secrets, report`.

| Module | Checks |
|---|---|
| headers | CSP, HSTS, X-Frame-Options/frame-ancestors, X-Content-Type-Options, Referrer-Policy, Permissions-Policy |
| tls | Plain HTTP, cert expiry (<30d / expired), hostname match, protocol < TLS 1.2 (pinned-IP connect, SNI = hostname) |
| cookies | Secure / HttpOnly / SameSite on each `Set-Cookie` |
| cors | `OPTIONS` with `Origin: https://evil.example`; reflected/`*` ACAO, credentials combination |
| exposed_files | `/.env`, `/.git/HEAD`, `/.git/config`, `/.svn/entries`, config backups — **content-confirmed** (e.g. `KEY=` lines, `ref: refs/`) |
| backups | `/backup.sql`, `/db.sql`, `/backup.zip`, … — SQL-dump markers / `PK` / gzip magic confirmed |
| source_maps | `sourceMappingURL` in linked JS + common `*.js.map` paths, JSON `sources` confirmed |
| secrets | Homepage HTML + same-host linked JS (≤10 files): AWS, Stripe `sk_live`, GitHub `ghp_`, private keys, Slack, Google API, generic high-entropy `api_key=`, Supabase `service_role` JWT. Evidence masked (`sk_l••••`). Publishable `pk_live/pk_test` and Supabase **anon** keys are public by design and never flagged |

Each finding: `severity, title, evidence (masked), risk, fix_steps,
ai_fix_prompt` (paste-ready plain-language prompt for an AI coding tool).

## Score

`score = max(0, 100 − (critical×25 + high×15 + medium×8 + low×3))`

Risk band: ≥90 low, ≥70 medium, ≥40 high, <40 critical.

## Threat model

| Threat | Mitigation |
|---|---|
| Scanning sites you don't own (abuse/DoS-by-proxy) | Ownership verification required, 30-day expiry, server-enforced at create + run; per-domain rate limit (min 30s between scans, max 10/hour, DB-counted) |
| SSRF to internal services / cloud metadata | Resolve **all** IPs; block if **any** is private/loopback/link-local/reserved/multicast/unspecified or `169.254.169.254` (fail closed vs DNS rebinding); connect to the validated pinned IP with Host header + TLS SNI/cert hostname verification, so checked address = contacted address |
| Redirect-based SSRF | Max 3 redirects, same exact hostname only, no https→http downgrade, host+IPs revalidated every hop |
| Verification-fetch SSRF | HTTP verification uses the identical safe engine |
| Scanner as attack tool | GET/HEAD/OPTIONS only; no auth attempts, no payloads, no form submission; 5s connect / 10s read timeouts; 2MB response cap |
| Leaking found secrets | Evidence masked to first 4 chars + `••••`; full secrets never stored or returned |
| Fake confidence | Disclaimer on every scan; content-confirmed findings only (no SPA-fallback false positives); stats are real DB counts, empty when empty |
| Test-mode abuse | `VIBECHECK_TEST_MODE` defaults **off**; when on, only the single configured `DEMO_HOST` may bypass the private-IP block, and its seeded domain is labelled `is_demo`. Never enable in production |
| Auditability | Every event logged: domain created, verification attempt/success/failure, scan created/started/completed/failed, blocked requests (`GET /api/audit-log`) |

## Database schema

- **domains**: id, hostname, scheme, port, token, is_demo, verified_at,
  created_at (expires_at/verified derived: verified_at + 30 days)
- **scans**: id, domain_id FK, status (queued|running|done|failed),
  progress 0–100, current_step, score, error, created_at, completed_at
- **findings**: id, scan_id FK, severity, title, evidence (masked), risk,
  fix_steps (JSON), ai_fix_prompt
- **audit_log**: id, event, domain, detail, created_at

Phase 1/2 creates tables with SQLAlchemy `create_all()`; Alembic migrations
are the planned approach once the schema stabilises.

## Honest limits

- External, unauthenticated, read-only checks only — no login testing, no
  dependency/CVE scanning, no business-logic testing.
- Secrets scan covers homepage + ≤10 same-host JS files, pattern-based.
- TLS check inspects the certificate presented on the pinned connection;
  it is not a full TLS configuration audit (ciphers, chains beyond default
  verification).
- No accounts yet: anyone who can reach the API can list domains/scans.
  Do not expose this build publicly until auth (a later phase) lands.
