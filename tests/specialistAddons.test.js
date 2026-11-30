// Specialist (and above) may add a custom meal and/or extras onto an existing
// distributor order without cancelling the original choice. Ordinary duplicates stay blocked.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { mockReq, mockRes, sqlRouter } from './helpers'

vi.mock('@/lib/db', () => ({ query: vi.fn() }))
vi.mock('@/lib/push', () => ({ sendToAll: vi.fn(async () => ({ sent: 1 })) }))
const { query } = await import('@/lib/db')
const { sendToAll } = await import('@/lib/push')
const orders = (await import('@/pages/api/orders')).default
const bulk = (await import('@/pages/api/bulk-orders')).default
const { mealDateFor, riyadhDate } = await import('@/lib/time')
const roles = await import('@/lib/roles')
const { mergeOptionList: mergeOpts } = await import('@/lib/repo')
const { cardHtml } = await import('@/lib/report/cards')
const { rankMeals } = await import('@/lib/stats')

const DEPT = { id: 'ob1', name: 'قسم الولادة ١', color: 'violet', room_from: 126, room_to: 148, extra_rooms: [], sort_order: 1, active: true }
const BODY = { department: 'ob1', room: '130', bed: 2, patientName: 'نورة', personType: 'patient', day: 'wed', mealTime: 'lunch', mainMeal: 'كبسة', mealType: 'main' }
const CUSTOM = { ...BODY, mealType: 'custom', mainMeal: 'WHITE RICE // LF' }

const TUE = new Date('2026-11-17T06:00:00Z')
const NEXT_TUE = new Date('2026-11-24T06:00:00Z')

const BED_SLOT = ['department', 'room', 'bed', 'meal_date', 'meal_time', 'person_type']
const classOf = (row) => (row.meal_type === 'custom' ? 'custom' : 'regular')

function indexes009() {
  return [
    { name: 'orders_unique_slot', cols: [...BED_SLOT, 'patient_name'], cls: 'regular' },
    { name: 'orders_unique_slot_custom', cols: [...BED_SLOT, 'patient_name'], cls: 'custom' },
    { name: 'orders_unique_bed_slot', cols: BED_SLOT, from: '2026-11-19', cls: 'regular' },
    { name: 'orders_unique_bed_slot_custom', cols: BED_SLOT, from: '2026-11-19', cls: 'custom' },
  ]
}

// Pre-009 (current live): one row per slot, so a sibling custom is rejected at the database.
function indexes008() {
  return [
    { name: 'orders_unique_slot', cols: [...BED_SLOT, 'patient_name'] },
    { name: 'orders_unique_bed_slot', cols: BED_SLOT, from: '2026-11-19' },
  ]
}

function fakeDb(indexes = indexes009()) {
  const rows = []
  const handler = sqlRouter((sql, p) => {
    if (/from departments/.test(sql)) return [DEPT]
    if (/from menu/.test(sql))
      return ['sun', 'mon', 'tue', 'wed', 'thu', 'sat'].map((day) => ({
        day, main_meal: 'كبسة', optional_item: 'زبادي', optional_item_2: '', optional_item_3: '',
      }))
    if (/update orders set options = \$1::jsonb/.test(sql) && /where id = \$2/.test(sql)) {
      const row = rows.find((r) => r.id === p[1])
      if (!row) return []
      row.options = typeof p[0] === 'string' ? JSON.parse(p[0]) : p[0]
      row.updated_at = new Date().toISOString()
      return [row]
    }
    if (/insert into orders/.test(sql)) {
      const created = new Date()
      const row = {
        id: p[0], department: p[1], room: p[2], bed: p[3], patient_name: p[4], person_type: p[5], day: p[6], meal_time: p[7],
        main_meal: p[8], meal_type: p[9], options: JSON.parse(p[10]), notes: p[11], created_by: p[12], created_by_name: p[13],
        created_at: created.toISOString(), meal_date: mealDateFor(riyadhDate(created), p[6]),
      }
      if (rows.some((r) => r.id === row.id)) throw Object.assign(new Error('dup key'), { code: '23505', constraint: 'orders_pkey' })
      for (const ix of indexes) {
        if (ix.from && !(row.meal_date >= ix.from)) continue
        if (ix.cls && classOf(row) !== ix.cls) continue
        if (rows.some((r) =>
          (!ix.from || r.meal_date >= ix.from) &&
          (!ix.cls || classOf(r) === ix.cls) &&
          ix.cols.every((k) => String(r[k]) === String(row[k])),
        )) {
          throw Object.assign(new Error('dup slot'), { code: '23505', constraint: ix.name })
        }
      }
      rows.push(row)
      return [row]
    }
    if (/select \* from orders where id = \$1/.test(sql)) return rows.filter((r) => r.id === p[0])
    if (/select \* from orders\s+where department = \$1/.test(sql)) {
      const [department, room, bed, mealTime, personType, mealDate] = p
      return rows.filter((r) => r.department === department && r.room === room && Number(r.bed) === Number(bed) &&
        r.meal_time === mealTime && r.person_type === personType && r.meal_date === mealDate)
    }
    if (/count\(\*\)::int as n from orders/.test(sql)) return [{ n: rows.length }]
    return []
  })
  return { rows, handler }
}

let db
beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(NEXT_TUE) // Wednesday lunch -> 2026-11-25, after the 008 date cut
  query.mockReset()
  sendToAll.mockClear()
  db = fakeDb()
  query.mockImplementation(db.handler)
})
afterEach(() => vi.useRealTimers())

async function post(body, user = 'u_spec') {
  const res = mockRes()
  await orders(mockReq({ method: 'POST', user, body }), res)
  return res
}

describe('canAddOnExistingOrder', () => {
  it('is the specialist and everyone above, never the distributor', () => {
    expect(roles.canAddOnExistingOrder('specialist')).toBe(true)
    expect(roles.canAddOnExistingOrder('supervisor')).toBe(true)
    expect(roles.canAddOnExistingOrder('manager')).toBe(true)
    expect(roles.canAddOnExistingOrder('sysadmin')).toBe(true)
    expect(roles.canAddOnExistingOrder('distributor')).toBe(false)
  })
})

describe('mergeOptionList', () => {
  it('de-duplicates, skips the original meal, and caps at 10', () => {
    expect(mergeOpts(['زبادي'], ['زبادي', 'عصير طازج', 'كبسة'], ['كبسة'])).toEqual(['زبادي', 'عصير طازج'])
    const many = Array.from({ length: 12 }, (_, i) => `صنف ${i}`)
    expect(mergeOpts([], many)).toHaveLength(10)
  })
})

describe('specialist add-on after a distributor choice', () => {
  it('lets the specialist add a custom meal beside the existing choice and keeps the original row', async () => {
    expect((await post(BODY, 'u_dist')).statusCode).toBe(201)
    const res = await post(CUSTOM, 'u_spec')
    expect(res.statusCode).toBe(201)
    expect(res.body.order).toMatchObject({ mealType: 'custom', mainMeal: 'WHITE RICE // LF', patientName: 'نورة' })
    expect(res.body.attachedTo).toMatchObject({ mealType: 'main', mainMeal: 'كبسة', createdByName: 'موزعة' })
    expect(db.rows).toHaveLength(2)
    expect(db.rows.map((r) => r.meal_type).sort()).toEqual(['custom', 'main'])
    expect(db.rows.find((r) => r.meal_type === 'main')).toMatchObject({ main_meal: 'كبسة', created_by: 'dist' })
  })

  it('lets a supervisor do the same for a companion', async () => {
    const companion = { ...BODY, personType: 'companion', patientName: 'أحمد' }
    expect((await post(companion, 'u_dist')).statusCode).toBe(201)
    const res = await post({ ...companion, mealType: 'custom', mainMeal: 'شوربة' }, 'u_sup')
    expect(res.statusCode).toBe(201)
    expect(db.rows).toHaveLength(2)
  })

  it('refuses when the distributor tries to add a custom beside an existing choice', async () => {
    expect((await post(BODY, 'u_dist')).statusCode).toBe(201)
    const res = await post(CUSTOM, 'u_dist')
    expect(res.statusCode).toBe(409)
    expect(res.body.duplicate.mealType).toBe('main')
    expect(db.rows).toHaveLength(1)
  })

  it('still blocks a second ordinary choice even from a specialist', async () => {
    expect((await post(BODY, 'u_dist')).statusCode).toBe(201)
    const res = await post({ ...BODY, mealType: 'optional', mainMeal: 'زبادي' }, 'u_spec')
    expect(res.statusCode).toBe(409)
    expect(db.rows).toHaveLength(1)
  })

  it('still blocks a second custom in the same slot', async () => {
    expect((await post(BODY, 'u_dist')).statusCode).toBe(201)
    expect((await post(CUSTOM, 'u_spec')).statusCode).toBe(201)
    const res = await post({ ...CUSTOM, mainMeal: 'حمية أخرى' }, 'u_spec')
    expect(res.statusCode).toBe(409)
    expect(db.rows).toHaveLength(2)
  })

  it('lets the specialist attach extras onto the existing order without a new row', async () => {
    expect((await post(BODY, 'u_dist')).statusCode).toBe(201)
    const res = await post({ ...BODY, attachOnly: true, options: ['زبادي', 'عصير طازج'] }, 'u_spec')
    expect(res.statusCode).toBe(200)
    expect(res.body.attached).toBe(true)
    expect(res.body.order).toMatchObject({ mealType: 'main', mainMeal: 'كبسة', options: ['زبادي', 'عصير طازج'] })
    expect(db.rows).toHaveLength(1)
    expect(db.rows[0].options).toEqual(['زبادي', 'عصير طازج'])
    expect(db.rows[0].created_by).toBe('dist')
  })

  it('merges extras without duplicating, and skips the original meal name', async () => {
    expect((await post({ ...BODY, options: ['زبادي'] }, 'u_dist')).statusCode).toBe(201)
    const res = await post({ ...BODY, attachOnly: true, options: ['زبادي', 'كبسة', 'عصير طازج'] }, 'u_spec')
    expect(res.statusCode).toBe(200)
    expect(res.body.order.options).toEqual(['زبادي', 'عصير طازج'])
  })

  it('puts extras on the original choice when a custom is added beside it', async () => {
    expect((await post(BODY, 'u_dist')).statusCode).toBe(201)
    const res = await post({ ...CUSTOM, options: ['زبادي'] }, 'u_spec')
    expect(res.statusCode).toBe(201)
    expect(res.body.order.options).toEqual([])
    expect(res.body.attachedTo.options).toEqual(['زبادي'])
    expect(db.rows.find((r) => r.meal_type === 'main').options).toEqual(['زبادي'])
    expect(db.rows.find((r) => r.meal_type === 'custom').options).toEqual([])
  })

  it('refuses extras-only from a distributor when the slot is already taken', async () => {
    expect((await post(BODY, 'u_dist')).statusCode).toBe(201)
    const res = await post({ ...BODY, attachOnly: true, options: ['زبادي'] }, 'u_dist')
    expect(res.statusCode).toBe(409)
    expect(db.rows[0].options).toEqual([])
  })

  it('returns 400 when extras-only has no existing order', async () => {
    const res = await post({ ...BODY, attachOnly: true, options: ['زبادي'] }, 'u_spec')
    expect(res.statusCode).toBe(400)
    expect(res.body.error).toContain('لا يوجد طلب قائم')
    expect(db.rows).toHaveLength(0)
  })

  it('stores extras on a brand-new order for any role', async () => {
    const res = await post({ ...BODY, options: ['زبادي'] }, 'u_dist')
    expect(res.statusCode).toBe(201)
    expect(res.body.order.options).toEqual(['زبادي'])
  })

  it('does not let a bulk import add a custom beside an existing choice', async () => {
    expect((await post(BODY, 'u_dist')).statusCode).toBe(201)
    const res = mockRes()
    await bulk(mockReq({ method: 'POST', user: 'u_mgr', body: { orders: [{ ...CUSTOM, row: 4 }] } }), res)
    expect(res.body.imported).toBe(0)
    expect(res.body.duplicates).toBe(1)
    expect(db.rows).toHaveLength(1)
  })

  it('leaves custom meals out of per-meal rankings and keeps them in the row set', async () => {
    expect((await post(BODY, 'u_dist')).statusCode).toBe(201)
    expect((await post(CUSTOM, 'u_spec')).statusCode).toBe(201)
    const ranked = rankMeals([
      { name: 'كبسة', person_type: 'patient', meal_type: 'main', n: 1 },
      { name: 'WHITE RICE // LF', person_type: 'patient', meal_type: 'custom', n: 1 },
    ])
    expect(ranked.map((r) => r.name)).toEqual(['كبسة'])
  })
})

describe('before migration 009', () => {
  it('maps a sibling custom insert to 409 when the live unique index still forbids it', async () => {
    db = fakeDb(indexes008())
    query.mockImplementation(db.handler)
    expect((await post(BODY, 'u_dist')).statusCode).toBe(201)
    const res = await post(CUSTOM, 'u_spec')
    expect(res.statusCode).toBe(409)
    expect(db.rows).toHaveLength(1)
  })

  it('still attaches extras, which need no schema change', async () => {
    db = fakeDb(indexes008())
    query.mockImplementation(db.handler)
    expect((await post(BODY, 'u_dist')).statusCode).toBe(201)
    const res = await post({ ...BODY, attachOnly: true, options: ['زبادي'] }, 'u_spec')
    expect(res.statusCode).toBe(200)
    expect(db.rows[0].options).toEqual(['زبادي'])
  })
})

describe('migration 009 file', () => {
  it('is idempotent and splits both unique indexes without turning RLS off', () => {
    const sql = readFileSync(new URL('../db/migrations/009_orders_custom_alongside.sql', import.meta.url), 'utf8')
    expect(sql).toContain('orders_unique_slot_custom')
    expect(sql).toContain('orders_unique_bed_slot_custom')
    expect(sql).toMatch(/meal_type is distinct from 'custom'/)
    expect(sql).toMatch(/already exist/)
    expect(sql).not.toMatch(/disable row level security/i)
  })
})

describe('printed cards show extras', () => {
  it('prints the extras line and keeps the original meal', () => {
    const html = cardHtml({
      department: 'ob1', room: '130', bed: 2, patientName: 'نورة', personType: 'patient',
      day: 'wed', mealTime: 'lunch', mainMeal: 'كبسة', mealType: 'main',
      options: ['زبادي', 'عصير طازج'], notes: '',
    }, 'قسم الولادة ١')
    expect(html).toContain('كبسة')
    expect(html).toContain('إضافات')
    expect(html).toContain('زبادي')
    expect(html).toContain('عصير طازج')
    expect(html).toContain('background:#15803d')
  })
})
