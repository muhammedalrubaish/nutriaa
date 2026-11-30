import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mockReq, mockRes, sqlRouter } from './helpers'
import { orderEditStamp } from '@/lib/editStamp'

vi.mock('@/lib/db', () => ({ query: vi.fn() }))
vi.mock('@/lib/push', () => ({ sendToAll: vi.fn(async () => ({ sent: 1 })) }))
const { query } = await import('@/lib/db')
const orders = (await import('@/pages/api/orders')).default
const { mealDateFor, riyadhDate } = await import('@/lib/time')

const DEPT = { id: 'ob1', name: 'قسم الولادة ١', color: 'violet', room_from: 126, room_to: 148, extra_rooms: [], sort_order: 1, active: true, rooms: [126,127,128,129,130] }
const BODY = { department: 'ob1', room: '130', bed: 2, patientName: 'نورة', personType: 'patient', day: 'wed', mealTime: 'lunch', mainMeal: 'كبسة', mealType: 'main' }
const NEXT_TUE = new Date('2026-11-24T06:00:00Z')

function fakeDb() {
  const rows = []
  const edits = []
  const handler = sqlRouter((sql, p) => {
    if (/from departments/.test(sql)) return [DEPT]
    if (/from menu/.test(sql))
      return ['sun', 'mon', 'tue', 'wed', 'thu', 'sat'].map((day) => ({ day, main_meal: 'كبسة', optional_item: '', optional_item_2: '', optional_item_3: '' }))
    if (/insert into orders/.test(sql) && !/order_edits/.test(sql)) {
      const created = new Date()
      const row = {
        id: p[0], department: p[1], room: p[2], bed: p[3], patient_name: p[4], person_type: p[5], day: p[6], meal_time: p[7],
        main_meal: p[8], meal_type: p[9], options: JSON.parse(p[10]), notes: p[11], created_by: p[12], created_by_name: p[13],
        created_at: created.toISOString(), meal_date: mealDateFor(riyadhDate(created), p[6]),
        updated_at: null, updated_by: null, updated_by_name: null, updated_by_role: null,
      }
      rows.push(row)
      return [row]
    }
    if (/update orders set/.test(sql) && /updated_at = now\(\)/.test(sql)) {
      const row = rows.find((r) => r.id === p[0])
      if (!row) return []
      Object.assign(row, {
        department: p[1], room: p[2], bed: p[3], patient_name: p[4], person_type: p[5],
        day: p[6], meal_time: p[7], main_meal: p[8], meal_type: p[9],
        options: typeof p[10] === 'string' ? JSON.parse(p[10]) : p[10], notes: p[11],
        updated_at: new Date().toISOString(), updated_by: p[12], updated_by_name: p[13], updated_by_role: p[14],
        meal_date: mealDateFor(riyadhDate(new Date(row.created_at)), p[6]),
      })
      return [row]
    }
    if (/insert into order_edits/.test(sql)) {
      const rec = {
        id: p[0], order_id: p[1], edited_by: p[2], edited_by_name: p[3], edited_by_role: p[4],
        edited_at: new Date().toISOString(), changes: typeof p[5] === 'string' ? JSON.parse(p[5]) : p[5],
      }
      edits.push(rec)
      return [rec]
    }
    if (/from order_edits where order_id = \$1/.test(sql)) return edits.filter((e) => e.order_id === p[0])
    if (/select \* from orders where id = \$1/.test(sql)) return rows.filter((r) => r.id === p[0])
    if (/select \* from orders\s+where department = \$1/.test(sql)) {
      const [department, room, bed, mealTime, personType, mealDate] = p
      return rows.filter((r) => r.department === department && r.room === room && Number(r.bed) === Number(bed) &&
        r.meal_time === mealTime && r.person_type === personType && r.meal_date === mealDate)
    }
    if (/count\(\*\)::int as n from orders/.test(sql)) return [{ n: rows.length }]
    return []
  })
  return { rows, edits, handler }
}

let db
beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(NEXT_TUE)
  query.mockReset()
  db = fakeDb()
  query.mockImplementation(db.handler)
})
afterEach(() => vi.useRealTimers())

async function post(body, user = 'u_dist') {
  const res = mockRes()
  await orders(mockReq({ method: 'POST', user, body }), res)
  return res
}
async function put(body, user = 'u_spec') {
  const res = mockRes()
  await orders(mockReq({ method: 'PUT', user, body }), res)
  return res
}

describe('editing a saved order', () => {
  it('lets the specialist change the meal and keeps the original entry author', async () => {
    const created = await post(BODY, 'u_dist')
    expect(created.statusCode).toBe(201)
    const id = created.body.order.id
    const res = await put({ id, ...BODY, mainMeal: 'وجبة دايت', notes: 'بدون ملح' }, 'u_spec')
    expect(res.statusCode).toBe(200)
    expect(res.body.order).toMatchObject({
      mainMeal: 'وجبة دايت', notes: 'بدون ملح',
      createdBy: 'dist', createdByName: 'موزعة',
      updatedBy: 'spec', updatedByName: 'أخصائية', updatedByRole: 'specialist',
    })
    expect(db.rows).toHaveLength(1)
    expect(db.edits).toHaveLength(1)
    expect(db.edits[0]).toMatchObject({ edited_by: 'spec', edited_by_name: 'أخصائية', edited_by_role: 'specialist' })
    expect(db.edits[0].changes.mainMeal).toEqual({ from: 'كبسة', to: 'وجبة دايت' })
    expect(db.edits[0].changes.notes).toEqual({ from: '', to: 'بدون ملح' })
  })

  it('returns the edit history with the specialist’s name and time', async () => {
    const id = (await post(BODY, 'u_dist')).body.order.id
    await put({ id, ...BODY, mainMeal: 'شوربة' }, 'u_spec')
    const res = mockRes()
    await orders(mockReq({ method: 'GET', user: 'u_spec', query: { id } }), res)
    expect(res.statusCode).toBe(200)
    expect(res.body.edits).toHaveLength(1)
    expect(res.body.edits[0].editedByName).toBe('أخصائية')
    expect(res.body.edits[0].editedByRole).toBe('specialist')
    expect(res.body.edits[0].editedAt).toMatch(/2026-11-24/)
  })

  it('forbids a distributor from editing', async () => {
    const id = (await post(BODY, 'u_dist')).body.order.id
    const res = await put({ id, ...BODY, mainMeal: 'شوربة' }, 'u_dist')
    expect(res.statusCode).toBe(403)
    expect(db.rows[0].main_meal).toBe('كبسة')
    expect(db.edits).toHaveLength(0)
  })

  it('does not write a history row when nothing changed', async () => {
    const id = (await post(BODY, 'u_dist')).body.order.id
    const res = await put({ id, ...BODY }, 'u_spec')
    expect(res.statusCode).toBe(200)
    expect(db.edits).toHaveLength(0)
  })
})

describe('orderEditStamp', () => {
  const o = { updatedAt: '2026-11-24T08:00:00Z', updatedByName: 'نورة', updatedByRole: 'specialist' }
  it('marks a specialist edit clearly in Arabic and English', () => {
    expect(orderEditStamp(o, 'ar')).toMatch(/^تعديل بواسطة الأخصائية نورة/)
    expect(orderEditStamp(o, 'en')).toMatch(/^Edited by the specialist نورة/)
  })
  it('is empty when the order was never edited', () => {
    expect(orderEditStamp({}, 'ar')).toBe('')
  })
})

  it('lets the specialist edit only the note on last week’s order when this week has the same slot', async () => {
    vi.setSystemTime(new Date('2026-11-17T06:00:00Z'))
    const oldBody = { ...BODY, day: 'thu', patientName: 'اختبار قديم', notes: 'قديمة' }
    const oldRes = await post(oldBody, 'u_dist')
    expect(oldRes.statusCode).toBe(201)
    const oldId = oldRes.body.order.id
    const oldMealDate = oldRes.body.order.mealDate

    vi.setSystemTime(new Date('2026-11-24T06:00:00Z'))
    const fresh = await post({ ...BODY, day: 'thu', patientName: 'اختبار جديد' }, 'u_dist')
    expect(fresh.statusCode).toBe(201)
    expect(fresh.body.order.mealDate).not.toBe(oldMealDate)

    const res = await put({ id: oldId, ...oldBody, notes: 'ملاحظة فقط' }, 'u_spec')
    expect(res.statusCode).toBe(200)
    expect(res.body.order.notes).toBe('ملاحظة فقط')
    expect(res.body.order.id).toBe(oldId)
    expect(res.body.error).toBeUndefined()
  })

  it('still rejects a same-week ordinary clash, and allows a custom meal beside the ordinary row', async () => {
    const ordinary = await post({ ...BODY, day: 'thu', room: '130', bed: 3, patientName: 'عادي' }, 'u_dist')
    expect(ordinary.statusCode).toBe(201)
    const other = await post({ ...BODY, day: 'sat', room: '130', bed: 3, patientName: 'آخر' }, 'u_dist')
    expect(other.statusCode).toBe(201)
    const clash = await put({
      id: other.body.order.id, ...BODY, day: 'thu', room: '130', bed: 3, patientName: 'آخر',
    }, 'u_spec')
    expect(clash.statusCode).toBe(409)

    const custom = await post({
      ...BODY, day: 'thu', room: '130', bed: 3, patientName: 'عادي', mealType: 'custom', mainMeal: 'وجبة خاصة',
    }, 'u_spec')
    expect(custom.statusCode).toBe(201)
    const editCustom = await put({
      id: custom.body.order.id, ...BODY, day: 'thu', room: '130', bed: 3, patientName: 'عادي',
      mealType: 'custom', mainMeal: 'وجبة خاصة', notes: 'ملاحظة المخصصة',
    }, 'u_spec')
    expect(editCustom.statusCode).toBe(200)
    expect(editCustom.body.order.notes).toBe('ملاحظة المخصصة')
  })
