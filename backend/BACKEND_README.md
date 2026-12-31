# VibeCheck Backend — run & test

Stack: FastAPI + SQLAlchemy + PostgreSQL (SQLite fallback) + Redis/RQ
(inline-thread fallback when Redis is unavailable) + dnspython + pytest.
Phase 1+2 only: no login, payments, or PDF. See `ARCHITECTURE.md`.

## Option A — Docker Compose (full stack)

```bash
cd vibecheck
docker compose up --build            # db, redis, backend :8000, worker, frontend :5173
```

Dev-only default DB password is in `docker-compose.yml` — change it for
anything beyond your own machine.

Local demo scan (weak demo site, test mode — local only, never production):

```bash
VIBECHECK_TEST_MODE=1 docker compose --profile test up --build
# demo domain demo-site is seeded verified (labelled is_demo); scan it from the UI/API
```

## Option B — Local Python (SQLite, no Docker/Redis needed)

```bash
cd vibecheck/backend
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt

# API on http://localhost:8000 (SQLite file, inline scan execution)
DATABASE_URL=sqlite:///./vibecheck.db VIBECHECK_INLINE_SCANS=1 \
  uvicorn app.main:app --reload --port 8000
```

PostgreSQL instead of SQLite: set
`DATABASE_URL=postgresql+psycopg://user:pass@localhost:5432/vibecheck`.
Redis/RQ instead of inline: run Redis, drop `VIBECHECK_INLINE_SCANS`, set
`REDIS_URL=redis://localhost:6379/0`, and start the worker:

```bash
DATABASE_URL=... REDIS_URL=redis://localhost:6379/0 python worker.py
```

Demo site + test mode locally (two terminals):

```bash
cd vibecheck/demo && DEMO_PORT=8899 python3 server.py
cd vibecheck/backend
DATABASE_URL=sqlite:///./vibecheck.db VIBECHECK_INLINE_SCANS=1 \
VIBECHECK_TEST_MODE=1 DEMO_HOST=127.0.0.1:8899 \
  uvicorn app.main:app --port 8000
# then POST /api/scans for the seeded is_demo domain
```

## Tests

```bash
cd vibecheck/backend
. .venv/bin/activate        # or use an existing venv with requirements installed
python -m pytest tests -q
```

Tests use SQLite + test mode + a threaded demo server on 127.0.0.1 (random
port); DNS and TLS are mocked where a live lookup would be needed.

## Environment variables

| Variable | Default | Meaning |
|---|---|---|
| `DATABASE_URL` | `postgresql+psycopg://vibecheck:vibecheck@localhost:5432/vibecheck` | Postgres, or `sqlite:///./vibecheck.db` for local/tests |
| `REDIS_URL` | `redis://localhost:6379/0` | RQ queue; unreachable Redis → inline fallback |
| `VIBECHECK_INLINE_SCANS` | `0` | `1` = run scans in a background thread, skip Redis |
| `VIBECHECK_TEST_MODE` | `0` | `1` = demo host may be private + seeded verified. **Never in production** |
| `DEMO_HOST` | `demo-site:8899` | The only host test mode relaxes rules for |
| `VIBECHECK_MIN_SCAN_INTERVAL` | `30` | Min seconds between scans of one domain |
| `VIBECHECK_MAX_SCANS_PER_HOUR` | `10` | Max scans per domain per hour |
| `VIBECHECK_CONNECT_TIMEOUT` / `VIBECHECK_READ_TIMEOUT` | `5` / `10` | Safe-engine timeouts (seconds) |
| `VIBECHECK_MAX_BYTES` | `2097152` | Response size cap (2MB) |
| `VIBECHECK_MAX_REDIRECTS` | `3` | Redirect hops, same host only, revalidated |

## API

```
GET  /api/health                  {status:"ok", test_mode:bool}
GET  /api/stats                   real DB counts + recent_scans + trend
POST /api/domains {hostname}      create (returns token + dns_txt + well_known)
GET  /api/domains
POST /api/domains/{id}/verify {method:"dns"|"http"}   400 with detail on failure
POST /api/scans {domain_id}       403 if unverified/expired, 429 if rate-limited
GET  /api/scans/{id}              scan + findings + severity_counts + disclaimer
GET  /api/scans
GET  /api/audit-log
```

CORS allows `http://localhost:5173` (and `127.0.0.1:5173`).
