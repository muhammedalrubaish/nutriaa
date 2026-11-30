import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mockReq, mockRes, sqlRouter, USERS } from './helpers'
import { can, effectivePerms, homeFor, normalizePermissions, PERMS } from '@/lib/roles'

vi.mock('@/lib/db', () => ({ query: vi.fn() }))
const { query } = await import('@/lib/db')
const usersApi = (await import('@/pages/api/users')).default

describe('per-user permission overrides', () => {
  it('normalizePermissions keeps only known true/false flags', () => {
    expect(normalizePermissions({ create_orders: true, delete_orders: false, nope: true, edit_menu: 'yes' }))
      .toEqual({ create_orders: true, delete_orders: false })
  })

  it('normalizePermissions never throws on bad input', () => {
    expect(normalizePermissions(null)).toEqual({})
    expect(normalizePermissions('not-json')).toEqual({})
    expect(normalizePermissions('{"create_orders":true}')).toEqual({ create_orders: true })
    expect(normalizePermissions([true])).toEqual({})
    expect(normalizePermissions(1)).toEqual({})
  })

  it('can() still works with a role string, and honors overrides on a user object', () => {
    expect(can('distributor', PERMS.VIEW_REPORTS)).toBe(false)
    const dist = { role: 'distributor', permissions: { view_reports: true, create_orders: false } }
    expect(can(dist, PERMS.VIEW_REPORTS)).toBe(true)
    expect(can(dist, PERMS.CREATE_ORDERS)).toBe(false)
    expect(homeFor(dist)).toBe('/list')
    expect(effectivePerms('specialist')).toContain(PERMS.EDIT_ORDERS)
    expect(effectivePerms('distributor')).not.toContain(PERMS.EDIT_ORDERS)
  })
})

describe('PUT /api/users permissions', () => {
  let store
  beforeEach(() => {
    store = Object.values(USERS).map((u) => ({ ...u, permissions: {} }))
    query.mockImplementation(sqlRouter((sql, p) => {
      if (/from users where id = \$1/.test(sql) && /created_at/.test(sql)) {
        const u = store.find((x) => x.id === p[0])
        return u ? [u] : []
      }
      if (/select id, role from users where id = \$1/.test(sql) || /select id, role, permissions/.test(sql)) {
        const u = store.find((x) => x.id === p[0])
        return u ? [{ id: u.id, role: u.role, permissions: u.permissions }] : []
      }
      if (/update users set name = \$2, role = \$3, permissions = \$4::jsonb/.test(sql)) {
        const u = store.find((x) => x.id === p[0])
        if (u) Object.assign(u, { name: p[1], role: p[2], permissions: typeof p[3] === 'string' ? JSON.parse(p[3]) : p[3] })
        return []
      }
      if (/from users/.test(sql)) return store.map((u) => ({ id: u.id, username: u.username, name: u.name, role: u.role, permissions: u.permissions }))
      return []
    }))
  })

  it('lets an admin grant and deny individual permissions on an account below them', async () => {
    const res = mockRes()
    await usersApi(mockReq({
      method: 'PUT', user: 'u_sys',
      body: { id: 'u_dist', name: 'موزعة', role: 'distributor', permissions: { view_reports: true, create_orders: false } },
    }), res)
    expect(res.statusCode).toBe(200)
    const dist = store.find((u) => u.id === 'u_dist')
    expect(dist.permissions).toEqual({ view_reports: true, create_orders: false })
  })

  it('refuses changing permissions on your own account', async () => {
    const res = mockRes()
    await usersApi(mockReq({
      method: 'PUT', user: 'u_sys',
      body: { id: 'u_sys', name: 'عبدالله', role: 'sysadmin', permissions: { manage_users: false } },
    }), res)
    expect(res.statusCode).toBe(400)
    expect(store.find((u) => u.id === 'u_sys').permissions).toEqual({})
  })
})
