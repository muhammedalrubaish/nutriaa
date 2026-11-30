import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mockReq, mockRes, USERS } from './helpers'

vi.mock('@/lib/db', () => ({ query: vi.fn() }))
const { query } = await import('@/lib/db')
const handler = (await import('@/pages/api/version')).default

const sessionUser = { ...USERS.u_spec, permissions: {} }

describe('/api/version live fingerprint', () => {
  beforeEach(() => query.mockReset())

  it('includes the latest order edit (max updated_at and order_edits.edited_at)', async () => {
    let sqlSeen = ''
    query.mockImplementation(async (sql) => {
      if (/from users where id/.test(sql)) return [sessionUser]
      sqlSeen = sql
      return [{ v: 'fingerprint' }]
    })
    const res = mockRes()
    await handler(mockReq({ method: 'GET', user: 'u_spec' }), res)
    expect(res.statusCode).toBe(200)
    expect(res.body).toEqual({ v: 'fingerprint' })
    expect(sqlSeen).toMatch(/max\(updated_at\) from orders/)
    expect(sqlSeen).toMatch(/max\(edited_at\) from order_edits/)
    expect(sqlSeen).toMatch(/max\(created_at\) from orders/)
  })

  it('falls back when the edit columns are missing', async () => {
    const calls = []
    query.mockImplementation(async (sql) => {
      if (/from users where id/.test(sql)) return [sessionUser]
      calls.push(sql)
      if (/order_edits/.test(sql) || /max\(updated_at\) from orders/.test(sql)) {
        const err = new Error('column does not exist')
        err.code = '42703'
        throw err
      }
      return [{ v: 'legacy' }]
    })
    const res = mockRes()
    await handler(mockReq({ method: 'GET', user: 'u_spec' }), res)
    expect(res.statusCode).toBe(200)
    expect(res.body).toEqual({ v: 'legacy' })
    expect(calls[0]).toMatch(/order_edits/)
    expect(calls[1]).not.toMatch(/order_edits/)
  })
})
