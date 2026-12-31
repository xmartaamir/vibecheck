# VibeCheck — free Render deploy (exact steps)

One free web service runs everything: the root `Dockerfile` builds the
React frontend, FastAPI serves it plus `/api` on the same origin, scans
run inline in-process (no Redis/worker), data lives in free Postgres.

## Steps

1. Push this folder to GitHub as repo `vibecheck` (public or private —
   Render connects either). Root must contain `render.yaml` + `Dockerfile`.
2. Render Dashboard (render.com) → sign up / sign in with GitHub
   (company account). No card needed for free tier.
3. **New → Blueprint** → select the `vibecheck` repo → Render reads
   `render.yaml` and proposes: web service `vibecheck` (free, Docker)
   + database `vibecheck-db` (free Postgres).
4. When prompted for `sync: false` env vars:
   - `VIBECHECK_OWNER_PASSWORD_HASH` — paste the owner hash
     (`pbkdf2$<iters>$<salt_b64>$<dk_b64>` format) so the company
     email + same password logs in as Enterprise. Never commit it.
   - `SMTP_HOST` — leave empty unless email alerts are configured.
   `VIBECHECK_SECRET` and `VIBECHECK_ADMIN_KEY` are auto-generated;
   `DATABASE_URL` is wired from the database automatically.
5. **Apply / Deploy**. First build takes a few minutes (npm + pip).
6. Open `https://vibecheck-<suffix>.onrender.com` — the exact URL is on
   the service page. Check `/api/health` returns `{"status":"ok",...}`,
   register a test account, log in as owner, verify a real domain
   (DNS TXT or `/.well-known/vibecheck.txt`), run a real scan.
7. Put that live URL on the website VibeCheck card + captions
   (replace the order-only link), redeploy the website.

## Free-tier limits — plan around them

- **Sleep:** service spins down after 15 min idle; next visitor waits
  ~1 minute for wake-up. The page still loads after that — tell
  clients nothing, just expect a slow first open.
- **750 free hours/month** per workspace: one service 24/7 fits.
- **Free Postgres expires 30 days after creation** (14-day grace, then
  deleted). Before day 30, one of: upgrade the database ($), recreate
  free DB + restore a dump, or move to a paid VPS ($5–6/month) with
  the same Dockerfile + `docker-compose.yml`. First paying client
  should trigger the VPS move.
- **No persistent disk:** never switch `DATABASE_URL` to SQLite here;
  it would be wiped on every spin-down.
- Scheduled scans only run when `POST /api/schedules/run-due` is
  called (no cron/worker on free); email alerts stay `pending_smtp`
  until `SMTP_HOST` is set. In-app alerts work.

## Env vars (all set by render.yaml except the two `sync: false`)

| Var | Value |
|---|---|
| `DATABASE_URL` | from `vibecheck-db` connectionString |
| `VIBECHECK_INLINE_SCANS` | `1` |
| `VIBECHECK_TEST_MODE` | `0` (never 1 in production) |
| `VIBECHECK_SECRET` | auto-generated |
| `VIBECHECK_ADMIN_KEY` | auto-generated (plan activation) |
| `VIBECHECK_OWNER_EMAIL` | `akbus.1318855@gmail.com` |
| `VIBECHECK_OWNER_PASSWORD_HASH` | paste at deploy, hash only |
| `SMTP_HOST` | optional, empty = alerts pending |

## Verified locally before handoff (31 Dec 2026)

- Frontend `npm ci && npm run build` clean; bundle has no
  `localhost:8000` (same-origin API in production).
- Single-service run (Docker layout, SQLite + inline scans):
  `/api/health` ok, `/` serves the app, SPA fallback 200,
  `/api/nope` 404, assets/fonts 200, register returns token+user.
- Backend tests: **36/36 passed**.
- Docker itself not run here (no daemon in this VM) — the image is a
  standard node-build → python-slim copy; Render's first build is the
  real Docker test. If it fails, check the Render build log first.
