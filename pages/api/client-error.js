// Public, unauthenticated sink for sanitized client exceptions (iPhone Safari diagnosis).
// Logs a short JSON line to the Vercel function log. No cookies, tokens, or request bodies beyond
// the whitelisted fields in lib/clientError.js.
import { sanitizeClientError } from '@/lib/clientError'

const WINDOW_MS = 60_000
const MAX_PER_WINDOW = 20
const hits = new Map()

function limited(key) {
  const now = Date.now()
  const rec = hits.get(key) || { n: 0, t: now }
  if (now - rec.t > WINDOW_MS) {
    rec.n = 0
    rec.t = now
  }
  rec.n += 1
  hits.set(key, rec)
  return rec.n > MAX_PER_WINDOW
}

export default function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown')
    .split(',')[0]
    .trim()
    .slice(0, 64)
  if (limited(ip || 'unknown')) return res.status(429).json({ error: 'too many' })

  const raw = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {}
  const safe = sanitizeClientError({
    type: raw.type,
    message: raw.message,
    stack: raw.stack,
    source: raw.source,
    path: raw.path,
    line: raw.line,
    col: raw.col,
    ua: raw.ua || req.headers['user-agent'] || '',
  })
  // Intentionally do not log IP, cookies, or authorization headers.
  console.error('[client-error]', JSON.stringify(safe))
  res.status(204).end()
}
