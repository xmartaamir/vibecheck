# VibeCheck — Scan. Secure. Grow.

AI Website Security Scanner for Small Businesses. Phase 3: user accounts
(PBKDF2 + JWT), per-user isolation, Free (1 domain, summary report) vs
Paid (full report, branded PDF, scheduled scans, alerts, history),
English/Roman Urdu toggle, upgrade by order email ($30/$80/$150, no fake
checkout; owner activates plan via admin key after private payment),
Cyber Ops Wall enterprise dashboard (Option 4): live clock + LIVE pulse,
KPI strip, scan queue, animated network graph, severity donut, global
coverage map, audit stream and findings panel — all real backend data.
Theme: LIVE AUTO follows the visitor's local time (Day / Evening / Night)
by default, with a manual Auto / Day / Evening / Night sliding toggle in the
header, login screen, sidebar, mobile topbar and Settings — the choice
persists (localStorage) and cross-fades smoothly.
A clean result does not prove
your app is secure.

## Run everything (Docker)

```bash
cd vibecheck
docker compose up --build
# Frontend http://localhost:5173   API http://localhost:8000/api/health
```

Change the dev-only database password in `docker-compose.yml` before
using anywhere beyond your own machine. Set `VIBECHECK_SECRET` (JWT signing)
and `VIBECHECK_ADMIN_KEY` (plan activation) in production. Email alerts are
recorded as `pending_smtp` until `SMTP_HOST` is configured; in-app alerts
always work. Scheduled scans run via `POST /api/schedules/run-due`
(call it from cron/worker) — due schedules create real scans + alerts.

## Try the weak demo site (test mode, local only)

```bash
VIBECHECK_TEST_MODE=1 docker compose --profile test up --build
# demo domain is seeded verified + labelled; scan it from the UI
```

Never enable test mode in production.

## Run without Docker

Backend (SQLite + inline scans):

```bash
cd vibecheck/backend
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
DATABASE_URL=sqlite:///./vibecheck.db VIBECHECK_INLINE_SCANS=1 \
  uvicorn app.main:app --port 8000
```

Demo site + test mode (second terminal):

```bash
cd vibecheck/demo && DEMO_PORT=8899 python3 server.py
# then start backend with:
# VIBECHECK_TEST_MODE=1 DEMO_HOST=127.0.0.1:8899 (plus vars above)
```

Frontend:

```bash
cd vibecheck/frontend
npm install
npm run dev        # http://localhost:5173
```

## Tests

```bash
cd vibecheck/backend && python -m pytest tests -q   # 36 tests
cd vibecheck/frontend && npm run build
```

## How scanning stays safe

- Only ownership-verified domains (DNS TXT or /.well-known/vibecheck.txt,
  30-day expiry, enforced on the server).
- Read-only GET/HEAD/OPTIONS through one safe request engine: private,
  loopback, link-local and metadata IPs blocked, resolved IP pinned with
  TLS SNI + certificate hostname verification, every redirect
  revalidated, timeouts, 2MB cap, per-domain rate limits, audit log.
- Secrets masked, never stored in full; publishable keys are not leaks.
- Score = 100 − (critical 25, high 15, medium 8, low 3), floor 0.

See ARCHITECTURE.md for the diagram, threat model and database schema,
BACKEND_README.md and frontend/FRONTEND_README.md for details.
Screenshots from the running app are in screenshots/ (test mode labelled).

## Owner VIP enterprise access (all tools rule)
Set `VIBECHECK_OWNER_EMAIL=akbus.1318855@gmail.com`, `VIBECHECK_SECRET`
and `VIBECHECK_ADMIN_KEY` in production. The owner account is seeded
automatically with Enterprise (everything unlocked). Set
`VIBECHECK_OWNER_PASSWORD_HASH` to the owner PBKDF2 hash (app format
`pbkdf2$<iters>$<salt_b64>$<dk_b64>`)
so the same company email + password logs in here as in every tool. Generate a private 30-minute login link with
`POST /api/admin/owner-magic-link` (header `X-Admin-Key`), open
`<frontend>/?owner=<magic_token>` — no password typing. Never publish
the owner link. Same company email is owner VIP in Exposure Watch, QR
Phishing Scanner + app, CallShield AI and Fake LinkedIn Profile Spotter
(private `?owner=vip` link + Owner login email/password form, PBKDF2
verified in browser).
