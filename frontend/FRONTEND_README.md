# VibeCheck Frontend

React + Vite + Lucide icons. Plain CSS design system in `src/index.css`
(no Tailwind, no 3D, no animation library).

Clean enterprise security-dashboard design (Linear/Vercel/Stripe style):
near-black background, restrained blue accent, simple glass sidebar,
data-dense cards and tables, subtle 180ms page fade only.

## Pages
- **Dashboard** — scan form, stat cards, recent scans table, score trend.
- **Scanner** — real backend progress: progress bar + 8 check steps
  (Connecting, Headers, TLS, Cookies, CORS, Exposed Files, Secrets, Report).
- **Report** — score ring, risk band, severity summary, filterable
  findings with evidence / risk / fix steps / AI fix prompt.
- **Domains** — add domain, DNS TXT + well-known verification, scan.
- **Audit Log** — event table. **About** — checks and honest limits.

## Run
```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build (~182 kB JS, ~57 kB gzip)
```
API base URL: `VITE_API_URL` (default `http://localhost:8000`).

## Structure
```
src/App.jsx     # shell + all pages
src/api.js      # API client + formatting helpers
src/index.css   # design system
src/main.jsx    # entry
```
Responsive: fixed sidebar on desktop, drawer + top bar on mobile,
zero horizontal overflow verified at 1440px and 390px.
