import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import {
  AlertTriangle, ArrowLeft, ArrowRight, BadgeCheck, Check, ChevronDown, Circle,
  Copy, Globe, History, Home, Info, Loader2, Lock, Menu, Plus, Radar,
  ScanSearch, Shield, ShieldCheck, X, Activity, Bell, Maximize2, RefreshCw, Search, Zap, Sun, Sunset, Moon,
  CalendarClock, Crown, LogOut, Settings as SettingsIcon, Mail, KeyRound, FileDown, Trash2, Clock, BellRing, User, Sparkles,
} from 'lucide-react'
import {
  api, expiryText, fmtDate, getToken, isPaidPlan, isPlausibleHostname, normalizeHostname, planLabel, riskBand,
} from './api.js'

const NAV = [
  { key: 'dashboard', labelKey: 'dashboard', icon: Home },
  { key: 'new-scan', labelKey: 'newScan', icon: ScanSearch },
  { key: 'domains', labelKey: 'domains', icon: Globe },
  { key: 'schedules', labelKey: 'schedules', icon: CalendarClock },
  { key: 'pricing', labelKey: 'pricing', icon: Crown },
  { key: 'audit', labelKey: 'audit', icon: History },
  { key: 'settings', labelKey: 'settings', icon: SettingsIcon },
  { key: 'about', labelKey: 'about', icon: Info },
]

/* ---------------- i18n: English / Roman Urdu ---------------- */
const STRINGS = {
  en: {
    dashboard: 'Dashboard', newScan: 'New Scan', domains: 'Domains', schedules: 'Schedules & Alerts',
    pricing: 'Pricing / Upgrade', audit: 'Audit Log', about: 'About',
    tagline: 'AI Website Security Scanner', systemOnline: 'System online', apiOffline: 'API offline',
    checking: 'Checking…', logout: 'Log out', plan: 'plan', copy: 'Copy', copied: 'Copied', retry: 'Retry',
    login: 'Log in', register: 'Create account', name: 'Your name', email: 'Email', password: 'Password',
    authTitle: 'Welcome to the Ops Wall', authSub: 'Log in to scan your verified domains, track findings and get alerts.',
    authRegisterSub: 'Create your free account. Full findings, PDF reports, schedules and alerts unlock on a paid plan.',
    haveAccount: 'Already have an account? Log in', noAccount: 'New here? Create a free account',
    demoHint: 'Demo / test mode: register with any email and password to explore — no real payment is taken here.',
    testMode: 'TEST MODE — demo site only',
    opsTitle: 'Cyber Ops Wall', opsSub: 'Real-time security posture across your verified domains, checks and findings.',
    refresh: 'Refresh', autoRefresh: 'Auto-refresh 5s', wallMode: 'Wall Mode', scanQueue: 'Scan Queue',
    scan: 'Scan', viewDomains: 'View domains →', liveGraph: 'Live Network Graph', severity: 'Severity Breakdown',
    coverage: 'Coverage — Global', auditStream: 'Audit Log Stream', findings: 'Findings',
    viewAll: 'View all →', viewReport: 'View full report →', openAudit: 'Open audit log →',
    kpiOpen: 'Open Findings', kpiCritical: 'Critical Findings', kpiVerified: 'Verified Domains',
    kpiRunning: 'Scans Running / Queued', kpiScore: 'Latest Security Score', kpiAllTime: 'Findings Found (All Time)',
    domainsTitle: 'Domains', addDomain: 'Add domain', loading: 'Loading…', verify: 'Verify', details: 'Details',
    domainsSub: 'Prove ownership with DNS TXT or a well-known file, then scan. Verification expires after 30 days.',
    scanReport: 'Scan report', securityScore: 'Security score', downloadPdf: 'Download PDF report',
    pdfLocked: 'PDF report — paid plan', upgrade: 'Upgrade', evidence: 'Evidence', whyMatters: 'Why it matters',
    howToFix: 'How to fix', aiPrompt: 'AI fix prompt', copyPrompt: 'Copy prompt',
    freeSummary: 'Free plan summary: you see the score and finding titles. Evidence, fix steps and the PDF report unlock on a paid plan.',
    lockedDetail: 'Evidence and fix steps for this finding are included in paid plans.',
    pricingTitle: 'Pricing / Upgrade', pricingSub: 'One simple order by email — no fake checkout. We confirm your plan and payment privately before anything is charged.',
    orderNow: 'Order this plan', currentPlan: 'Your current plan', mostPopular: 'Most popular', perMonth: '/ month',
    orderTitle: 'Complete your order by email', openEmail: 'Open email app', copyEmail: 'Copy email address',
    copyMessage: 'Copy message', close: 'Close', to: 'To', subject: 'Subject', message: 'Message',
    orderNote: 'Clicking order only prepares this email — nothing is charged online. Send it and we reply with payment details and plan activation.',
    preparing: 'Preparing your order email…',
    schedulesTitle: 'Schedules & Alerts', schedulesSub: 'Automatic re-scans on your verified domains, with an alert history when something changes.',
    alertsTitle: 'Alert history', addSchedule: 'Add schedule', domain: 'Domain', interval: 'Scan interval',
    every: 'Every', hours: 'hours', delete: 'Delete', noSchedules: 'No schedules yet. Add one above.',
    noAlerts: 'No alerts yet. Alerts appear here when a scheduled scan finds a change.',
    paidGateTitle: 'Paid plan feature', paidGateText: 'Scheduled scans and alerts are included in Basic, Standard and Premium plans.',
    nextRun: 'Next run', lastRun: 'Last run', selectDomain: 'Select a verified domain',
    auditTitle: 'Audit Log', auditSub: 'Every domain, verification and scan event, recorded with a timestamp.',
    event: 'Event', detail: 'Detail', when: 'When', aboutTitle: 'About VibeCheck', scanMySite: 'Scan my website',
    backDashboard: 'Dashboard', scanning: 'Scanning', scanComplete: 'Scan complete', scanFailed: 'Scan failed',
    welcome: 'Welcome', history: 'History', settings: 'Settings', account: 'Account', language: 'Language', appearance: 'Appearance (Auto / Day / Evening / Night)', settingsSub: 'Your account, plan, language and appearance — Auto follows your local time, or set Day, Evening or Night manually.', signedInAs: 'Signed in as',
  },
  ru: {
    dashboard: 'Dashboard', newScan: 'Naya Scan', domains: 'Domains', schedules: 'Schedules aur Alerts',
    pricing: 'Pricing / Upgrade', audit: 'Audit Log', about: 'VibeCheck ke baare mein',
    tagline: 'AI Website Security Scanner', systemOnline: 'System online hai', apiOffline: 'API offline hai',
    checking: 'Check ho raha hai…', logout: 'Log out', plan: 'plan', copy: 'Copy karein', copied: 'Copy ho gaya', retry: 'Dobara try karein',
    login: 'Log in karein', register: 'Account banayein', name: 'Aap ka naam', email: 'Email', password: 'Password',
    authTitle: 'Ops Wall mein khush amdeed', authSub: 'Apne verified domains scan karne, findings dekhne aur alerts lene ke liye log in karein.',
    authRegisterSub: 'Muft account banayein. Full findings, PDF reports, schedules aur alerts paid plan par unlock hote hain.',
    haveAccount: 'Pehle se account hai? Log in karein', noAccount: 'Naye hain? Muft account banayein',
    demoHint: 'Demo / test mode: kisi bhi email aur password se register karke explore karein — yahan koi real payment nahi li jati.',
    testMode: 'TEST MODE — sirf demo site',
    opsTitle: 'Cyber Ops Wall', opsSub: 'Aap ke verified domains, checks aur findings ki real-time security halat.',
    refresh: 'Refresh karein', autoRefresh: 'Auto-refresh 5s', wallMode: 'Wall Mode', scanQueue: 'Scan Queue',
    scan: 'Scan karein', viewDomains: 'Domains dekhein →', liveGraph: 'Live Network Graph', severity: 'Severity ki tafseel',
    coverage: 'Coverage — Global', auditStream: 'Audit Log Stream', findings: 'Findings',
    viewAll: 'Sab dekhein →', viewReport: 'Full report dekhein →', openAudit: 'Audit log kholein →',
    kpiOpen: 'Open Findings', kpiCritical: 'Critical Findings', kpiVerified: 'Verified Domains',
    kpiRunning: 'Chalte / Queue Scans', kpiScore: 'Latest Security Score', kpiAllTime: 'Kul Findings (Ab tak)',
    domainsTitle: 'Domains', addDomain: 'Domain add karein', loading: 'Load ho raha hai…', verify: 'Verify karein', details: 'Tafseel',
    domainsSub: 'DNS TXT ya well-known file se ownership sabit karein, phir scan karein. Verification 30 din baad expire hoti hai.',
    scanReport: 'Scan report', securityScore: 'Security score', downloadPdf: 'PDF report download karein',
    pdfLocked: 'PDF report — paid plan', upgrade: 'Upgrade karein', evidence: 'Saboot (Evidence)', whyMatters: 'Ye kyun zaroori hai',
    howToFix: 'Theek kaise karein', aiPrompt: 'AI fix prompt', copyPrompt: 'Prompt copy karein',
    freeSummary: 'Free plan summary: aap ko score aur finding titles nazar aate hain. Evidence, fix steps aur PDF report paid plan par unlock hote hain.',
    lockedDetail: 'Is finding ki evidence aur fix steps paid plans mein shamil hain.',
    pricingTitle: 'Pricing / Upgrade', pricingSub: 'Email se simple order — koi fake checkout nahi. Charge se pehle hum plan aur payment privately confirm karte hain.',
    orderNow: 'Ye plan order karein', currentPlan: 'Aap ka current plan', mostPopular: 'Sab se mashhoor', perMonth: '/ mahina',
    orderTitle: 'Email se apna order mukammal karein', openEmail: 'Email app kholein', copyEmail: 'Email address copy karein',
    copyMessage: 'Message copy karein', close: 'Band karein', to: 'To', subject: 'Subject', message: 'Message',
    orderNote: 'Order par click sirf ye email tayyar karta hai — online kuch charge nahi hota. Email bhejein, hum payment details aur plan activation ke saath reply karenge.',
    preparing: 'Aap ki order email tayyar ho rahi hai…',
    schedulesTitle: 'Schedules aur Alerts', schedulesSub: 'Verified domains par automatic dobara scans, aur tabdeeli par alert history.',
    alertsTitle: 'Alert history', addSchedule: 'Schedule add karein', domain: 'Domain', interval: 'Scan interval',
    every: 'Har', hours: 'ghante', delete: 'Delete karein', noSchedules: 'Abhi koi schedule nahi. Upar se add karein.',
    noAlerts: 'Abhi koi alert nahi. Scheduled scan mein tabdeeli mile to alert yahan aayega.',
    paidGateTitle: 'Paid plan feature', paidGateText: 'Scheduled scans aur alerts Basic, Standard aur Premium plans mein shamil hain.',
    nextRun: 'Agla scan', lastRun: 'Pichla scan', selectDomain: 'Verified domain select karein',
    auditTitle: 'Audit Log', auditSub: 'Har domain, verification aur scan event, timestamp ke saath record.',
    event: 'Event', detail: 'Tafseel', when: 'Kab', aboutTitle: 'VibeCheck ke baare mein', scanMySite: 'Meri website scan karein',
    backDashboard: 'Dashboard', scanning: 'Scan ho raha hai', scanComplete: 'Scan mukammal', scanFailed: 'Scan fail ho gaya',
    welcome: 'Khush amdeed', history: 'History', settings: 'Settings', account: 'Account', language: 'Zuban (Language)', appearance: 'Appearance (Auto / Day / Evening / Night)', settingsSub: 'Aap ka account, plan, zuban aur appearance — Auto local time ke mutabiq chalta hai, ya Day, Evening, Night khud set kar lein.', signedInAs: 'Signed in as',
  },
}
const LangContext = createContext({ lang: 'en', setLang: () => {}, t: (k) => STRINGS.en[k] || k })
const useLang = () => useContext(LangContext)

function LangToggle({ compact = false }) {
  const { lang, setLang } = useLang()
  return (
    <div className={compact ? 'lang-toggle compact' : 'lang-toggle'} role="group" aria-label="Language / Zuban">
      <button type="button" className={lang === 'en' ? 'lang-btn active' : 'lang-btn'} aria-pressed={lang === 'en'} onClick={() => setLang('en')}>EN</button>
      <button type="button" className={lang === 'ru' ? 'lang-btn active' : 'lang-btn'} aria-pressed={lang === 'ru'} onClick={() => setLang('ru')}>RU</button>
    </div>
  )
}

const SCAN_STEPS = [
  { key: 'connecting', label: 'Connecting', desc: 'Resolve DNS and fetch the site', match: /connect|fetch|resolv|dns|reach/i },
  { key: 'headers', label: 'Security Headers', desc: 'CSP, HSTS, X-Frame-Options and more', match: /header/i },
  { key: 'tls', label: 'TLS / HTTPS', desc: 'Certificate and transport security', match: /tls|ssl|https|certificate/i },
  { key: 'cookies', label: 'Cookies', desc: 'Secure, HttpOnly and SameSite flags', match: /cookie/i },
  { key: 'cors', label: 'CORS', desc: 'Cross-origin access policy', match: /cors/i },
  { key: 'exposed', label: 'Exposed Files', desc: '.env, backups and public config', match: /expos|file|\.env|backup/i },
  { key: 'secrets', label: 'Secrets', desc: 'Leaked keys visible in pages', match: /secret|leak|key/i },
  { key: 'report', label: 'Report', desc: 'Score and findings summary', match: /report|scor|finish|complete|done/i },
]

const isDone = (s) => ['completed', 'complete', 'done', 'finished'].includes(String(s || '').toLowerCase())
const isFailed = (s) => ['failed', 'error'].includes(String(s || '').toLowerCase())

function activeStepIndex(scan) {
  if (!scan) return 0
  if (isDone(scan.status)) return SCAN_STEPS.length
  const byText = SCAN_STEPS.findIndex((s) => s.match.test(String(scan.current_step || '')))
  if (byText >= 0) return byText
  const p = Number(scan.progress)
  if (!Number.isNaN(p) && p > 0) return Math.min(SCAN_STEPS.length - 1, Math.floor((p / 100) * SCAN_STEPS.length))
  return 0
}

const sevClass = (sev) => `badge sev-${String(sev || 'info').toLowerCase()}`
const statusClass = (status) => {
  const s = String(status || '').toLowerCase()
  if (isDone(s)) return 'badge st-done'
  if (isFailed(s)) return 'badge sev-critical'
  return 'badge st-running'
}

function Logo() {
  return (
    <span className="logo">
      <span className="logo-mark"><ShieldCheck size={17} strokeWidth={2.4} /></span>
      <span className="logo-text">VibeCheck</span>
    </span>
  )
}

function CopyButton({ text, label }) {
  const { t } = useLang()
  const [copied, setCopied] = useState(false)
  if (!text) return null
  return (
    <button
      type="button"
      className="btn btn-ghost btn-sm"
      onClick={async () => {
        try { await navigator.clipboard.writeText(String(text)) } catch { /* clipboard unavailable */ }
        setCopied(true)
        setTimeout(() => setCopied(false), 1600)
      }}
    >
      {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? t('copied') : (label || t('copy'))}
    </button>
  )
}

function ErrorBanner({ message, onRetry }) {
  const { t } = useLang()
  if (!message) return null
  return (
    <div className="alert alert-error" role="alert">
      <AlertTriangle size={16} />
      <span>{message}</span>
      {onRetry && <button type="button" className="btn btn-ghost btn-sm" onClick={onRetry}>{t('retry')}</button>}
    </div>
  )
}

function EmptyState({ title, hint, children }) {
  return (
    <div className="empty">
      <Shield size={22} className="empty-icon" />
      <p className="empty-title">{title}</p>
      <p className="empty-hint">{hint}</p>
      {children}
    </div>
  )
}

function ScoreRing({ score, size = 120 }) {
  const stroke = 8
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const v = score == null ? 0 : Math.max(0, Math.min(100, Number(score)))
  const color = score == null ? '#3f3f46'
    : v >= 85 ? '#22c55e' : v >= 65 ? '#eab308' : v >= 40 ? '#f97316' : '#ef4444'
  return (
    <div className="score-ring" style={{ width: size, height: size }} role="img" aria-label={`Security score ${score ?? 'unknown'} out of 100`}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#26262b" strokeWidth={stroke} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke}
          strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c - (c * v) / 100}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dashoffset .5s ease' }}
        />
      </svg>
      <div className="score-ring-center">
        <span className="score-num">{score ?? '—'}</span>
        <span className="score-den">/ 100</span>
      </div>
    </div>
  )
}

function TrendChart({ trend }) {
  const points = (trend || []).filter((t) => t.score != null)
  if (points.length < 2) {
    return <p className="muted small">Score trend appears after scans on 2 or more days.</p>
  }
  const w = 560, h = 140, pad = 24
  const xs = points.map((_, i) => pad + (i * (w - pad * 2)) / (points.length - 1))
  const ys = points.map((p) => h - pad - (Math.max(0, Math.min(100, p.score)) / 100) * (h - pad * 2))
  const line = xs.map((x, i) => `${x},${ys[i]}`).join(' ')
  return (
    <svg className="trend" viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Security score trend">
      {[0, 50, 100].map((g) => {
        const y = h - pad - (g / 100) * (h - pad * 2)
        return (
          <g key={g}>
            <line x1={pad} x2={w - pad} y1={y} y2={y} stroke="#232329" strokeWidth="1" />
            <text x={2} y={y + 3} fill="#71717a" fontSize="10">{g}</text>
          </g>
        )
      })}
      <polyline points={line} fill="none" stroke="#3b82f6" strokeWidth="2" strokeLinejoin="round" />
      {xs.map((x, i) => <circle key={i} cx={x} cy={ys[i]} r="3" fill="#3b82f6" />)}
    </svg>
  )
}


/* ---------------- Ops Wall components ---------------- */

function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const id = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(id) }, [])
  return now
}
const clockText = (d) => d.toLocaleString(undefined, { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })

/* Automatic theme by visitor local time: Day 06-17, Sunset 05-06 & 17-20, Night otherwise */
export function themeForHour(h){ if(h>=6&&h<17) return 'day'; if((h>=5&&h<6)||(h>=17&&h<20)) return 'sunset'; return 'night' }
const THEME_META={day:{label:'Day',icon:Sun},sunset:{label:'Evening',icon:Sunset},night:{label:'Night',icon:Moon}}
const THEME_MODES=[
  {key:'auto',label:'Auto',icon:Sparkles,hint:'Auto — theme follows your local time (Day / Evening / Night)'},
  {key:'day',label:'Day',icon:Sun,hint:'Day — light enterprise theme'},
  {key:'sunset',label:'Evening',icon:Sunset,hint:'Evening — warm sunset theme'},
  {key:'night',label:'Night',icon:Moon,hint:'Night — dark ops theme'},
]
function useAutoTheme(){
  const forced = typeof window!=='undefined' ? new URLSearchParams(window.location.search).get('theme') : null
  const [mode,setModeState]=useState(()=> forced && THEME_META[forced] ? forced : (localStorage.getItem('vibecheck-theme-mode')||'auto'))
  const [now,setNow]=useState(()=>new Date())
  useEffect(()=>{const id=setInterval(()=>setNow(new Date()),1000);return ()=>clearInterval(id)},[])
  const theme = mode==='auto' ? themeForHour(now.getHours()) : mode
  useEffect(()=>{document.documentElement.dataset.theme=theme;document.documentElement.dataset.themeMode=mode;document.documentElement.style.colorScheme=theme==='day'?'light':'dark'},[theme,mode])
  const setMode=useCallback((next)=>{if(!THEME_MODES.some(m=>m.key===next))return;setModeState(next);try{localStorage.setItem('vibecheck-theme-mode',next)}catch{/* ignore */}},[])
  const cycle=()=>{const order=THEME_MODES.map(m=>m.key);setMode(order[(order.indexOf(mode)+1)%order.length])}
  return {theme,mode,setMode,cycle,now,forced:!!(forced&&THEME_META[forced])}
}
/* Status indicator: LIVE AUTO while following local time, MANUAL once the user picks a vibe */
function ThemePill({theme,mode,now,forced,compact}){
  const Icon=THEME_META[theme].icon
  const time=now.toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false})
  const status=mode==='auto'?`LIVE AUTO · ${THEME_META[theme].label}`:`MANUAL · ${THEME_META[theme].label}`
  return <span className={`theme-pill${mode==='auto'?' is-auto':' is-manual'}`} role="status"
    title={mode==='auto'?'Theme is following your local time automatically. Pick Day, Evening or Night in the theme toggle to set it manually.':`Manual theme: ${THEME_META[theme].label}. Pick Auto in the theme toggle to follow your local time again.`}>
    <span className="live-dot small"/><Icon size={14}/>
    <span>{compact?status:`${status} · ${time}${forced?' · proof override':''}`}</span>
  </span>
}
/* Manual theme control: Auto / Day / Evening / Night sliding segmented pill (reference-video style) */
function ThemeToggle({mode,setMode,compact}){
  const idx=Math.max(0,THEME_MODES.findIndex(m=>m.key===mode))
  return (
    <div className={`theme-toggle${compact?' compact':''}`} role="radiogroup" aria-label="Theme: Auto, Day, Evening or Night"
      style={{'--theme-idx':idx}}>
      <span className="theme-toggle-knob" aria-hidden="true" />
      {THEME_MODES.map(({key,label,icon:Icon,hint})=>(
        <button key={key} type="button" role="radio" aria-checked={mode===key}
          className={`theme-toggle-btn${mode===key?' active':''}`}
          title={hint} aria-label={hint}
          onClick={()=>setMode(key)}>
          <Icon size={15} aria-hidden="true" />
          <span className="theme-toggle-label">{label}</span>
        </button>
      ))}
    </div>
  )
}

function CountUp({ value }) {
  const [shown, setShown] = useState(0)
  const target = Number(value) || 0
  useEffect(() => {
    let raf; const start = performance.now(); const from = shown
    const tick = (t) => { const k = Math.min(1, (t - start) / 1150); setShown(Math.round(from + (target - from) * (1 - Math.pow(1 - k, 4)))); if (k < 1) raf = requestAnimationFrame(tick) }
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target])
  return <>{shown.toLocaleString()}</>
}

function Sparkline({ values, color = '#22d3ee' }) {
  const vals = (values || []).filter((v) => v != null && !Number.isNaN(Number(v))).map(Number)
  // Real series when available; single value gets a gentle derived wave so the line reads live (shape only, value shown as number)
  const base = vals.length >= 2 ? vals : Array.from({length:14},(_,i)=> (vals[0]??0) * (0.82 + 0.18*Math.sin(i*1.15)) + i*0.12)
  const max = Math.max(...base, 1), min = Math.min(...base, 0)
  const ptsArr = base.map((v, i) => [(i / (base.length - 1)) * 96, 26 - ((v - min) / (max - min || 1)) * 22])
  const pts = ptsArr.map(p=>p.join(',')).join(' ')
  const area = `0,30 ${pts} 96,30`
  const last = ptsArr[ptsArr.length-1]
  return (<svg className="spark" viewBox="0 0 96 30" preserveAspectRatio="none" aria-hidden="true">
    <polygon points={area} fill={color} opacity="0.14" className="spark-area"/>
    <polyline points={pts} fill="none" stroke={color} strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" className="spark-line" pathLength="100"/>
    <circle cx={last[0]} cy={last[1]} r="2.4" fill={color} className="spark-dot"/>
  </svg>)
}

function NetworkGraph({ domains, findings }) {
  const ref = useRef(null)
  useEffect(() => {
    const canvas = ref.current; if (!canvas) return undefined
    const ctx = canvas.getContext('2d'); let raf; let t = 0
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const resize = () => { const r = canvas.getBoundingClientRect(); canvas.width = r.width * dpr; canvas.height = r.height * dpr }
    resize(); window.addEventListener('resize', resize)
    const checks = ['Headers', 'TLS', 'Cookies', 'CORS', 'Exposed Files', 'Secrets']
    const sevColor = { critical: '#ef4444', high: '#f97316', medium: '#eab308', low: '#38bdf8' }
    const draw = () => {
      t += 0.016
      const W = canvas.width / dpr, H = canvas.height / dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H)
      const cx = W / 2, cy = H / 2
      // faint mesh
      ctx.strokeStyle = document.documentElement.dataset.theme==='day' ? 'rgba(37,99,235,.16)' : 'rgba(56,130,246,.13)'; ctx.lineWidth = 1
      const mesh = []
      for (let i = 0; i < 90; i++) { const a = i * 2.39996, r = 18 + (i % 9) * Math.min(W, H) / 17; mesh.push([cx + Math.cos(a) * r * 1.55, cy + Math.sin(a) * r * .78]) }
      mesh.forEach((m, i) => { const n = mesh[(i + 7) % mesh.length]; ctx.beginPath(); ctx.moveTo(m[0], m[1]); ctx.lineTo(n[0], n[1]); ctx.stroke(); ctx.fillStyle = 'rgba(125,211,252,.5)'; ctx.beginPath(); ctx.arc(m[0], m[1], 1.3, 0, 7); ctx.fill() })
      const nodes = []
      checks.forEach((label, i) => { const a = (i / checks.length) * Math.PI * 2 - Math.PI / 2; nodes.push({ x: cx + Math.cos(a) * W * .34, y: cy + Math.sin(a) * H * .34, label, color: '#22d3ee', r: 5 }) })
      ;(domains || []).slice(0, 4).forEach((d, i) => { const a = i * 1.7 + .6; nodes.push({ x: cx + Math.cos(a) * W * .18, y: cy + Math.sin(a) * H * .2, label: d.hostname, color: d.verified ? '#34d399' : '#eab308', r: 6 }) })
      ;(findings || []).slice(0, 8).forEach((f, i) => { const a = i * .85 + .3; nodes.push({ x: cx + Math.cos(a) * W * .43, y: cy + Math.sin(a) * H * .42, label: '', color: sevColor[String(f.severity).toLowerCase()] || '#94a3b8', r: 4 }) })
      nodes.forEach((n, i) => { n.x += Math.sin(t*.9+i*1.7)*3.2; n.y += Math.cos(t*.75+i*2.3)*2.6;
        ctx.strokeStyle = 'rgba(56,189,248,.30)'; ctx.lineWidth=1; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.quadraticCurveTo((cx+n.x)/2+(n.y-cy)*.14,(cy+n.y)/2-(n.x-cx)*.14,n.x,n.y); ctx.stroke()
        const k = (t * .35 + i * .13) % 1
        ctx.save(); ctx.shadowColor=n.color; ctx.shadowBlur=9; ctx.fillStyle=n.color; ctx.beginPath(); ctx.arc(cx+(n.x-cx)*k, cy+(n.y-cy)*k, 2.2, 0, 7); ctx.fill(); const k2=(k+.5)%1; ctx.globalAlpha=.55; ctx.beginPath(); ctx.arc(cx+(n.x-cx)*k2, cy+(n.y-cy)*k2, 1.4, 0, 7); ctx.fill(); ctx.restore()
        const pulse = 1 + Math.sin(t * 2.4 + i) * .25
        ctx.globalAlpha = .22; ctx.beginPath(); ctx.arc(n.x, n.y, n.r * 2.4 * pulse, 0, 7); ctx.fill(); ctx.globalAlpha = 1
        ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, 7); ctx.fill()
        ctx.fillStyle = '#0b1220'; ctx.beginPath(); ctx.arc(n.x, n.y, n.r * .45, 0, 7); ctx.fill()
        if (n.label) { ctx.fillStyle = document.documentElement.dataset.theme==='day' ? 'rgba(15,45,90,.95)' : 'rgba(203,225,255,.92)'; ctx.font = '10px ui-monospace, monospace'; ctx.textAlign = 'center'; ctx.fillText(n.label.slice(0, 22), n.x, n.y - 11) }
      })
      for(let ring=0;ring<3;ring++){ctx.save();ctx.translate(cx,cy);ctx.rotate(t*(.12+ring*.05)*(ring%2?-1:1));ctx.setLineDash([3,9]);ctx.strokeStyle='rgba(34,211,238,.20)';ctx.beginPath();ctx.ellipse(0,0,52+ring*34,30+ring*20,0,0,7);ctx.stroke();ctx.restore()} const sweep=(t*.22)%1;ctx.strokeStyle=`rgba(34,211,238,${.35*(1-sweep)})`;ctx.lineWidth=1.4;ctx.beginPath();ctx.arc(cx,cy,26+sweep*Math.min(W,H)*.46,0,7);ctx.stroke()
      const cp = 1 + Math.sin(t * 2) * .18
      ctx.fillStyle = 'rgba(34,211,238,.2)'; ctx.beginPath(); ctx.arc(cx, cy, 22 * cp, 0, 7); ctx.fill()
      ctx.fillStyle = '#22d3ee'; ctx.beginPath(); ctx.arc(cx, cy, 9, 0, 7); ctx.fill()
      ctx.fillStyle = '#04121f'; ctx.beginPath(); ctx.arc(cx, cy, 4, 0, 7); ctx.fill()
      ctx.fillStyle = document.documentElement.dataset.theme==='day' ? '#0b3b73' : '#e0f2fe'; ctx.font = 'bold 11px ui-monospace, monospace'; ctx.textAlign = 'center'; ctx.fillText('VIBECHECK CORE', cx, cy + 30)
      raf = requestAnimationFrame(draw)
    }
    draw()
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize) }
  }, [domains, findings])
  return <canvas ref={ref} className="network-canvas" role="img" aria-label="Live network graph of verified domains, security checks and findings" />
}

function SeverityDonut({ counts }) {
  const order = [['critical', '#ef4444'], ['high', '#f97316'], ['medium', '#eab308'], ['low', '#64748b']]
  const total = order.reduce((a, [k]) => a + (counts?.[k] || 0), 0)
  const R = 62, C = 2 * Math.PI * R; let offset = 0
  return (
    <div className="donut-wrap">
      <div className="donut">
        <svg viewBox="0 0 160 160" className="donut-svg" key={total}>
          <circle cx="80" cy="80" r={R} fill="none" stroke="#16233a" strokeWidth="24" />
          {total > 0 && order.map(([k, color]) => {
            const frac = (counts[k] || 0) / total; const dash = frac * C; const el = (
              <circle key={k} cx="80" cy="80" r={R} fill="none" stroke={color} strokeWidth="24"
                strokeDasharray={`${Math.max(0, dash - 2)} ${C}`} strokeDashoffset={-offset}
                transform="rotate(-90 80 80)" />)
            offset += dash; return el
          })}
        </svg>
        <div className="donut-center"><strong>{total}</strong><span>Total Open</span></div>
      </div>
      <div className="donut-legend">
        {order.map(([k, color]) => (
          <div key={k} className="legend-row">
            <span className="legend-dot" style={{ background: color }} />
            <span className="capitalize">{k}</span>
            <strong>{counts?.[k] || 0}</strong>
            <span className="muted">{total ? Math.round(((counts[k] || 0) / total) * 100) : 0}%</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function CoverageMap({ domains }) {
  const ref = useRef(null)
  useEffect(() => {
    const canvas = ref.current; if (!canvas) return undefined
    const ctx = canvas.getContext('2d'); let raf; let t = 0
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const resize = () => { const r = canvas.getBoundingClientRect(); canvas.width = r.width * dpr; canvas.height = r.height * dpr }
    resize(); window.addEventListener('resize', resize)
    // rough continent blobs in normalized coords [cx,cy,rx,ry]
    const land = [[.15,.3,.14,.24],[.23,.72,.08,.24],[.46,.26,.1,.2],[.52,.62,.1,.26],[.7,.28,.19,.24],[.8,.66,.08,.15],[.9,.84,.07,.1]]
    const draw = () => {
      t += 0.016; const W = canvas.width / dpr, H = canvas.height / dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H)
      for (let x = 4; x < W; x += 6) for (let y = 4; y < H; y += 6) {
        const nx = x / W, ny = y / H
        if (land.some(([cx, cy, rx, ry]) => ((nx - cx) / rx) ** 2 + ((ny - cy) / ry) ** 2 < 1)) {
          ctx.fillStyle = 'rgba(56,150,246,.55)'; ctx.beginPath(); ctx.arc(x, y, 1.25, 0, 7); ctx.fill()
        }
      }
      const hubs = [[.17,.36,'AMER'],[.5,.34,'EMEA'],[.76,.4,'APAC']]
      const core = [W * .5, H * .52]
      hubs.forEach(([hx, hy, label], i) => {
        const x = hx * W, y = hy * H
        ctx.strokeStyle = 'rgba(249,115,22,.65)'; ctx.lineWidth = 1.2; ctx.beginPath()
        ctx.moveTo(x, y); ctx.quadraticCurveTo((x + core[0]) / 2, Math.min(y, core[1]) - H * .24, core[0], core[1]); ctx.stroke()
        const k = (t * .3 + i * .33) % 1
        const qx = (1-k)**2*x + 2*(1-k)*k*((x+core[0])/2) + k*k*core[0]
        const qy = (1-k)**2*y + 2*(1-k)*k*(Math.min(y,core[1])-H*.24) + k*k*core[1]
        ctx.save();ctx.shadowColor='#fb923c';ctx.shadowBlur=8;ctx.fillStyle='#fb923c';ctx.beginPath();ctx.arc(qx,qy,2.5,0,7);ctx.fill();const kk=(k+.45)%1;ctx.globalAlpha=.6;ctx.beginPath();ctx.arc((1-kk)**2*x+2*(1-kk)*kk*((x+core[0])/2)+kk*kk*core[0],(1-kk)**2*y+2*(1-kk)*kk*(Math.min(y,core[1])-H*.24)+kk*kk*core[1],1.6,0,7);ctx.fill();ctx.restore();const pr=((t*.7+i*.33)%1);ctx.strokeStyle=`rgba(239,68,68,${.5*(1-pr)})`;ctx.beginPath();ctx.arc(x,y,5+pr*15,0,7);ctx.stroke()
        ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill()
        ctx.fillStyle = 'rgba(224,242,254,.95)'; ctx.font = 'bold 9px ui-monospace, monospace'; ctx.textAlign = 'center'; ctx.fillText(label, x, y - 9)
      })
      ctx.fillStyle = '#22d3ee'; ctx.beginPath(); ctx.arc(core[0], core[1], 5, 0, 7); ctx.fill()
      ctx.fillStyle = '#e0f2fe'; ctx.font = 'bold 9px ui-monospace, monospace'; ctx.textAlign = 'center'
      ctx.fillText(`${(domains || []).filter((d) => d.verified).length} VERIFIED DOMAIN${(domains || []).filter((d) => d.verified).length === 1 ? '' : 'S'}`, core[0], core[1] + 18)
      raf = requestAnimationFrame(draw)
    }
    draw(); return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize) }
  }, [domains])
  return <canvas ref={ref} className="map-canvas" role="img" aria-label="Global coverage map" />
}

/* ---------------- Dashboard ---------------- */

function Dashboard({ go, focusSignal, notify, themeCtl, user, onPlan }) {
  const { t } = useLang()
  const [domain, setDomain] = useState('')
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState('')
  const [stats, setStats] = useState(null)
  const [statsError, setStatsError] = useState('')
  const [loadingStats, setLoadingStats] = useState(true)
  const [domains, setDomains] = useState([])
  const [audit, setAudit] = useState([])
  const [latest, setLatest] = useState(null)
  const [autoRefresh, setAutoRefresh] = useState(true)
  const [updatedAt, setUpdatedAt] = useState(null)
  const inputRef = useRef(null)
  const now = useNow()

  const loadStats = useCallback(async () => {
    try {
      const [st, doms, events] = await Promise.all([
        api.stats(), api.listDomains().catch(() => []), api.auditLog().catch(() => []),
      ])
      setStats(st); setDomains(doms); setAudit(events); setStatsError(''); setUpdatedAt(new Date())
      if (st?.plan) onPlan?.(st.plan)
      const lastDone = (st.recent_scans || []).find((r) => isDone(r.status))
      if (lastDone) { try { setLatest(await api.getScan(lastDone.id)) } catch { /* keep previous */ } }
    } catch (e) { setStatsError(e.message) } finally { setLoadingStats(false) }
  }, [onPlan])

  useEffect(() => { loadStats() }, [loadStats])
  useEffect(() => {
    if (!autoRefresh) return undefined
    const id = setInterval(loadStats, 5000)
    return () => clearInterval(id)
  }, [autoRefresh, loadStats])
  useEffect(() => {
    if (focusSignal > 0) { inputRef.current?.focus(); inputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }
  }, [focusSignal])

  const startScan = async (e) => {
    e.preventDefault()
    const hostname = normalizeHostname(domain)
    if (!isPlausibleHostname(hostname)) { setFormError('Enter a valid domain, for example example.com'); return }
    setBusy(true); setFormError('')
    try {
      let record
      try { record = await api.addDomain(hostname) } catch (err) {
        const existing = (await api.listDomains()).find((d) => normalizeHostname(d.hostname) === hostname)
        if (!existing) throw err
        record = existing
      }
      if (record.verified) {
        const scan = await api.startScan(record.id)
        notify(`Scan started for ${hostname}`); go('scanner', { scanId: scan.id })
      } else {
        notify(`${hostname} added. Verify ownership first — then scanning unlocks.`)
        go('domains', { domainId: record.id })
      }
    } catch (err) {
      if (err.status === 403) { setFormError('This domain is not verified yet. Verify ownership in Domains before scanning.'); go('domains') }
      else setFormError(err.message)
    } finally { setBusy(false) }
  }

  const recent = stats?.recent_scans || []
  const findings = latest?.findings || []
  const counts = latest?.severity_counts || findings.reduce((acc, f) => {
    const k = String(f.severity || 'low').toLowerCase(); acc[k] = (acc[k] || 0) + 1; return acc
  }, {})
  const running = recent.filter((r) => !isDone(r.status) && !isFailed(r.status)).length
  const latestScore = recent.find((r) => r.score != null)?.score
  const scoreSeries = [...recent].reverse().map((r) => r.score).filter((v) => v != null)
  const kpis = [
    { label: t('kpiOpen'), value: findings.length, tone: 'red', sub: `${counts.critical || 0} critical · ${counts.high || 0} high`, spark: [findings.length], color: '#ef4444', icon: Zap },
    { label: t('kpiCritical'), value: counts.critical || 0, tone: 'red', sub: 'Require action first', spark: [counts.critical || 0], color: '#f87171', icon: AlertTriangle },
    { label: t('kpiVerified'), value: stats?.verified_domains ?? 0, tone: 'green', sub: `${domains.length} total domains`, spark: [stats?.verified_domains ?? 0], color: '#34d399', icon: ShieldCheck },
    { label: t('kpiRunning'), value: running, tone: 'blue', sub: `${stats?.total_scans ?? 0} total scans`, spark: scoreSeries, color: '#38bdf8', icon: Radar },
    { label: t('kpiScore'), value: latestScore ?? 0, tone: 'amber', sub: latestScore == null ? 'No completed scan yet' : `${riskBand(latestScore).label} · / 100`, spark: scoreSeries, color: '#fbbf24', icon: Activity },
    { label: t('kpiAllTime'), value: stats?.findings_found ?? 0, tone: 'cyan', sub: 'Across every scan', spark: [stats?.findings_found ?? 0], color: '#22d3ee', icon: ScanSearch },
  ]

  return (
    <div className="page ops-page">
      <header className="ops-head">
        <div>
          <h1>{t('opsTitle')}</h1>
          <p className="muted">{t('opsSub')}</p>
        </div>
        <div className="ops-controls">
          <span className="live-pill"><span className="live-dot" /> LIVE</span>
          {user && <button type="button" className={isPaidPlan(user.plan) ? 'plan-chip paid' : 'plan-chip'} onClick={() => go('pricing')}><Crown size={13} /> {planLabel(user.plan_name || user.plan)} {t('plan')}</button>}
          {themeCtl && <ThemePill {...themeCtl} />}
          {themeCtl && <ThemeToggle {...themeCtl} />}
          <span className="ops-clock">{clockText(now)}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={loadStats}><RefreshCw size={14} /> {t('refresh')}</button>
          <label className="auto-toggle">
            {t('autoRefresh')}
            <button type="button" role="switch" aria-checked={autoRefresh} className={autoRefresh ? 'switch on' : 'switch'} onClick={() => setAutoRefresh((v) => !v)}><span /></button>
          </label>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => document.documentElement.requestFullscreen?.().catch(() => {})}>
            <Maximize2 size={14} /> {t('wallMode')}
          </button>
        </div>
      </header>

      <ErrorBanner message={statsError} onRetry={loadStats} />

      <section className="kpi-strip" aria-label="Key metrics">
        {kpis.map(({ label, value, tone, sub, spark, color, icon: Icon }) => (
          <article key={label} className={`kpi kpi-${tone}`}>
            <div className="kpi-top"><Icon size={14} /><span>{label}</span></div>
            <div className="kpi-mid">
              <strong>{loadingStats ? '—' : <CountUp value={value} />}</strong>
              <Sparkline values={spark} color={color} />
            </div>
            <span className="kpi-sub">{sub}</span>
          </article>
        ))}
      </section>

      <div className="ops-grid-main">
        <section className="card ops-panel">
          <div className="card-head">
            <h2>{t('scanQueue')}</h2>
            <span className="panel-meta"><span className="live-dot small" /> {running} running</span>
          </div>
          <form onSubmit={startScan} className="scan-form ops-scan-form">
            <label className="input-wrap">
              <Globe size={15} />
              <span className="sr-only">Domain to scan</span>
              <input ref={inputRef} value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="yourdomain.com" autoComplete="off" spellCheck="false" />
            </label>
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
              {busy ? <Loader2 size={15} className="spin" /> : <ScanSearch size={15} />} {t('scan')}
            </button>
          </form>
          {formError && <p className="form-error" role="alert">{formError}</p>}
          <div className="queue-list">
            {recent.length === 0 && !loadingStats && <p className="muted small">No scans yet. Add a verified domain above to start.</p>}
            {recent.slice(0, 5).map((scan) => {
              const pct = isDone(scan.status) ? 100 : isFailed(scan.status) ? 100 : 45
              return (
                <button key={scan.id} type="button" className="queue-row" onClick={() => go(isDone(scan.status) ? 'report' : 'scanner', { scanId: scan.id })}>
                  <span className={isDone(scan.status) ? 'q-dot done' : isFailed(scan.status) ? 'q-dot failed' : 'q-dot running'} />
                  <span className="q-main">
                    <span className="q-name">{scan.domain}</span>
                    <span className="q-sub">{scan.status} · {fmtDate(scan.created_at)}{scan.score != null ? ` · score ${scan.score}` : ''}</span>
                  </span>
                  <span className="q-bar"><span style={{ width: `${pct}%` }} /></span>
                  <span className="q-pct">{pct}%</span>
                </button>
              )
            })}
          </div>
          <div className="panel-foot">
            <span>Checks: headers · TLS · cookies · CORS · files · secrets</span>
            <button type="button" className="link-btn" onClick={() => go('domains')}>{t('viewDomains')}</button>
          </div>
        </section>

        <section className="card ops-panel network-panel">
          <div className="card-head">
            <h2><span className="live-dot small" /> {t('liveGraph')}</h2>
            <span className="panel-meta">{domains.length} domains · {findings.length} findings · 6 checks</span>
          </div>
          <NetworkGraph domains={domains} findings={findings} />
          <div className="graph-legend">
            <span><i style={{ background: '#34d399' }} /> Verified</span>
            <span><i style={{ background: '#22d3ee' }} /> Check</span>
            <span><i style={{ background: '#eab308' }} /> Pending</span>
            <span><i style={{ background: '#ef4444' }} /> Critical</span>
            <span className="muted">{updatedAt ? `Updated ${updatedAt.toLocaleTimeString()}` : ''}</span>
          </div>
        </section>

        <section className="card ops-panel">
          <div className="card-head">
            <h2>{t('severity')}</h2>
            <span className="panel-meta">Latest scan</span>
          </div>
          <SeverityDonut counts={counts} />
          {latest
            ? <button type="button" className="link-btn" onClick={() => go('report', { scanId: latest.id })}>{t('viewReport')}</button>
            : <p className="muted small">Run a scan to populate severity data.</p>}
        </section>
      </div>

      <div className="ops-grid-bottom">
        <section className="card ops-panel">
          <div className="card-head"><h2>{t('coverage')}</h2><span className="panel-meta">Verified domains</span></div>
          <CoverageMap domains={domains} />
          <div className="graph-legend">
            <span><i style={{ background: '#ef4444' }} /> Region</span>
            <span><i style={{ background: '#fb923c' }} /> Check traffic</span>
            <span><i style={{ background: '#22d3ee' }} /> VibeCheck</span>
          </div>
        </section>

        <section className="card ops-panel">
          <div className="card-head">
            <h2>{t('auditStream')}</h2>
            <span className="panel-meta stream-on"><span className="live-dot small" /> Streaming</span>
          </div>
          <div className="audit-stream">
            {audit.length === 0 && <p className="muted small">No events yet.</p>}
            {audit.slice(0, 7).map((ev, i) => (
              <div key={ev.id ?? i} className="audit-row feed-in" style={{animationDelay:`${i*90}ms`}}>
                <span className="audit-time">{ev.created_at ? new Date(ev.created_at).toLocaleTimeString(undefined, { hour12: false }) : '—'}</span>
                <span className="badge audit-badge">{String(ev.event || 'event').replace(/_/g, ' ')}</span>
                <span className="audit-detail">{ev.domain ? `${ev.domain} · ` : ''}{ev.detail || ''}</span>
              </div>
            ))}
          </div>
          <div className="panel-foot">
            <span>Showing {Math.min(7, audit.length)} of {audit.length} events</span>
            <button type="button" className="link-btn" onClick={() => go('audit')}>{t('openAudit')}</button>
          </div>
        </section>

        <section className="card ops-panel">
          <div className="card-head">
            <h2>{t('findings')} {findings.length > 0 && <span className="count-pill">{findings.length}</span>}</h2>
            {latest && <button type="button" className="link-btn" onClick={() => go('report', { scanId: latest.id })}>{t('viewAll')}</button>}
          </div>
          <div className="findings-mini">
            {findings.length === 0 && <p className="muted small">No findings from the latest scan.</p>}
            {findings.slice(0, 5).map((f, i) => (
              <button key={f.id ?? i} type="button" className={`finding-mini feed-in sev-edge-${String(f.severity).toLowerCase()}`}
                onClick={() => latest && go('report', { scanId: latest.id })}>
                <span className="fm-main">
                  <span className="fm-title">{f.title}</span>
                  <span className="fm-sub">{latest?.domain}</span>
                </span>
                <span className={sevClass(f.severity)}>{f.severity}</span>
              </button>
            ))}
          </div>
          <div className="panel-foot"><span>Read-only checks · verified domains only</span></div>
        </section>
      </div>
    </div>
  )
}

/* ---------------- Scanner ---------------- */

function Scanner({ scanId, go }) {
  const { t } = useLang()
  const [scan, setScan] = useState(null)
  const [error, setError] = useState('')
  const navigated = useRef(false)

  const poll = useCallback(async () => {
    if (!scanId) return
    try {
      setScan(await api.getScan(scanId))
      setError('')
    } catch (e) {
      setError(e.message)
    }
  }, [scanId])

  useEffect(() => {
    if (!scanId) return undefined
    poll()
    const id = setInterval(poll, 1000)
    return () => clearInterval(id)
  }, [poll, scanId])

  const done = isDone(scan?.status)
  const failed = isFailed(scan?.status)

  useEffect(() => {
    if (done && !navigated.current) {
      navigated.current = true
      const t = setTimeout(() => go('report', { scanId }), 900)
      return () => clearTimeout(t)
    }
    return undefined
  }, [done, go, scanId])

  if (!scanId) {
    return (
      <div className="page narrow">
        <EmptyState title="No scan selected" hint="Start a scan from the dashboard, or pick a verified domain in Domains.">
          <button type="button" className="btn btn-primary" onClick={() => go('dashboard')}>Go to Dashboard</button>
        </EmptyState>
      </div>
    )
  }

  const stepIdx = activeStepIndex(scan)
  const progress = done ? 100 : Math.max(0, Math.min(100, Number(scan?.progress) || 0))

  return (
    <div className="page narrow">
      <button type="button" className="btn btn-ghost btn-sm back-btn" onClick={() => go('dashboard')}>
        <ArrowLeft size={15} /> {t('backDashboard')}
      </button>
      <header className="page-head">
        <div>
          <h1>{done ? t('scanComplete') : failed ? t('scanFailed') : t('scanning')}</h1>
          <p className="muted">
            <span className="cell-main">{scan?.domain || 'Your domain'}</span>
            {scan?.current_step && !done ? ` — ${scan.current_step}` : ''}
          </p>
        </div>
        <span className={statusClass(scan?.status || 'running')}>{scan?.status || 'running'}</span>
      </header>

      <ErrorBanner message={error} onRetry={poll} />
      {failed && (
        <div className="alert alert-error" role="alert">
          <AlertTriangle size={16} />
          <span>{scan?.error || 'Something went wrong during this scan.'}</span>
        </div>
      )}

      <section className="card">
        <div className="progress-row">
          <div className="progress-bar" role="progressbar" aria-valuenow={Math.round(progress)} aria-valuemin="0" aria-valuemax="100">
            <div className="progress-fill" style={{ width: `${progress}%` }} />
          </div>
          <span className="progress-num">{Math.round(progress)}%</span>
        </div>
        <ol className="steps">
          {SCAN_STEPS.map((step, i) => {
            const state = i < stepIdx || done ? 'done' : i === stepIdx && !failed ? 'active' : 'todo'
            return (
              <li key={step.key} className={`step step-${state}`}>
                <span className="step-icon">
                  {state === 'done' ? <Check size={15} />
                    : state === 'active' ? <Loader2 size={15} className="spin" />
                      : <Circle size={13} />}
                </span>
                <span className="step-text">
                  <span className="step-label">{step.label}</span>
                  <span className="step-desc">{step.desc}</span>
                </span>
                <span className="step-state">
                  {state === 'done' ? 'Done' : state === 'active' ? 'Running' : 'Queued'}
                </span>
              </li>
            )
          })}
        </ol>
        <p className="muted small">Read-only checks on a verified domain. This usually takes under a minute.</p>
      </section>
    </div>
  )
}

/* ---------------- Report ---------------- */

function FindingCard({ finding, limited = false, go }) {
  const { t } = useLang()
  const [open, setOpen] = useState(false)
  const sev = String(finding.severity || 'info').toLowerCase()
  const fixSteps = Array.isArray(finding.fix_steps)
    ? finding.fix_steps
    : finding.fix_steps ? [finding.fix_steps] : []
  return (
    <article className="finding">
      <button type="button" className="finding-head" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <span className={`sev-dot sev-bg-${sev}`} aria-hidden="true" />
        <span className="finding-title-wrap">
          <span className="finding-title">{finding.title || 'Finding'}</span>
          {finding.risk && <span className="finding-risk">{finding.risk}</span>}
        </span>
        <span className={sevClass(sev)}>{sev}</span>
        <ChevronDown size={16} className={open ? 'chev open' : 'chev'} />
      </button>
      {open && (
        <div className="finding-body">
          {finding.evidence && (
            <div>
              <h3>{t('evidence')}</h3>
              <pre className="code">{typeof finding.evidence === 'string' ? finding.evidence : JSON.stringify(finding.evidence, null, 2)}</pre>
            </div>
          )}
          {finding.risk && (
            <div>
              <h3>{t('whyMatters')}</h3>
              <p>{finding.risk}</p>
            </div>
          )}
          {fixSteps.length > 0 && (
            <div>
              <h3>{t('howToFix')}</h3>
              <ol className="fix-list">
                {fixSteps.map((s, i) => <li key={i}>{s}</li>)}
              </ol>
            </div>
          )}
          {finding.ai_fix_prompt && (
            <div>
              <div className="finding-prompt-head">
                <h3>{t('aiPrompt')}</h3>
                <CopyButton text={finding.ai_fix_prompt} label={t('copyPrompt')} />
              </div>
              <p className="code-text">{finding.ai_fix_prompt}</p>
            </div>
          )}
          {limited && !finding.evidence && fixSteps.length === 0 && (
            <div className="locked-box">
              <Lock size={15} />
              <span>{t('lockedDetail')}</span>
              {go && <button type="button" className="btn btn-primary btn-sm" onClick={() => go('pricing')}><Crown size={14} /> {t('upgrade')}</button>}
            </div>
          )}
        </div>
      )}
    </article>
  )
}

function Report({ scanId, go, user, notify }) {
  const { t } = useLang()
  const [pdfBusy, setPdfBusy] = useState(false)
  const [pdfError, setPdfError] = useState('')
  const [scan, setScan] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('all')

  const load = useCallback(async () => {
    if (!scanId) { setLoading(false); return }
    setLoading(true)
    try {
      setScan(await api.getScan(scanId))
      setError('')
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [scanId])

  useEffect(() => { load() }, [load])

  if (!scanId) {
    return (
      <div className="page narrow">
        <EmptyState title="No report selected" hint="Run a scan first, then open its report here.">
          <button type="button" className="btn btn-primary" onClick={() => go('dashboard')}>Go to Dashboard</button>
        </EmptyState>
      </div>
    )
  }
  if (loading) return <div className="page narrow"><p className="muted">Loading report…</p></div>

  const findings = scan?.findings || []
  const counts = scan?.severity_counts || findings.reduce((acc, f) => {
    const k = String(f.severity || 'low').toLowerCase()
    acc[k] = (acc[k] || 0) + 1
    return acc
  }, {})
  const band = riskBand(scan?.score)
  const severities = ['critical', 'high', 'medium', 'low', 'info'].filter((s) => counts[s])
  const shown = filter === 'all' ? findings : findings.filter((f) => String(f.severity).toLowerCase() === filter)
  const limited = Boolean(scan?.plan_limited) || !isPaidPlan(user?.plan)
  const downloadPdf = async () => {
    setPdfBusy(true); setPdfError('')
    try {
      const blob = await api.downloadScanPdf(scanId)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url; a.download = `vibecheck-report-${scanId}.pdf`
      document.body.appendChild(a); a.click(); a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 4000)
      notify?.('PDF report downloaded')
    } catch (e) {
      if (e.status === 402 || e.status === 403) { setPdfError(t('freeSummary')); go('pricing') }
      else setPdfError(e.message)
    } finally { setPdfBusy(false) }
  }

  return (
    <div className="page">
      <button type="button" className="btn btn-ghost btn-sm back-btn" onClick={() => go('dashboard')}>
        <ArrowLeft size={15} /> {t('backDashboard')}
      </button>
      <header className="page-head">
        <div>
          <h1>{t('scanReport')}</h1>
          <p className="muted">
            <span className="cell-main">{scan?.domain}</span>
            {' · '}{fmtDate(scan?.completed_at || scan?.created_at)}
            {scan?.verified !== false && <> · <span className="badge st-done">Verified domain</span></>}
          </p>
        </div>
        <div className="report-actions">
          <span className={statusClass(scan?.status)}>{scan?.status}</span>
          {limited ? (
            <button type="button" className="btn btn-outline btn-sm" onClick={() => go('pricing')}>
              <Lock size={14} /> {t('pdfLocked')} · {t('upgrade')}
            </button>
          ) : (
            <button type="button" className="btn btn-primary btn-sm" disabled={pdfBusy} onClick={downloadPdf}>
              {pdfBusy ? <Loader2 size={14} className="spin" /> : <FileDown size={14} />} {t('downloadPdf')}
            </button>
          )}
        </div>
      </header>

      <ErrorBanner message={error} onRetry={load} />
      {pdfError && <div className="alert alert-warn" role="alert"><Lock size={16} /><span>{pdfError}</span></div>}
      {limited && (
        <div className="alert alert-warn free-summary" role="note">
          <Lock size={16} />
          <span>{t('freeSummary')}</span>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => go('pricing')}><Crown size={14} /> {t('upgrade')}</button>
        </div>
      )}

      <section className="card score-card">
        <ScoreRing score={scan?.score} />
        <div className="score-text">
          <h2>{t('securityScore')}</h2>
          <p className="muted">
            {scan?.score == null
              ? 'No score was returned for this scan.'
              : findings.length === 0
                ? 'No findings in the checks that ran. Keep verifying regularly.'
                : 'Fix the highlighted items below, starting with critical and high severity.'}
          </p>
          <span className={`badge band-${band.tone}`}>{band.label}</span>
        </div>
        <div className="sev-summary">
          {severities.length === 0
            ? <span className="muted small">No findings</span>
            : severities.map((sev) => (
              <div key={sev} className="sev-row">
                <span className={sevClass(sev)}>{sev}</span>
                <span className="cell-num">{counts[sev]}</span>
              </div>
            ))}
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>{t('findings')} ({findings.length})</h2>
          {severities.length > 1 && (
            <div className="filter-row" role="group" aria-label="Filter by severity">
              {['all', ...severities].map((s) => (
                <button
                  key={s}
                  type="button"
                  className={filter === s ? 'chip chip-active' : 'chip'}
                  onClick={() => setFilter(s)}
                >
                  {s}
                </button>
              ))}
            </div>
          )}
        </div>
        {shown.length === 0 ? (
          <EmptyState title="No findings" hint="No findings in the checks that ran for this filter." />
        ) : (
          <div className="findings">
            {shown.map((f, i) => <FindingCard key={f.id ?? i} finding={f} limited={limited} go={go} />)}
          </div>
        )}
      </section>

      <p className="muted small disclaimer">
        {scan?.disclaimer || 'VibeCheck runs safe, read-only checks on the outside of your site. It cannot see your server code, database, or login logic — a clean result does not prove your app is secure.'}
      </p>
    </div>
  )
}

/* ---------------- Domains ---------------- */

function CodeRow({ label, value }) {
  if (!value) return null
  return (
    <div className="code-row">
      <span className="code-label">{label}</span>
      <div className="code-line">
        <code>{value}</code>
        <CopyButton text={value} />
      </div>
    </div>
  )
}

function DomainRow({ domain, highlighted, go, notify, onChanged }) {
  const { t } = useLang()
  const [open, setOpen] = useState(!domain.verified || highlighted)
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')
  const expiry = expiryText(domain.expires_at)
  const expired = domain.verified && expiry?.expired
  const verified = domain.verified && !expired

  useEffect(() => { if (highlighted) setOpen(true) }, [highlighted])

  const verify = async (method) => {
    setBusy(method)
    setMessage('')
    try {
      const updated = await api.verifyDomain(domain.id, method)
      if (updated?.verified) notify(`${domain.hostname} verified. Scanning is unlocked.`)
      else setMessage('Not verified yet — the token was not found. DNS can take a few minutes to update; check the value and try again.')
      await onChanged()
    } catch (e) {
      setMessage(e.message)
    } finally {
      setBusy('')
    }
  }

  const scan = async () => {
    setBusy('scan')
    setMessage('')
    try {
      const created = await api.startScan(domain.id)
      notify(`Scan started for ${domain.hostname}`)
      go('scanner', { scanId: created.id })
    } catch (e) {
      setMessage(e.status === 403
        ? 'This domain is not verified yet. Complete ownership verification below before scanning.'
        : e.message)
      setOpen(true)
    } finally {
      setBusy('')
    }
  }

  return (
    <article className={highlighted ? 'domain-row highlighted' : 'domain-row'}>
      <div className="domain-main">
        <span className={verified ? 'domain-icon ok' : 'domain-icon'}>
          {verified ? <BadgeCheck size={18} /> : <Lock size={17} />}
        </span>
        <div className="domain-info">
          <span className="cell-main break">{domain.hostname}</span>
          <span className="muted small">
            {expired ? 'Verification expired' : domain.verified ? 'Verified' : 'Not verified'}
            {domain.verified_at && <> · Verified {fmtDate(domain.verified_at)}</>}
            {expiry && <> · {expiry.label}</>}
            {domain.created_at && <> · Added {fmtDate(domain.created_at)}</>}
          </span>
        </div>
        <span className={verified ? 'badge st-done' : 'badge sev-medium'}>
          {verified ? 'Verified' : expired ? 'Expired' : 'Pending'}
        </span>
        <div className="domain-actions">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={!verified || busy === 'scan'}
            title={verified ? `Scan ${domain.hostname}` : 'Verify ownership first'}
            onClick={scan}
          >
            {busy === 'scan' ? <Loader2 size={14} className="spin" /> : <Radar size={14} />} {t('scan')}
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
            {verified ? t('details') : t('verify')} <ChevronDown size={14} className={open ? 'chev open' : 'chev'} />
          </button>
        </div>
      </div>

      {open && (
        <div className="domain-detail">
          {!verified && (
            <p className="muted small">
              Prove you own <strong className="cell-main">{domain.hostname}</strong> with one of the
              methods below, then press Verify. Verification expires after 30 days.
            </p>
          )}
          <div className="verify-grid">
            <div className="verify-box">
              <h3>DNS TXT record</h3>
              <CodeRow label="Record name" value={domain.dns_txt?.name} />
              <CodeRow label="Record value" value={domain.dns_txt?.value || domain.token} />
              <button type="button" className="btn btn-secondary btn-sm" disabled={!!busy} onClick={() => verify('dns')}>
                {busy === 'dns' ? <Loader2 size={14} className="spin" /> : <Check size={14} />} Verify via DNS
              </button>
            </div>
            <div className="verify-box">
              <h3>Well-known file</h3>
              <CodeRow label="File URL" value={domain.well_known?.url} />
              <CodeRow label="File content (token)" value={domain.well_known?.content || domain.token} />
              <button type="button" className="btn btn-secondary btn-sm" disabled={!!busy} onClick={() => verify('http')}>
                {busy === 'http' ? <Loader2 size={14} className="spin" /> : <Check size={14} />} Verify via file
              </button>
            </div>
          </div>
          <CodeRow label="Verification token" value={domain.token} />
          {message && <p className="form-error" role="alert">{message}</p>}
        </div>
      )}
    </article>
  )
}

function Domains({ highlightId, go, notify }) {
  const { t } = useLang()
  const [domains, setDomains] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [hostname, setHostname] = useState('')
  const [adding, setAdding] = useState(false)
  const [formError, setFormError] = useState('')

  const load = useCallback(async () => {
    try {
      setDomains(await api.listDomains())
      setError('')
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const add = async (e) => {
    e.preventDefault()
    const host = normalizeHostname(hostname)
    if (!isPlausibleHostname(host)) {
      setFormError('Enter a valid domain, for example example.com')
      return
    }
    setAdding(true)
    setFormError('')
    try {
      const created = await api.addDomain(host)
      setHostname('')
      notify(created.verified ? `${host} is already verified.` : `${host} added — verify ownership to unlock scanning.`)
      await load()
      if (created.id) go('domains', { domainId: created.id })
    } catch (err) {
      const existing = domains.find((d) => normalizeHostname(d.hostname) === host)
      if (existing) {
        notify(`${host} is already in your domains.`)
        go('domains', { domainId: existing.id })
      } else {
        setFormError(err.message)
      }
    } finally {
      setAdding(false)
    }
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>{t('domainsTitle')}</h1>
          <p className="muted">{t('domainsSub')}</p>
        </div>
      </header>

      <form onSubmit={add} className="card add-form">
        <label className="input-wrap grow">
          <Globe size={16} />
          <span className="sr-only">Domain to add</span>
          <input
            value={hostname}
            onChange={(e) => setHostname(e.target.value)}
            placeholder="Add a domain (e.g. example.com)"
            autoComplete="off"
            spellCheck="false"
          />
        </label>
        <button type="submit" className="btn btn-primary" disabled={adding}>
          {adding ? <Loader2 size={16} className="spin" /> : <Plus size={16} />} {t('addDomain')}
        </button>
      </form>
      {formError && <p className="form-error" role="alert">{formError}</p>}
      <ErrorBanner message={error} onRetry={load} />

      {loading ? (
        <p className="muted">{t('loading')}</p>
      ) : domains.length === 0 ? (
        <EmptyState title="No domains yet" hint="Add your first domain above. You will get a token and two simple ways to prove ownership." />
      ) : (
        <section className="card domains-card">
          {domains.map((d) => (
            <DomainRow
              key={d.id}
              domain={d}
              highlighted={String(d.id) === String(highlightId)}
              go={go}
              notify={notify}
              onChanged={load}
            />
          ))}
        </section>
      )}
    </div>
  )
}

/* ---------------- Audit / About ---------------- */

function AuditLog() {
  const { t } = useLang()
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setEvents(await api.auditLog())
      setError('')
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>{t('auditTitle')}</h1>
          <p className="muted">{t('auditSub')}</p>
        </div>
      </header>
      <ErrorBanner message={error} onRetry={load} />
      {loading ? (
        <p className="muted">{t('loading')}</p>
      ) : events.length === 0 ? (
        <EmptyState title="No activity yet" hint="Add a domain or run a scan and the event will be recorded here." />
      ) : (
        <section className="card table-card">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th>{t('event')}</th><th>{t('domain')}</th><th>{t('detail')}</th><th>{t('when')}</th></tr>
              </thead>
              <tbody>
                {events.map((ev, i) => (
                  <tr key={ev.id ?? i}>
                    <td className="cell-main capitalize">{String(ev.event || 'event').replace(/_/g, ' ')}</td>
                    <td className="break">{ev.domain || '—'}</td>
                    <td className="muted">{ev.detail || '—'}</td>
                    <td className="muted nowrap">{fmtDate(ev.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}

function About({ go }) {
  const { t } = useLang()
  const checks = [
    'Security headers (CSP, HSTS, X-Frame-Options and friends)',
    'TLS / HTTPS setup and certificate health',
    'Cookie flags (Secure, HttpOnly, SameSite)',
    'CORS configuration that is too open',
    'Exposed files like .env, backups and config left public',
    'Leaked secrets and API keys visible in pages',
  ]
  return (
    <div className="page narrow">
      <header className="page-head">
        <div>
          <h1>{t('aboutTitle')}</h1>
          <p className="muted">
            Scan. Secure. Grow. — an AI website security scanner for small businesses,
            built for sites made fast with AI tools.
          </p>
        </div>
      </header>
      <section className="card">
        <h2>What it checks</h2>
        <ul className="about-list">
          {checks.map((c) => (
            <li key={c}><Check size={15} className="ok-icon" /> {c}</li>
          ))}
        </ul>
      </section>
      <section className="card">
        <h2>How it stays safe</h2>
        <ul className="about-list plain">
          <li><strong>Verified domains only.</strong> Ownership is proved with a DNS TXT record or a well-known file before any scan can run, and verification expires after 30 days.</li>
          <li><strong>Read-only checks.</strong> VibeCheck only reads what your site already shows the public internet — it never logs in, submits forms, or changes anything.</li>
          <li><strong>Secrets stay masked.</strong> If a leaked key is found, the report shows enough to locate it, never the full secret.</li>
          <li><strong>Everything is logged.</strong> Domain, verification and scan events land in the Audit Log.</li>
        </ul>
      </section>
      <div className="alert alert-warn">
        <AlertTriangle size={16} />
        <span>
          <strong>Honest limit:</strong> a clean result does not prove your app is secure.
          VibeCheck checks the outside of your site; it cannot see server code, database
          rules, or login logic.
        </span>
      </div>
      <div>
        <button type="button" className="btn btn-primary" onClick={() => go('dashboard')}>
          {t('scanMySite')} <ArrowRight size={15} />
        </button>
      </div>
    </div>
  )
}


/* ---------------- Auth ---------------- */

function AuthScreen({ health, themeCtl, onAuth }) {
  const { t, lang } = useLang()
  const [mode, setMode] = useState('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const now = useNow()

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      const data = mode === 'register'
        ? await api.register({ email: email.trim(), password, name: name.trim() })
        : await api.login({ email: email.trim(), password })
      onAuth(data)
    } catch (err) {
      setError(err.message)
    } finally { setBusy(false) }
  }

  const features = lang === 'ru'
    ? ['Verified domains par read-only scans', 'Score, findings aur fix steps', 'Paid plans par PDF, schedules aur alerts']
    : ['Read-only scans on verified domains', 'Score, findings and fix steps', 'PDF, schedules and alerts on paid plans']

  return (
    <div className="auth-wrap">
      <header className="auth-top">
        <Logo />
        <div className="auth-top-actions">
          <span className="live-pill"><span className="live-dot" /> LIVE</span>
          <ThemePill {...themeCtl} compact />
          <ThemeToggle {...themeCtl} />
          <LangToggle />
        </div>
      </header>
      <main className="auth-main">
        <section className="auth-hero">
          <p className="auth-eyebrow"><span className="live-dot small" /> {t('tagline')} · {clockText(now)}</p>
          <h1>{t('authTitle')}</h1>
          <p className="muted auth-sub">{mode === 'register' ? t('authRegisterSub') : t('authSub')}</p>
          <ul className="auth-features">
            {features.map((f) => <li key={f}><ShieldCheck size={16} /> {f}</li>)}
          </ul>
          <div className="auth-demo">
            <Sparkles size={16} />
            <span>{health?.test_mode ? `${t('testMode')} — ${t('demoHint')}` : 'Verified domains only. Read-only checks. Your score, findings and fix steps in one live dashboard.'}</span>
          </div>
        </section>
        <section className="card auth-card">
          <div className="auth-tabs" role="tablist" aria-label="Authentication">
            <button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'auth-tab active' : 'auth-tab'} onClick={() => { setMode('login'); setError('') }}>{t('login')}</button>
            <button type="button" role="tab" aria-selected={mode === 'register'} className={mode === 'register' ? 'auth-tab active' : 'auth-tab'} onClick={() => { setMode('register'); setError('') }}>{t('register')}</button>
          </div>
          <form onSubmit={submit} className="auth-form">
            {mode === 'register' && (
              <label className="field">
                <span>{t('name')}</span>
                <span className="input-wrap"><User size={15} /><input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required placeholder="Aamir Khan" /></span>
              </label>
            )}
            <label className="field">
              <span>{t('email')}</span>
              <span className="input-wrap"><Mail size={15} /><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required placeholder="you@example.com" /></span>
            </label>
            <label className="field">
              <span>{t('password')}</span>
              <span className="input-wrap"><KeyRound size={15} /><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} required minLength={6} placeholder="••••••••" /></span>
            </label>
            {error && <p className="form-error" role="alert">{error}</p>}
            <button type="submit" className="btn btn-primary auth-submit" disabled={busy}>
              {busy ? <Loader2 size={16} className="spin" /> : <ShieldCheck size={16} />}
              {mode === 'register' ? t('register') : t('login')}
            </button>
          </form>
          <button type="button" className="link-btn auth-switch" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError('') }}>
            {mode === 'login' ? t('noAccount') : t('haveAccount')}
          </button>
          <p className="muted small auth-health">
            <span className={health?.ok ? 'dot dot-ok' : 'dot dot-bad'} />{' '}
            {health == null ? t('checking') : health.ok ? t('systemOnline') : t('apiOffline')}
          </p>
        </section>
      </main>
    </div>
  )
}

/* ---------------- Pricing / Upgrade ---------------- */

const ORDER_EMAIL = 'akbus.1318855@gmail.com'
const PLANS = [
  { key: 'free', name: 'Free', price: 0, free: true },
  { key: 'basic', name: 'Basic', price: 30 },
  { key: 'standard', name: 'Standard', price: 80, popular: true },
  { key: 'premium', name: 'Premium', price: 150 },
  { key: 'enterprise', name: 'Enterprise', price: 0 },
]

function Pricing({ user, notify, go }) {
  const { t, lang } = useLang()
  const [order, setOrder] = useState(null)
  const panelRef = useRef(null)

  const features = (plan) => {
    if (plan === 'free') return lang === 'ru'
      ? ['1 verified domain','Summary report — score aur finding titles','Manual scans','English / Roman Urdu']
      : ['1 verified domain','Summary report — score and finding titles','Manual scans','English / Roman Urdu']
    if (lang === 'ru') return [
      'Full findings — evidence aur fix steps ke saath',
      'PDF scan reports',
      'Scheduled scans aur alerts',
      plan === 'basic' ? '1 website ke liye behtareen' : plan === 'standard' ? 'Barhti hui websites ke liye' : 'Agencies aur multiple sites ke liye',
      plan === 'enterprise' ? 'Everything unlocked + priority support' : plan === 'premium' ? 'Priority support' : 'Email support',
    ]
    return [
      'Full findings with evidence and fix steps',
      'PDF scan reports',
      'Scheduled scans and alerts',
      plan === 'basic' ? 'Best for 1 website' : plan === 'standard' ? 'For growing websites' : 'For agencies and multiple sites',
      plan === 'enterprise' ? 'Everything unlocked + priority support' : plan === 'premium' ? 'Priority support' : 'Email support',
    ]
  }

  const openOrder = async (plan) => {
    // Visible panel immediately — never a silent mailto.
    setOrder({ plan, loading: true, data: null })
    setTimeout(() => panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60)
    let data
    try {
      data = await api.upgradeRequest(plan.key)
    } catch {
      data = {
        order_email: ORDER_EMAIL,
        subject: `VibeCheck ${plan.name} plan order (${plan.price ? `$${plan.price}/month` : 'custom'})`,
        body: `Assalam o Alaikum,\n\nI want to order the VibeCheck ${plan.name} plan (${plan.price ? `$${plan.price}/month` : 'custom pricing'}).\n\nName: ${user?.name || ''}\nAccount email: ${user?.email || ''}\nCurrent plan: ${planLabel(user?.plan_name || user?.plan)}\n\nPlease reply with payment details and plan activation steps.\n\nThank you.`,
      }
    }
    setOrder({ plan, loading: false, data: { order_email: ORDER_EMAIL, ...data } })
  }

  const mailto = order?.data
    ? `mailto:${order.data.order_email}?subject=${encodeURIComponent(order.data.subject || '')}&body=${encodeURIComponent(order.data.body || '')}`
    : '#'

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>{t('pricingTitle')}</h1>
          <p className="muted">{t('pricingSub')}</p>
        </div>
        {user && <span className={isPaidPlan(user.plan) ? 'plan-chip paid' : 'plan-chip'}><Crown size={13} /> {planLabel(user.plan_name || user.plan)} {t('plan')}</span>}
      </header>

      <section className="pricing-grid">
        {PLANS.map((plan) => {
          const current = String(user?.plan_name || user?.plan || 'free').toLowerCase() === plan.key
          return (
            <article key={plan.key} className={plan.popular ? 'card price-card popular' : 'card price-card'}>
              {plan.popular && <span className="popular-badge"><Sparkles size={12} /> {t('mostPopular')}</span>}
              <h2>{plan.name}</h2>
              <p className="price">{plan.free ? <><strong>$0</strong><span>{t('perMonth')}</span></> : plan.price ? <><strong>${plan.price}</strong><span>{t('perMonth')}</span></> : <strong>Custom</strong>}</p>
              <ul className="price-features">
                {features(plan.key).map((f) => <li key={f}><Check size={15} /> {f}</li>)}
              </ul>
              <button type="button" className={plan.popular ? 'btn btn-primary price-btn' : 'btn btn-secondary price-btn'}
                disabled={current} onClick={() => plan.free ? go('dashboard') : openOrder(plan)}>
                {current ? <><BadgeCheck size={15} /> {t('currentPlan')}</> : plan.free ? <><Sparkles size={15} /> Start free</> : <><Mail size={15} /> {t('orderNow')}</>}
              </button>
            </article>
          )
        })}
      </section>

      {order && (
        <section className="card order-panel" ref={panelRef} aria-live="polite">
          <div className="card-head">
            <h2><Mail size={16} /> {t('orderTitle')} — {order.plan.name} ({order.plan.price ? `$${order.plan.price}${t('perMonth')}` : 'Custom'})</h2>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOrder(null)}><X size={14} /> {t('close')}</button>
          </div>
          {order.loading ? (
            <p className="muted"><Loader2 size={15} className="spin" /> {t('preparing')}</p>
          ) : (
            <>
              <div className="order-fields">
                <div className="code-row">
                  <span className="code-label">{t('to')}</span>
                  <div className="code-line"><code>{order.data.order_email}</code><CopyButton text={order.data.order_email} label={t('copyEmail')} /></div>
                </div>
                <div className="code-row">
                  <span className="code-label">{t('subject')}</span>
                  <div className="code-line"><code>{order.data.subject}</code><CopyButton text={order.data.subject} /></div>
                </div>
                <label className="field">
                  <span>{t('message')}</span>
                  <textarea className="order-body" readOnly rows={9} value={order.data.body || ''} />
                </label>
              </div>
              <div className="order-actions">
                <a className="btn btn-primary" href={mailto}><Mail size={15} /> {t('openEmail')}</a>
                <CopyButton text={order.data.body} label={t('copyMessage')} />
                <CopyButton text={order.data.order_email} label={t('copyEmail')} />
              </div>
              <p className="muted small">{t('orderNote')}</p>
            </>
          )}
        </section>
      )}
    </div>
  )
}

/* ---------------- Schedules & Alerts ---------------- */

function SchedulesAlerts({ user, go, notify }) {
  const { t, lang } = useLang()
  const paid = isPaidPlan(user?.plan)
  const [domains, setDomains] = useState([])
  const [schedules, setSchedules] = useState([])
  const [alerts, setAlerts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [domainId, setDomainId] = useState('')
  const [intervalHours, setIntervalHours] = useState(24)
  const [busy, setBusy] = useState(false)
  const [deleting, setDeleting] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    const [doms, scheds, als] = await Promise.allSettled([
      api.listDomains(), api.listSchedules(), api.listAlerts(),
    ])
    if (doms.status === 'fulfilled') {
      setDomains(doms.value)
      const firstVerified = doms.value.find((d) => d.verified)
      if (firstVerified) setDomainId((cur) => cur || String(firstVerified.id))
    }
    if (scheds.status === 'fulfilled') setSchedules(scheds.value)
    if (als.status === 'fulfilled') setAlerts(als.value)
    const hardError = [doms, scheds, als].find((r) => r.status === 'rejected' && r.reason?.status !== 402 && r.reason?.status !== 403)
    setError(hardError ? hardError.reason.message : '')
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  const create = async (e) => {
    e.preventDefault()
    if (!paid) { go('pricing'); return }
    setBusy(true); setError('')
    try {
      await api.createSchedule({ domain_id: domainId, interval_hours: Number(intervalHours) })
      notify(lang === 'ru' ? 'Schedule add ho gaya' : 'Schedule added')
      await load()
    } catch (err) {
      if (err.status === 402 || err.status === 403) go('pricing')
      else setError(err.message)
    } finally { setBusy(false) }
  }

  const remove = async (id) => {
    setDeleting(id)
    try {
      await api.deleteSchedule(id)
      setSchedules((list) => list.filter((x) => String(x.id) !== String(id)))
      notify(lang === 'ru' ? 'Schedule delete ho gaya' : 'Schedule deleted')
    } catch (err) { setError(err.message) } finally { setDeleting(null) }
  }

  const domainName = (sch) =>
    sch.domain || sch.hostname || domains.find((d) => String(d.id) === String(sch.domain_id))?.hostname || `#${sch.domain_id}`

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>{t('schedulesTitle')}</h1>
          <p className="muted">{t('schedulesSub')}</p>
        </div>
        {user && <span className={paid ? 'plan-chip paid' : 'plan-chip'}><Crown size={13} /> {planLabel(user.plan_name || user.plan)} {t('plan')}</span>}
      </header>

      <ErrorBanner message={error} onRetry={load} />

      {!paid && (
        <section className="card paid-gate">
          <span className="gate-icon"><Lock size={22} /></span>
          <div>
            <h2>{t('paidGateTitle')}</h2>
            <p className="muted">{t('paidGateText')}</p>
          </div>
          <button type="button" className="btn btn-primary" onClick={() => go('pricing')}><Crown size={15} /> {t('upgrade')}</button>
        </section>
      )}

      <section className="card">
        <div className="card-head"><h2><CalendarClock size={16} /> {t('addSchedule')}</h2></div>
        <form onSubmit={create} className="schedule-form">
          <label className="field grow">
            <span>{t('domain')}</span>
            <select value={domainId} onChange={(e) => setDomainId(e.target.value)} required disabled={!paid}>
              <option value="">{t('selectDomain')}</option>
              {domains.map((d) => (
                <option key={d.id} value={d.id} disabled={!d.verified}>
                  {d.hostname}{d.verified ? '' : ' (pending)'}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{t('interval')}</span>
            <select value={intervalHours} onChange={(e) => setIntervalHours(e.target.value)} disabled={!paid}>
              {[6, 12, 24, 72, 168].map((h) => (
                <option key={h} value={h}>{t('every')} {h} {t('hours')}</option>
              ))}
            </select>
          </label>
          <button type="submit" className="btn btn-primary schedule-btn" disabled={busy || (paid && !domainId)}>
            {busy ? <Loader2 size={15} className="spin" /> : paid ? <Plus size={15} /> : <Lock size={15} />}
            {paid ? t('addSchedule') : t('upgrade')}
          </button>
        </form>

        {loading ? <p className="muted">{t('loading')}</p> : schedules.length === 0 ? (
          <p className="muted small schedule-empty">{t('noSchedules')}</p>
        ) : (
          <div className="schedule-list">
            {schedules.map((sch) => (
              <div key={sch.id} className="schedule-row">
                <span className="domain-icon ok"><Clock size={17} /></span>
                <div className="domain-info">
                  <span className="cell-main break">{domainName(sch)}</span>
                  <span className="muted small">
                    {t('every')} {sch.interval_hours} {t('hours')}
                    {sch.next_run_at && <> · {t('nextRun')}: {fmtDate(sch.next_run_at)}</>}
                    {sch.last_run_at && <> · {t('lastRun')}: {fmtDate(sch.last_run_at)}</>}
                  </span>
                </div>
                <span className="badge st-running">{sch.enabled === false ? 'paused' : 'active'}</span>
                <button type="button" className="btn btn-ghost btn-sm" disabled={deleting === sch.id} onClick={() => remove(sch.id)}>
                  {deleting === sch.id ? <Loader2 size={14} className="spin" /> : <Trash2 size={14} />} {t('delete')}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="card">
        <div className="card-head">
          <h2><BellRing size={16} /> {t('alertsTitle')} {alerts.length > 0 && <span className="count-pill">{alerts.length}</span>}</h2>
          <span className="panel-meta">{t('history')}</span>
        </div>
        {loading ? <p className="muted">{t('loading')}</p> : alerts.length === 0 ? (
          <EmptyState title={t('alertsTitle')} hint={t('noAlerts')} />
        ) : (
          <div className="alert-list">
            {alerts.map((al, i) => (
              <div key={al.id ?? i} className="alert-row feed-in" style={{ animationDelay: `${Math.min(i, 8) * 70}ms` }}>
                <span className="alert-icon"><Bell size={15} /></span>
                <div className="domain-info">
                  <span className="cell-main">{al.title || al.message || al.event || 'Alert'}</span>
                  <span className="muted small">
                    {al.domain || al.hostname || ''}{(al.domain || al.hostname) && al.detail ? ' · ' : ''}{al.detail || (al.message && al.title ? al.message : '')}
                  </span>
                </div>
                {al.severity && <span className={sevClass(al.severity)}>{al.severity}</span>}
                <span className="muted small nowrap">{fmtDate(al.created_at)}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}


/* ---------------- Settings ---------------- */

function SettingsPage({ user, go, themeCtl, onLogout }) {
  const { t } = useLang()
  return (
    <div className="page narrow">
      <header className="page-head">
        <div>
          <h1>{t('settings')}</h1>
          <p className="muted">{t('settingsSub')}</p>
        </div>
        <span className={isPaidPlan(user?.plan) ? 'plan-chip paid' : 'plan-chip'}><Crown size={13} /> {planLabel(user?.plan_name || user?.plan)} {t('plan')}</span>
      </header>

      <section className="card settings-card">
        <div className="card-head"><h2><User size={16} /> {t('account')}</h2></div>
        <div className="settings-user">
          <span className="user-avatar large">{(user?.name || user?.email || '?').trim().charAt(0).toUpperCase()}</span>
          <div className="domain-info">
            <span className="cell-main">{user?.name || '—'}</span>
            <span className="muted small">{t('signedInAs')} {user?.email}</span>
          </div>
          <span className={isPaidPlan(user?.plan) ? 'plan-badge paid' : 'plan-badge'}>{planLabel(user?.plan_name || user?.plan)}</span>
        </div>
        <div className="settings-actions">
          <button type="button" className="btn btn-primary btn-sm" onClick={() => go('pricing')}><Crown size={14} /> {t('pricing')}</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onLogout}><LogOut size={14} /> {t('logout')}</button>
        </div>
      </section>

      <section className="card settings-card">
        <div className="settings-row">
          <div>
            <h2>{t('language')}</h2>
            <p className="muted small">English / Roman Urdu</p>
          </div>
          <LangToggle />
        </div>
        <div className="settings-row">
          <div>
            <h2>{t('appearance')}</h2>
            <p className="muted small">Auto follows your local time — or set Day · Evening · Night manually</p>
          </div>
          <div className="settings-theme">
            <ThemeToggle {...themeCtl} />
            <ThemePill {...themeCtl} />
          </div>
        </div>
      </section>
    </div>
  )
}

/* ---------------- Shell ---------------- */

export default function App() {
  const themeCtl = useAutoTheme()
  const [lang, setLangState] = useState(() => (localStorage.getItem('vibecheck-lang') === 'ru' ? 'ru' : 'en'))
  const setLang = useCallback((l) => { setLangState(l); try { localStorage.setItem('vibecheck-lang', l) } catch { /* ignore */ } }, [])
  const t = useCallback((k) => STRINGS[lang]?.[k] || STRINGS.en[k] || k, [lang])
  const [user, setUser] = useState(null)
  const [authChecked, setAuthChecked] = useState(() => !getToken())
  const [page, setPage] = useState('dashboard')
  const [scanId, setScanId] = useState(null)
  const [domainId, setDomainId] = useState(null)
  const [focusSignal, setFocusSignal] = useState(0)
  const [health, setHealth] = useState(null)
  const [toast, setToast] = useState('')
  const [mobileOpen, setMobileOpen] = useState(false)
  const toastTimer = useRef(null)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined
    let raf = 0
    const onMove = (e) => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        document.documentElement.style.setProperty('--mx', e.clientX + 'px')
        document.documentElement.style.setProperty('--my', e.clientY + 'px')
        const el = e.target.closest && e.target.closest('.kpi,.ops-panel,.card')
        document.querySelectorAll('.spot-on').forEach((n) => { if (n !== el) { n.classList.remove('spot-on'); n.style.transform = '' } })
        if (el) {
          const r = el.getBoundingClientRect()
          const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height
          el.style.setProperty('--sx', (px * 100) + '%')
          el.style.setProperty('--sy', (py * 100) + '%')
          el.classList.add('spot-on')
          if (el.classList.contains('kpi')) el.style.transform = `perspective(700px) rotateX(${((.5-py)*5).toFixed(2)}deg) rotateY(${((px-.5)*6).toFixed(2)}deg) translateY(-2px)`
        }
      })
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => { window.removeEventListener('pointermove', onMove); cancelAnimationFrame(raf) }
  }, [])

  useEffect(() => {
    let alive = true
    api.health()
      .then((h) => { if (alive) setHealth({ ok: true, ...h }) })
      .catch(() => { if (alive) setHealth({ ok: false, test_mode: false }) })
    return () => { alive = false }
  }, [])

  useEffect(() => {
    const magic = new URLSearchParams(window.location.search).get('owner')
    if (magic) {
      let alive = true
      api.magic(magic)
        .then((data) => { if (alive) { setUser(data?.user || data); window.history.replaceState({}, '', window.location.pathname) } })
        .catch(() => {})
        .finally(() => { if (alive) setAuthChecked(true) })
      return () => { alive = false }
    }
    if (!getToken()) { setAuthChecked(true); return undefined }
    let alive = true
    api.me()
      .then((u) => { if (alive) setUser(u?.user || u) })
      .catch(() => { api.logout() })
      .finally(() => { if (alive) setAuthChecked(true) })
    return () => { alive = false }
  }, [])

  useEffect(() => {
    const onUnauthorized = () => { setUser(null); setAuthChecked(true) }
    window.addEventListener('vibecheck-unauthorized', onUnauthorized)
    return () => window.removeEventListener('vibecheck-unauthorized', onUnauthorized)
  }, [])

  const notify = useCallback((message) => {
    setToast(message)
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(''), 4200)
  }, [])

  const go = useCallback((next, opts = {}) => {
    if (opts.scanId !== undefined) setScanId(opts.scanId)
    if (opts.domainId !== undefined) setDomainId(opts.domainId)
    setPage(next)
    setMobileOpen(false)
    window.scrollTo({ top: 0 })
  }, [])

  const onNav = useCallback((key) => {
    if (key === 'new-scan') {
      go('dashboard')
      setFocusSignal((n) => n + 1)
    } else {
      go(key)
    }
  }, [go])

  const onAuth = useCallback((data) => {
    const u = data?.user || data
    if (u) setUser(u)
    setAuthChecked(true)
    go('dashboard')
    notify(`${t('welcome')}${u?.name ? `, ${u.name}` : ''}`)
  }, [go, notify, t])

  const logout = useCallback(() => {
    api.logout()
    setUser(null)
    setPage('dashboard')
    setMobileOpen(false)
  }, [])

  const onPlan = useCallback((plan) => {
    setUser((u) => (u && u.plan !== plan ? { ...u, plan } : u))
  }, [])

  const activeKey = page === 'scanner' ? 'new-scan' : page === 'report' ? 'dashboard' : page

  return (
    <LangContext.Provider value={{ lang, setLang, t }}>
    <div className="shell"><div className="ambient" aria-hidden="true"><span className="orb orb-a"/><span className="orb orb-b"/><span className="orb orb-c"/><span className="grid-overlay"/></div>
      {!authChecked ? (
        <div className="auth-loading"><Loader2 className="spin" size={26} /><span>{t('checking')}</span></div>
      ) : !user ? (
        <AuthScreen health={health} themeCtl={themeCtl} onAuth={onAuth} />
      ) : (<>
      {mobileOpen && (
        <button type="button" className="backdrop" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />
      )}

      <aside className={mobileOpen ? 'sidebar open' : 'sidebar'} aria-label="Primary">
        <div className="sidebar-top">
          <Logo />
          <button type="button" className="icon-btn sidebar-close" aria-label="Close navigation" onClick={() => setMobileOpen(false)}>
            <X size={18} />
          </button>
        </div>
        <p className="sidebar-tag">{t('tagline')}</p>
        <nav className="nav">
          {NAV.map(({ key, labelKey, icon: Icon }) => (
            <button
              key={key}
              type="button"
              className={activeKey === key ? 'nav-item active' : 'nav-item'}
              aria-current={activeKey === key ? 'page' : undefined}
              onClick={() => onNav(key)}
            >
              <Icon size={17} /> {t(labelKey)}
            </button>
          ))}
        </nav>
        <div className="sidebar-user">
          <span className="user-avatar">{(user.name || user.email || '?').trim().charAt(0).toUpperCase()}</span>
          <span className="user-meta">
            <span className="user-name">{user.name || user.email}</span>
            <span className="user-email">{user.email}</span>
          </span>
          <span className={isPaidPlan(user.plan) ? 'plan-badge paid' : 'plan-badge'}>{planLabel(user.plan_name || user.plan)}</span>
        </div>
        <div className="sidebar-actions">
          <LangToggle />
          <button type="button" className="btn btn-ghost btn-sm logout-btn" onClick={logout}><LogOut size={14} /> {t('logout')}</button>
        </div>
        <div className="sidebar-theme">
          <ThemeToggle {...themeCtl} compact />
          <ThemePill {...themeCtl} compact />
        </div>
        <div className="sidebar-foot">
          <span className={health?.ok ? 'dot dot-ok' : 'dot dot-bad'} aria-hidden="true" />
          <span>{health == null ? t('checking') : health.ok ? t('systemOnline') : t('apiOffline')}</span>
          <span className="muted">Phase 3</span>
        </div>
      </aside>

      <div className="main-col">
        <header className="topbar">
          <button
            type="button"
            className="icon-btn"
            aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((v) => !v)}
          >
            {mobileOpen ? <X size={19} /> : <Menu size={19} />}
          </button>
          <Logo />
          <ThemeToggle {...themeCtl} compact />
          <LangToggle compact />
          <span className="topbar-status">
            <span className={health?.ok ? 'dot dot-ok' : 'dot dot-bad'} aria-hidden="true" />
            {health == null ? '…' : health.ok ? 'Online' : 'Offline'}
          </span>
        </header>

        <main className="main">
          {health?.test_mode && (
            <div className="alert alert-warn test-banner" role="status">
              <AlertTriangle size={15} /> {t('testMode')}
            </div>
          )}
          <div key={page + (scanId || '')} className="page-enter">
            {page === 'dashboard' && <Dashboard go={go} focusSignal={focusSignal} notify={notify} themeCtl={themeCtl} user={user} onPlan={onPlan} />}
            {page === 'scanner' && <Scanner scanId={scanId} go={go} />}
            {page === 'report' && <Report scanId={scanId} go={go} user={user} notify={notify} />}
            {page === 'domains' && <Domains highlightId={domainId} go={go} notify={notify} />}
            {page === 'schedules' && <SchedulesAlerts user={user} go={go} notify={notify} />}
            {page === 'pricing' && <Pricing user={user} notify={notify} go={go} />}
            {page === 'settings' && <SettingsPage user={user} go={go} themeCtl={themeCtl} onLogout={logout} />}
            {page === 'audit' && <AuditLog />}
            {page === 'about' && <About go={go} />}
          </div>
          <footer className="footer ops-statusbar">
            <span><span className={health?.ok ? 'dot dot-ok' : 'dot dot-bad'} /> {health?.ok ? 'All systems operational' : 'API offline'}</span>
            <span>engine: read-only</span>
            <span>verification: DNS TXT / well-known</span>
            <span>VibeCheck — Scan. Secure. Grow.</span>
            <span className="muted">A clean result does not prove your app is secure.</span>
          </footer>
        </main>
      </div>

      </>)}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
    </LangContext.Provider>
  )
}
