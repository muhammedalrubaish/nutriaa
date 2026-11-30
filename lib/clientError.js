// Sanitize and report a client exception. Never send cookies, tokens, or form fields.
const MAX = 4000
const TYPES = new Set(['onerror', 'unhandledrejection', 'boundary'])

function redact(s) {
  return String(s || '')
    .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]')
    .replace(/\b(session|token|password|secret|authorization|cookie)=[^\s&]+/gi, '$1=[redacted]')
}

function pathOnly(raw) {
  const p = String(raw || '')
  try {
    if (p.startsWith('/')) return p.split('?')[0].split('#')[0].slice(0, 200) || '/'
    if (/^https?:/i.test(p)) {
      const u = new URL(p)
      return (u.pathname || '/').slice(0, 200)
    }
  } catch { /* ignore */ }
  return '/'
}

export function sanitizeClientError(input = {}) {
  const type = TYPES.has(input.type) ? input.type : 'unknown'
  const line = Number(input.line)
  const col = Number(input.col)
  return {
    type,
    message: redact(input.message || 'unknown').slice(0, MAX),
    stack: redact(input.stack || '').slice(0, MAX),
    source: redact(String(input.source || '').replace(/[?#].*$/, '')).slice(0, 300),
    path: pathOnly(input.path),
    line: Number.isFinite(line) ? line : undefined,
    col: Number.isFinite(col) ? col : undefined,
    ua: String(input.ua || '').slice(0, 300),
  }
}

export function reportClientError(payload = {}) {
  try {
    if (typeof fetch === 'undefined') return
    const path = payload.path || (typeof location !== 'undefined' ? location.pathname : '/')
    const ua = payload.ua || (typeof navigator !== 'undefined' ? navigator.userAgent : '')
    const body = JSON.stringify(sanitizeClientError({ ...payload, path, ua }))
    const url = '/api/client-error'
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      try {
        const blob = new Blob([body], { type: 'application/json' })
        if (navigator.sendBeacon(url, blob)) return
      } catch { /* fall through to fetch */ }
    }
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => {})
  } catch { /* reporting must never crash the app */ }
}

export function installClientErrorHooks() {
  try {
    if (typeof window === 'undefined' || window.__clientErrorHooks) return
    window.__clientErrorHooks = true
    window.addEventListener('error', (e) => {
      try {
        reportClientError({
          type: 'onerror',
          message: e?.message || String(e),
          stack: e?.error && e.error.stack ? String(e.error.stack) : '',
          source: e?.filename || '',
          line: e?.lineno,
          col: e?.colno,
        })
      } catch { /* ignore */ }
    })
    window.addEventListener('unhandledrejection', (e) => {
      try {
        const r = e?.reason
        reportClientError({
          type: 'unhandledrejection',
          message: (r && r.message) || String(r || 'unhandledrejection'),
          stack: (r && r.stack) ? String(r.stack) : '',
        })
      } catch { /* ignore */ }
    })
  } catch { /* ignore */ }
}
