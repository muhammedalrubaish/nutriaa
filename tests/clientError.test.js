import { describe, it, expect, vi, beforeEach } from 'vitest'
import { sanitizeClientError } from '@/lib/clientError'
import { mockReq, mockRes } from './helpers'

const handler = (await import('@/pages/api/client-error')).default

describe('sanitizeClientError', () => {
  it('keeps a short message and path, and drops query strings', () => {
    const out = sanitizeClientError({
      type: 'onerror',
      message: 'Boom',
      stack: 'Error: Boom\n  at foo',
      path: '/list?token=secret&x=1',
      source: 'https://example.com/app.js?v=1',
      ua: 'iPhone',
    })
    expect(out.type).toBe('onerror')
    expect(out.message).toBe('Boom')
    expect(out.path).toBe('/list')
    expect(out.source).not.toMatch(/v=1/)
    expect(out.ua).toBe('iPhone')
  })

  it('redacts tokens, emails, and unknown types, and truncates long text', () => {
    const out = sanitizeClientError({
      type: 'hack',
      message: 'Bearer abc.def user@example.com password=hunter2 ' + 'x'.repeat(5000),
      path: 'https://nutriaa.vercel.app/orders?id=1',
    })
    expect(out.type).toBe('unknown')
    expect(out.message).toContain('Bearer [redacted]')
    expect(out.message).toContain('[email]')
    expect(out.message).toContain('password=[redacted]')
    expect(out.message).not.toContain('hunter2')
    expect(out.message.length).toBeLessThanOrEqual(4000)
    expect(out.path).toBe('/orders')
  })
})

describe('POST /api/client-error', () => {
  it('accepts a sanitized report and does not echo it', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = mockRes()
    res.end = () => res
    const req = mockReq({
      method: 'POST',
      body: { type: 'boundary', message: 'Hydration failed', stack: 'at App', path: '/login', cookie: 'session=abc' },
    })
    req.headers['user-agent'] = 'Mozilla/5.0 (iPhone)'
    req.headers.cookie = 'session=abc'
    await handler(req, res)
    expect(res.statusCode).toBe(204)
    const line = log.mock.calls.map((c) => c.join(' ')).join('\n')
    expect(line).toMatch(/\[client-error\]/)
    expect(line).toMatch(/Hydration failed/)
    expect(line).not.toMatch(/session=abc/)
    log.mockRestore()
  })

  it('rejects non-POST methods', async () => {
    const res = mockRes()
    res.end = () => res
    await handler(mockReq({ method: 'GET' }), res)
    expect(res.statusCode).toBe(405)
  })
})
