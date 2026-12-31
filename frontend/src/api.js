// Production single-service deploy (Render): frontend and API share one
// origin, so the API base is empty. Local Vite dev talks to :8000.
// Set VITE_API_URL only for a split frontend/backend deployment.
export const API_URL = (
  import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? 'http://localhost:8000' : '')
).replace(/\/$/, '')

export const TOKEN_KEY = 'vibecheck-token'

export const getToken = () => {
  try { return localStorage.getItem(TOKEN_KEY) || '' } catch { return '' }
}
export const setToken = (token) => {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch { /* storage unavailable */ }
}
export const clearToken = () => setToken('')

const authHeaders = () => {
  const token = getToken()
  return token ? { Authorization: `Bearer ${token}` } : {}
}

function notifyUnauthorized(path) {
  // Auth endpoints return 401 for bad credentials — that is not a session expiry.
  if (path.startsWith('/api/auth/')) return
  clearToken()
  try { window.dispatchEvent(new CustomEvent('vibecheck-unauthorized')) } catch { /* no window */ }
}

async function parseError(res) {
  let data = null
  const text = await res.text().catch(() => '')
  if (text) {
    try { data = JSON.parse(text) } catch { data = text }
  }
  const detail =
    (data && (data.detail || data.message || data.error)) ||
    (typeof data === 'string' && data) ||
    `Request failed (${res.status})`
  const err = new Error(typeof detail === 'string' ? detail : JSON.stringify(detail))
  err.status = res.status
  err.data = data
  return err
}

async function request(path, options = {}) {
  const { headers, ...rest } = options
  let res
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...rest,
      headers: { 'Content-Type': 'application/json', ...authHeaders(), ...(headers || {}) },
    })
  } catch {
    const err = new Error(`Cannot reach the VibeCheck API at ${API_URL}. Is the backend running?`)
    err.status = 0
    throw err
  }
  if (!res.ok) {
    if (res.status === 401) notifyUnauthorized(path)
    throw await parseError(res)
  }
  const text = await res.text()
  if (!text) return null
  try { return JSON.parse(text) } catch { return text }
}

async function requestBlob(path) {
  let res
  try {
    res = await fetch(`${API_URL}${path}`, { headers: { ...authHeaders() } })
  } catch {
    const err = new Error(`Cannot reach the VibeCheck API at ${API_URL}. Is the backend running?`)
    err.status = 0
    throw err
  }
  if (!res.ok) {
    if (res.status === 401) notifyUnauthorized(path)
    throw await parseError(res)
  }
  return res.blob()
}

export const asList = (data) => {
  if (Array.isArray(data)) return data
  if (Array.isArray(data?.items)) return data.items
  if (Array.isArray(data?.results)) return data.results
  if (Array.isArray(data?.domains)) return data.domains
  if (Array.isArray(data?.events)) return data.events
  if (Array.isArray(data?.schedules)) return data.schedules
  if (Array.isArray(data?.alerts)) return data.alerts
  return []
}

const storeAuth = (data) => {
  if (data?.token) setToken(data.token)
  return data
}

export const api = {
  health: () => request('/api/health'),

  /* Auth (Phase 3) */
  register: async ({ email, password, name }) =>
    storeAuth(await request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, name }),
    })),
  login: async ({ email, password }) =>
    storeAuth(await request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })),
  magic: async (token) => storeAuth(await request('/api/auth/magic', { method: 'POST', body: JSON.stringify({ token }) })),
  me: () => request('/api/auth/me'),
  logout: () => clearToken(),

  /* Existing endpoints — now auth-required and user-scoped */
  stats: () => request('/api/stats'),
  listDomains: async () => asList(await request('/api/domains')),
  addDomain: (hostname) =>
    request('/api/domains', { method: 'POST', body: JSON.stringify({ hostname }) }),
  verifyDomain: (id, method) =>
    request(`/api/domains/${encodeURIComponent(id)}/verify`, {
      method: 'POST',
      body: JSON.stringify({ method }),
    }),
  startScan: (domainId) =>
    request('/api/scans', { method: 'POST', body: JSON.stringify({ domain_id: domainId }) }),
  getScan: (id) => request(`/api/scans/${encodeURIComponent(id)}`),
  auditLog: async () => asList(await request('/api/audit-log')),

  /* Phase 3: paid features */
  downloadScanPdf: (id) => requestBlob(`/api/scans/${encodeURIComponent(id)}/pdf`),
  listSchedules: async () => asList(await request('/api/schedules')),
  createSchedule: ({ domain_id, interval_hours }) =>
    request('/api/schedules', {
      method: 'POST',
      body: JSON.stringify({ domain_id, interval_hours: Number(interval_hours) }),
    }),
  deleteSchedule: (id) =>
    request(`/api/schedules/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  listAlerts: async () => asList(await request('/api/alerts')),
  upgradeRequest: (plan) =>
    request('/api/billing/upgrade-request', {
      method: 'POST',
      body: JSON.stringify({ plan }),
    }),
}

export const isPaidPlan = (plan) => Boolean(plan) && String(plan).toLowerCase() !== 'free'
export const planLabel = (plan) => {
  const p = String(plan || 'free').toLowerCase()
  return p.charAt(0).toUpperCase() + p.slice(1)
}

/** Strip protocol / path / port, lowercase — what the backend expects as a hostname. */
export function normalizeHostname(raw) {
  let v = (raw || '').trim().toLowerCase()
  v = v.replace(/^https?:\/\//, '')
  v = v.split('/')[0].split('?')[0].split('#')[0]
  v = v.replace(/:\d+$/, '').replace(/\.$/, '')
  return v
}

export const isPlausibleHostname = (h) =>
  /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(h) ||
  h === 'localhost'

export function fmtDate(value) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  return d.toLocaleString(undefined, {
    month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit',
  })
}

export function expiryText(value) {
  if (!value) return null
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return null
  const days = Math.ceil((d.getTime() - Date.now()) / 86400000)
  if (days < 0) return { label: `Expired ${fmtDate(value)}`, expired: true }
  if (days === 0) return { label: 'Expires today', expired: false }
  return { label: `Expires in ${days} day${days === 1 ? '' : 's'} (${fmtDate(value)})`, expired: false }
}

export function riskBand(score) {
  if (score == null || Number.isNaN(Number(score))) return { label: 'No score yet', tone: 'slate' }
  const s = Number(score)
  if (s >= 85) return { label: 'Low Risk', tone: 'emerald' }
  if (s >= 65) return { label: 'Medium Risk', tone: 'amber' }
  if (s >= 40) return { label: 'High Risk', tone: 'orange' }
  return { label: 'Critical Risk', tone: 'red' }
}

export const scoreColor = (score) => {
  if (score == null) return '#64748b'
  const s = Number(score)
  if (s >= 85) return '#34d399'
  if (s >= 65) return '#fbbf24'
  if (s >= 40) return '#fb923c'
  return '#f87171'
}
