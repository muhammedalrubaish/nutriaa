import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mockReq, mockRes, sqlRouter } from './helpers'
import { PERMS } from '@/lib/roles'
import { OPTIONAL_ITEMS } from '@/lib/constants'

vi.mock('@/lib/db', () => ({ query: vi.fn() }))
const { query } = await import('@/lib/db')
const extrasApi = (await import('@/pages/api/extras')).default
const { rememberExtras, upsertExtrasFromNames } = await import('@/lib/repo')

function catalogMissing() {
  const e = new Error('relation "extras_catalog" does not exist')
  e.code = '42P01'
  return e
}

beforeEach(() => query.mockReset())

describe('GET /api/extras', () => {
  it('returns active catalog rows when the table exists', async () => {
    const rows = [
      { id: 'ex_1', name_ar: 'زبادي', name_en: 'Yogurt', active: true },
      { id: 'ex_2', name_ar: 'برتقال', name_en: 'Orange', active: true },
    ]
    query.mockImplementation(sqlRouter((sql) => (/from extras_catalog/.test(sql) ? rows : [])))
    const res = mockRes()
    await extrasApi(mockReq({ user: 'u_dist' }), res)
    expect(res.statusCode).toBe(200)
    expect(res.body.extras.map((x) => x.name_ar)).toEqual(['برتقال', 'زبادي'])
  })

  it('falls back to a de-duplicated merged list if the table is missing', async () => {
    query.mockImplementation(sqlRouter((sql) => {
      if (/from extras_catalog/.test(sql)) throw catalogMissing()
      if (/from meal_library/.test(sql)) {
        return [
          { name: 'دجاج كاري مع الأرز + Orange' },
          { name: 'دجاج كاري مع الأرز + برتقال -Chicken curry with rice + Orange' },
          { name: 'دجاج كاري مع الأرز + برتقال' },
        ]
      }
      return []
    }))
    const res = mockRes()
    await extrasApi(mockReq({ user: 'u_spec' }), res)
    expect(res.statusCode).toBe(200)
    const curry = res.body.extras.filter((x) => x.name_ar.startsWith('دجاج كاري'))
    expect(curry).toHaveLength(1)
    expect(curry[0].name_ar).toBe('دجاج كاري مع الأرز + برتقال')
    expect(curry[0].name_en).toBe('Chicken curry with rice + Orange')
    expect(curry[0].id).toMatch(/^fallback_/)
    for (const n of OPTIONAL_ITEMS) {
      expect(res.body.extras.some((x) => x.name_ar === n)).toBe(true)
    }
  })

  it('requires a session', async () => {
    query.mockImplementation(sqlRouter(() => []))
    const res = mockRes()
    await extrasApi(mockReq(), res)
    expect(res.statusCode).toBe(401)
  })
})

describe('POST /api/extras', () => {
  it('lets a specialist add an extra, and rejects a distributor', async () => {
    query.mockImplementation(sqlRouter((sql, p) => {
      if (/insert into extras_catalog/.test(sql)) {
        return [{ id: p[0], name_ar: p[1], name_en: p[2] || null, active: true, created_by: p[3] }]
      }
      return []
    }))
    const denied = mockRes()
    await extrasApi(mockReq({ method: 'POST', user: 'u_dist', body: { nameAr: 'حليب' } }), denied)
    expect(denied.statusCode).toBe(403)

    const res = mockRes()
    await extrasApi(mockReq({ method: 'POST', user: 'u_spec', body: { nameAr: 'حليب', nameEn: 'Milk' } }), res)
    expect(res.statusCode).toBe(201)
    expect(res.body.extra.name_ar).toBe('حليب')
    expect(res.body.extra.name_en).toBe('Milk')
  })

  it('returns 503 when the migration has not been applied', async () => {
    query.mockImplementation(sqlRouter((sql) => {
      if (/insert into extras_catalog/.test(sql)) throw catalogMissing()
      return []
    }))
    const res = mockRes()
    await extrasApi(mockReq({ method: 'POST', user: 'u_spec', body: { nameAr: 'حليب' } }), res)
    expect(res.statusCode).toBe(503)
  })

  it('is idempotent on a normalized Arabic name', async () => {
    const store = [{ id: 'ex_old', name_ar: 'شاي / قهوة', name_en: 'Tea / coffee', active: true, name_ar_norm: 'شاي / قهوة' }]
    query.mockImplementation(sqlRouter((sql, p) => {
      if (/insert into extras_catalog/.test(sql)) {
        const existing = store[0]
        existing.name_en = existing.name_en || p[2]
        return [existing]
      }
      return []
    }))
    const a = mockRes()
    await extrasApi(mockReq({ method: 'POST', user: 'u_spec', body: { nameAr: 'شاي/قهوة' } }), a)
    const b = mockRes()
    await extrasApi(mockReq({ method: 'POST', user: 'u_spec', body: { nameAr: 'شاي / قهوة' } }), b)
    expect(a.statusCode).toBe(201)
    expect(b.statusCode).toBe(201)
    expect(b.body.extra.id).toBe('ex_old')
  })
})

describe('DELETE /api/extras', () => {
  it('soft-deletes an item for a specialist', async () => {
    query.mockImplementation(sqlRouter((sql) => {
      if (/update extras_catalog set active = false/.test(sql)) return [{ id: 'ex_1' }]
      return []
    }))
    const res = mockRes()
    await extrasApi(mockReq({ method: 'DELETE', user: 'u_spec', query: { id: 'ex_1' } }), res)
    expect(res.statusCode).toBe(200)
    expect(query.mock.calls.some(([sql]) => /set active = false/.test(sql))).toBe(true)
  })
})

describe('rememberExtras (order-entry auto-save)', () => {
  it('upserts a newly typed name and ignores a second identical insert', async () => {
    const store = new Map()
    query.mockImplementation(async (sql, p = []) => {
      if (/insert into extras_catalog/.test(sql)) {
        const name = p[1]
        const key = String(name).toLowerCase()
        if (store.has(key)) {
          const row = store.get(key)
          if (!row.name_en && p[2]) row.name_en = p[2]
          return [row]
        }
        const row = { id: p[0], name_ar: p[1], name_en: p[2], active: true, created_by: p[3] }
        store.set(key, row)
        return [row]
      }
      return []
    })
    await rememberExtras(['Orange', 'برتقال'], { username: 'spec' })
    expect(store.size).toBe(1)
    const row = [...store.values()][0]
    expect(row.name_ar).toBe('برتقال')
    expect(row.name_en).toBe('Orange')
    await rememberExtras(['برتقال'], { username: 'spec' })
    expect(store.size).toBe(1)
  })

  it('does not reactivate a soft-deleted extra on auto-save', async () => {
    let sqlSeen = ''
    query.mockImplementation(async (sql, p = []) => {
      sqlSeen = sql
      return [{ id: 'ex_old', name_ar: p[1], name_en: p[2], active: false }]
    })
    await upsertExtrasFromNames(['زبادي'], { username: 'spec' }, { reactivate: false })
    expect(sqlSeen).not.toMatch(/set active = true/)
  })
})

describe('Nav extras link', () => {
  it('places the extras admin page with the other admin links and gates it on manage_extras', async () => {
    const nav = (await import('node:fs')).readFileSync(new URL('../components/Nav.js', import.meta.url), 'utf8')
    expect(nav).toMatch(/href: '\/extras'/)
    expect(nav).toMatch(/perm: PERMS\.MANAGE_EXTRAS/)
    expect(nav.indexOf("href: '/departments'")).toBeLessThan(nav.indexOf("href: '/extras'"))
    expect(nav.indexOf("href: '/extras'")).toBeLessThan(nav.indexOf("href: '/about'"))
    expect(PERMS.MANAGE_EXTRAS).toBe('manage_extras')
  })
})
