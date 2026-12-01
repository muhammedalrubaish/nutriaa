// Server-only data helpers shared by several API routes.
import { query } from './db'
import { newId, str } from './api'
import { rowToDept, roomBelongs } from './departments'
import { DAY_BY_ID, MEAL_TIME_BY_ID, MEAL_TYPES, OPTIONAL_ITEMS, WEEK_DAYS, bedLabel, personTypeName } from './constants'
import { sendToAll } from './push'
import { PERMS, rolesWith, canAddOnExistingOrder } from './roles'
import { isCustomMeal, noMainMealError } from './orderRules'
import { mealDateFor, riyadhDate } from './time'
import { mergeExtraVariants, parseExtraInput, normalizeNameAr } from './extrasCatalog'

export async function listDepartments({ all = false } = {}) {
  const rows = await query(
    `select * from departments ${all ? '' : 'where active'} order by sort_order, created_at, id`,
  )
  return rows.map(rowToDept)
}

export async function getMinDaily() {
  try {
    const rows = await query(`select value from settings where key = 'min_daily'`)
    const n = Number(rows[0]?.value)
    return Number.isFinite(n) && n > 0 ? n : 5
  } catch {
    return 5
  }
}

export function rowToOrder(r) {
  return {
    id: r.id,
    department: r.department,
    room: r.room,
    bed: Number(r.bed),
    patientName: r.patient_name,
    personType: r.person_type,
    day: r.day,
    mealTime: r.meal_time,
    mainMeal: r.main_meal,
    mealType: r.meal_type,
    options: Array.isArray(r.options) ? r.options : [],
    notes: r.notes,
    createdBy: r.created_by,
    createdByName: r.created_by_name,
    createdAt: new Date(r.created_at).toISOString(),
    // Computed by the database (db/migrations/005); null on a database without that migration.
    mealDate: r.meal_date ? ymdOf(r.meal_date) : null,
    updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : null,
    updatedBy: r.updated_by || null,
    updatedByName: r.updated_by_name || null,
    updatedByRole: r.updated_by_role || null,
  }
}

// pg returns `date` columns as a local-midnight Date; read the calendar day back without a zone shift.
function ymdOf(v) {
  if (typeof v === 'string') return v.slice(0, 10)
  const d = new Date(v)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// A client-made submit key ("o_" + hex). Re-sending the same key never creates a second order.
export const ORDER_KEY_RE = /^o_[a-f0-9]{16,32}$/

/**
 * Validates an order payload against the department list (by id).
 * Returns { error } or { value } with normalised fields.
 */
export function validateOrder(input = {}, deptById = {}) {
  const dept = deptById[input.department]
  if (!dept || !dept.active) return { error: 'القسم غير معروف أو غير مفعّل' }
  const room = str(input.room, 10)
  if (!room) return { error: 'رقم الغرفة مطلوب' }
  if (!roomBelongs(dept, room)) return { error: `الغرفة ${room} لا تتبع ${dept.name}` }
  const bed = Number(input.bed)
  if (!Number.isInteger(bed) || bed < 1 || bed > 4) return { error: 'رقم السرير يجب أن يكون 1-4' }
  const patientName = str(input.patientName, 120)
  if (!patientName) return { error: 'الرجاء كتابة الاسم' }
  const personType = input.personType === 'companion' ? 'companion' : input.personType === 'patient' || !input.personType ? 'patient' : null
  if (!personType) return { error: 'نوع الشخص غير صالح' }
  if (!DAY_BY_ID[input.day]) return { error: 'الرجاء اختيار اليوم' }
  if (!MEAL_TIME_BY_ID[input.mealTime]) return { error: 'وقت الوجبة غير صالح' }
  const attachOnly = !!input.attachOnly
  const options = Array.isArray(input.options) ? input.options.map((o) => str(o, 100)).filter(Boolean).slice(0, 10) : []
  const mainMeal = str(input.mainMeal, 200)
  if (!attachOnly && !mainMeal) return { error: 'الرجاء اختيار الوجبة' }
  if (attachOnly && !options.length) return { error: 'الرجاء اختيار الإضافات' }
  const mealType = MEAL_TYPES.includes(input.mealType) ? input.mealType : attachOnly ? '' : 'main'
  return {
    value: {
      department: dept.id,
      room: String(Number(room)),
      bed,
      patientName,
      personType,
      day: input.day,
      mealTime: input.mealTime,
      mainMeal,
      mealType,
      options,
      notes: str(input.notes, 500),
      attachOnly,
      id: typeof input.id === 'string' && ORDER_KEY_RE.test(input.id) ? input.id : null,
    },
  }
}

/** Thrown by insertOrder when the bed already has this meal (same meal date, time and person type), whatever the name. */
export class DuplicateOrderError extends Error {
  constructor(existing) {
    super('duplicate order')
    this.existing = existing
  }
}

/** Arabic alert naming who registered the existing order and when. */
/** "16/11/2026 10:05 ص" — Riyadh time, Latin digits, Arabic ص/م (not am/pm). */
export function fmtArDateTime(iso) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Riyadh', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]),
  )
  const h = Number(p.hour) % 24
  return `${p.day}/${p.month}/${p.year} ${h % 12 || 12}:${p.minute} ${h < 12 ? 'ص' : 'م'}`
}

/** "2026-11-19" → "19/11/2026". */
const dmy = (ymd) => (/^\d{4}-\d{2}-\d{2}$/.test(ymd || '') ? ymd.split('-').reverse().join('/') : ymd || '')

export function duplicateMessage(existing) {
  if (!existing) return 'يوجد طلب مسجّل مسبقًا لنفس الغرفة والسرير والوجبة'
  const meal = `${MEAL_TIME_BY_ID[existing.mealTime]?.name || ''} ${DAY_BY_ID[existing.day]?.name || ''}`.trim()
  const where = `غرفة ${existing.room} سرير ${bedLabel(existing.bed)} (${personTypeName(existing.personType)})`
  return `يوجد طلب مسجّل مسبقًا لنفس الغرفة والسرير والوجبة: ${where} — ${meal}${existing.mealDate ? ' ' + dmy(existing.mealDate) : ''}${
    existing.patientName ? ` باسم «${existing.patientName}»` : ''
  } — سجّله ${existing.createdByName} في ${fmtArDateTime(existing.createdAt)}`
}

/**
 * Every order already holding this meal slot: same department, room, bed, person type, meal time and the
 * same meal date (see mealDateFor), whatever the name (Abdullah, 2026-11-18). After migration 009 a slot
 * may hold one ordinary choice and one custom meal. `entryYmd` defaults to today in Riyadh.
 */
export async function findSlotOrders(v, entryYmd = riyadhDate()) {
  const mealDate = mealDateFor(entryYmd, v.day)
  if (!mealDate) return []
  const rows = await query(
    `select * from orders
     where department = $1 and room = $2 and bed = $3 and meal_time = $4 and person_type = $5
       and meal_date = $6::date
     order by created_at, id`,
    [v.department, v.room, v.bed, v.mealTime, v.personType, mealDate],
  )
  return rows.map(rowToOrder)
}

/** The order in `orders` that would collide with `mealType` (custom vs ordinary). */
export function conflictingSlotOrder(orders, mealType) {
  const custom = isCustomMeal(mealType)
  return (orders || []).find((o) => isCustomMeal(o.mealType) === custom) || null
}

/** The first order in the slot (any type). Kept for callers that only need "is this slot taken?". */
export async function findSlotOrder(v, entryYmd = riyadhDate()) {
  const rows = await findSlotOrders(v, entryYmd)
  return rows[0] || null
}

/** Merge extra item names, case-insensitive, skipping blanks and `exclude`, capped at 10. */
export function mergeOptionList(current = [], incoming = [], exclude = []) {
  const skip = new Set(exclude.map((s) => String(s || '').trim().toLowerCase()).filter(Boolean))
  const out = []
  const seen = new Set()
  for (const raw of [...current, ...incoming]) {
    const s = String(raw || '').trim()
    if (!s) continue
    const k = s.toLowerCase()
    if (skip.has(k) || seen.has(k)) continue
    seen.add(k)
    out.push(s)
    if (out.length >= 10) break
  }
  return out
}

async function writeOptions(order, incoming, user) {
  const next = mergeOptionList(order.options, incoming, [order.mainMeal])
  const rows = await query(
    `update orders set options = $1::jsonb, updated_at = now() where id = $2 returning *`,
    [JSON.stringify(next), order.id],
  )
  await rememberExtras(next, user)
  return rows[0] ? rowToOrder(rows[0]) : { ...order, options: next }
}

/**
 * Add extras (زبادي، عصير, …) onto the existing order in this slot without changing the chosen meal.
 * Specialist and above only. Prefers the ordinary (main/optional) row when a custom already sits beside it.
 */
export async function attachExtrasToSlot(v, user) {
  const slot = await findSlotOrders(v)
  if (!canAddOnExistingOrder(user?.role)) {
    if (slot[0]) throw new DuplicateOrderError(slot[0])
    const err = new Error('لا يوجد طلب قائم لإضافة الإضافات عليه')
    err.status = 400
    throw err
  }
  if (!slot.length) {
    const err = new Error('لا يوجد طلب قائم لإضافة الإضافات عليه')
    err.status = 400
    throw err
  }
  const target = slot.find((o) => !isCustomMeal(o.mealType)) || slot[0]
  const updated = await writeOptions(target, v.options, user)
  return { ...updated, attached: true }
}

/**
 * Inserts one order, refusing a second ordinary (main/optional) order for the same meal slot
 * even under another name, and refusing a second custom in that slot.
 *
 * After migration 009 a specialist (or supervisor/manager/sysadmin) may insert one custom meal
 * beside an existing ordinary choice without cancelling it. Distributors cannot. A database that
 * still has the pre-009 unique indexes will reject the sibling row (23505 → DuplicateOrderError),
 * so the app stays safe if the SQL has not been applied yet.
 *
 * The app checks first, so the ordinary-choice rule holds on every meal date and on a database
 * that only has the 005 index. The partial index orders_unique_bed_slot (008 / 009, without the
 * name, meal dates from 2026-11-19) guards against races. Re-sending the same submit key
 * (double tap, retry after a lost response) returns the order already saved, with `replay: true`.
 *
 * Pass `{ allowAlongside: false }` to keep the old "one row per slot" rule (bulk import).
 */
export async function insertOrder(v, user, { allowAlongside } = {}) {
  const alongside = allowAlongside ?? canAddOnExistingOrder(user?.role)
  const id = v.id || newId('o_')
  const replay = async () => {
    const same = await query('select * from orders where id = $1', [id])
    return same[0] ? { ...rowToOrder(same[0]), replay: true } : null
  }
  const slot = await findSlotOrders(v)
  const conflict = conflictingSlotOrder(slot, v.mealType)
  if (conflict) {
    if (conflict.id === id) return { ...conflict, replay: true }
    const again = v.id ? await replay() : null
    if (again) return again
    throw new DuplicateOrderError(conflict)
  }
  const other = slot.find((o) => isCustomMeal(o.mealType) !== isCustomMeal(v.mealType))
  if (other) {
    const again = v.id ? await replay() : null
    if (again) return again
    // Only a custom may be added beside an ordinary choice, and only by specialist and above.
    if (!isCustomMeal(v.mealType) || !alongside) throw new DuplicateOrderError(other)
  }
  // When adding a custom beside an existing choice, extras go on the existing tray, not the custom card.
  const optionsForRow = isCustomMeal(v.mealType) && other ? [] : (v.options || [])
  const extrasForExisting = isCustomMeal(v.mealType) && other ? (v.options || []) : []
  try {
    const rows = await query(
      `insert into orders (id, department, room, bed, patient_name, person_type, day, meal_time,
         main_meal, meal_type, options, notes, created_by, created_by_name)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12,$13,$14) returning *`,
      [
        id, v.department, v.room, v.bed, v.patientName, v.personType, v.day, v.mealTime,
        v.mainMeal, v.mealType, JSON.stringify(optionsForRow), v.notes, user.username, user.name,
      ],
    )
    let order = rowToOrder(rows[0])
    if (other) {
      let existing = other
      if (extrasForExisting.length) existing = await writeOptions(other, extrasForExisting, user)
      order = { ...order, attachedTo: existing, attachedExtras: extrasForExisting.length > 0 }
    } else {
      await rememberExtras(optionsForRow, user)
    }
    return order
  } catch (e) {
    if (e?.code !== '23505') throw e
    if (e.constraint === 'orders_pkey') {
      const again = await replay()
      if (again) return again
    }
    const held = conflictingSlotOrder(await findSlotOrders(v).catch(() => []), v.mealType)
      || (await findSlotOrder(v).catch(() => null))
    throw new DuplicateOrderError(held)
  }
}

/** Insert a new order, or attach extras onto an existing one (`attachOnly`). */
export async function saveOrder(v, user, opts) {
  if (v.attachOnly) return attachExtrasToSlot(v, user)
  return insertOrder(v, user, opts)
}


const EDITABLE = {
  department: 'department',
  room: 'room',
  bed: 'bed',
  patientName: 'patient_name',
  personType: 'person_type',
  day: 'day',
  mealTime: 'meal_time',
  mainMeal: 'main_meal',
  mealType: 'meal_type',
  options: 'options',
  notes: 'notes',
}

function snapshot(order) {
  return {
    department: order.department,
    room: order.room,
    bed: order.bed,
    patientName: order.patientName,
    personType: order.personType,
    day: order.day,
    mealTime: order.mealTime,
    mainMeal: order.mainMeal,
    mealType: order.mealType,
    options: [...(order.options || [])],
    notes: order.notes || '',
  }
}

function changedFields(before, after) {
  const out = {}
  for (const k of Object.keys(EDITABLE)) {
    const a = k === 'options' ? JSON.stringify(before[k] || []) : before[k]
    const b = k === 'options' ? JSON.stringify(after[k] || []) : after[k]
    if (String(a) !== String(b)) out[k] = { from: before[k], to: after[k] }
  }
  return out
}

export function rowToEdit(r) {
  return {
    id: r.id,
    orderId: r.order_id,
    editedBy: r.edited_by,
    editedByName: r.edited_by_name,
    editedByRole: r.edited_by_role || '',
    editedAt: new Date(r.edited_at).toISOString(),
    changes: r.changes && typeof r.changes === 'object' ? r.changes : {},
  }
}

export async function listOrderEdits(orderId) {
  try {
    const rows = await query(
      `select * from order_edits where order_id = $1 order by edited_at, id`,
      [orderId],
    )
    return rows.map(rowToEdit)
  } catch (e) {
    if (e?.code === '42P01') return []
    throw e
  }
}

export async function getOrderById(id) {
  const rows = await query('select * from orders where id = $1', [id])
  return rows[0] ? rowToOrder(rows[0]) : null
}

/**
 * Updates a saved order without cancelling it. Refuses a slot clash with another
 * ordinary or custom order (same class) other than this row. Writes a history
 * row in order_edits and stamps updated_* on the order.
 */
export async function updateOrder(id, input, user, deptById) {
  const current = await getOrderById(id)
  if (!current) {
    const err = new Error('الطلب غير موجود')
    err.status = 404
    throw err
  }
  const { error, value } = validateOrder({ ...current, ...input, attachOnly: false, id: undefined }, deptById)
  if (error) {
    const err = new Error(error)
    err.status = 400
    throw err
  }
  const noMain = noMainMealError(await readMenu(), value.day)
  if (noMain) {
    const err = new Error(noMain)
    err.status = 400
    throw err
  }
  // Use the original entry date (Riyadh), not today, so a note edit on last week's
  // Thursday is checked against that week's slot, not this week's Thursday.
  const entryYmd = current.createdAt ? riyadhDate(new Date(current.createdAt)) : riyadhDate()
  const slot = (await findSlotOrders(value, entryYmd)).filter((o) => o.id !== id)
  const conflict = conflictingSlotOrder(slot, value.mealType)
  if (conflict) throw new DuplicateOrderError(conflict)

  const before = snapshot(current)
  const after = snapshot({ ...current, ...value })
  const changes = changedFields(before, after)
  if (!Object.keys(changes).length) return current

  try {
    const rows = await query(
      `update orders set
         department = $2, room = $3, bed = $4, patient_name = $5, person_type = $6,
         day = $7, meal_time = $8, main_meal = $9, meal_type = $10, options = $11::jsonb, notes = $12,
         updated_at = now(), updated_by = $13, updated_by_name = $14, updated_by_role = $15
       where id = $1 returning *`,
      [
        id, value.department, value.room, value.bed, value.patientName, value.personType,
        value.day, value.mealTime, value.mainMeal, value.mealType, JSON.stringify(value.options), value.notes,
        user.username, user.name, user.role,
      ],
    )
    const order = rowToOrder(rows[0])
    try {
      await query(
        `insert into order_edits (id, order_id, edited_by, edited_by_name, edited_by_role, changes)
         values ($1,$2,$3,$4,$5,$6::jsonb)`,
        [newId('e_'), id, user.username, user.name, user.role, JSON.stringify(changes)],
      )
    } catch (e) {
      if (e?.code !== '42P01') throw e
    }
    if (changes.options) await rememberExtras(value.options, user)
    return order
  } catch (e) {
    if (e?.code === '23505') throw new DuplicateOrderError(conflict || (await getOrderById(id)))
    if (e?.code === '42703') {
      const err = new Error('لم يُطبَّق تحديث تعديل الطلبات على قاعدة البيانات بعد')
      err.status = 503
      throw err
    }
    throw e
  }
}


/**
 * Phone push about new orders, for the staff who review them (never the sender's own devices).
 * Every order push shares one tag and does not re-alert, so a busy morning collapses into a single
 * notification on the phone that keeps updating with the day's running total, instead of one buzz per order.
 */
export async function notifyNewOrders(user, { order = null, imported = 0, deptName = '' } = {}) {
  try {
    const rows = await query(
      `select count(*)::int as n from orders where created_at >= ($1::timestamp at time zone 'Asia/Riyadh')`,
      [riyadhDate()],
    )
    const total = rows[0]?.n || 0
    const payload = order
      ? {
          title: `طلب جديد — ${deptName || order.department}`,
          body: `غرفة ${order.room} · سرير ${bedLabel(order.bed)} · ${personTypeName(order.personType)} · ${
            MEAL_TIME_BY_ID[order.mealTime]?.name || order.mealTime
          }\nبواسطة ${user.name} — طلبات اليوم: ${total}`,
        }
      : { title: `تم استيراد ${imported} طلب`, body: `بواسطة ${user.name} — طلبات اليوم: ${total}` }
    await sendToAll({ ...payload, url: '/list', tag: 'nutri-order', renotify: false }, {
      roles: rolesWith(PERMS.VIEW_REPORTS),
      excludeUserId: user.id,
    })
  } catch (e) {
    // A failed push must never fail the order itself.
    console.error('[orders] push failed', e.message)
  }
}

/**
 * Everyone who can appear as an order's author, for the user filters: current accounts plus the
 * authors of old orders whose account was since deleted. Shown by name only; `username` is just the filter key.
 */
export async function listOrderUsers() {
  return query(
    `select username, name, role from users
     union all
     select o.created_by, max(o.created_by_name), null from orders o
     where not exists (select 1 from users u where u.username = o.created_by)
     group by o.created_by
     order by 2, 1`,
  )
}

// Recent menu edits live in `settings` (key 'menu_changes', newest first) so no schema change is needed.
const MENU_CHANGES_KEY = 'menu_changes'
const MENU_CHANGES_KEEP = 20
// How long a menu change stays in the bell.
const MENU_CHANGE_DAYS = 7

export const OPTIONAL_KEYS = ['optionalItem', 'optionalItem2', 'optionalItem3']

/** The weekly menu by day id: { mainMeal, optionalItem, optionalItem2, optionalItem3 } (note 6: three optionals). */
/** Orders need a main meal on the chosen day's menu (same rule as the order-entry screen). */
export { noMainMealError } from './orderRules'

export async function readMenu() {
  const rows = await query('select day, main_meal, optional_item, optional_item_2, optional_item_3 from menu')
  const byDay = Object.fromEntries(rows.map((r) => [r.day, r]))
  return Object.fromEntries(
    WEEK_DAYS.map((d) => {
      const r = byDay[d.id] || {}
      return [d.id, {
        mainMeal: r.main_meal || '',
        optionalItem: r.optional_item || '',
        optionalItem2: r.optional_item_2 || '',
        optionalItem3: r.optional_item_3 || '',
      }]
    }),
  )
}

/** Days whose main meal or any optional item differ between two menus from readMenu(). */
export function diffMenu(before = {}, after = {}) {
  const keys = ['mainMeal', ...OPTIONAL_KEYS]
  return WEEK_DAYS.filter((d) => {
    const a = before[d.id] || {}
    const b = after[d.id] || {}
    return keys.some((k) => (a[k] || '') !== (b[k] || ''))
  }).map((d) => {
    const m = after[d.id] || {}
    return {
      day: d.id,
      mainMeal: m.mainMeal || '',
      optionalItem: OPTIONAL_KEYS.map((k) => m[k]).filter(Boolean).join(' · '),
    }
  })
}

/** Adds meal names to the library (note 8); existing names (case/space-insensitive) are kept. */
export async function addToMealLibrary(names, category = 'any') {
  const list = [...new Set(names.map((n) => str(n, 200)).filter(Boolean))]
  if (!list.length) return
  try {
    await query(
      `insert into meal_library (name, category)
       select n, $2 from unnest($1::text[]) as n
       on conflict do nothing`,
      [list, category],
    )
  } catch (e) {
    console.error('[meals] library update failed', e.message)
  }
}

const menuDayLine = (c) =>
  `${DAY_BY_ID[c.day]?.name || c.day}: ${c.mainMeal || '—'}${c.optionalItem ? ` / ${c.optionalItem}` : ''}`

/**
 * Logs a menu edit for the bell and pushes it to the staff who enter orders (not the editor's own devices).
 * Never throws: a failed alert must not fail the menu save.
 */
export async function notifyMenuChange(user, days) {
  if (!days.length) return null
  const change = { id: newId('m_'), days, createdBy: user.username, createdByName: user.name, createdAt: new Date().toISOString() }
  try {
    await query(
      `insert into settings (key, value) values ($1, $2::jsonb)
       on conflict (key) do update
         set value = jsonb_path_query_array($2::jsonb || settings.value, '$[0 to ${MENU_CHANGES_KEEP - 1}]')`,
      [MENU_CHANGES_KEY, JSON.stringify([change])],
    )
  } catch (e) {
    console.error('[menu] change log failed', e.message)
  }
  try {
    await sendToAll(
      {
        title: 'تم تعديل قائمة الوجبات',
        body: `${days.map(menuDayLine).join('\n')}\nبواسطة ${user.name}`,
        url: '/menu',
        tag: 'nutri-menu',
      },
      { roles: rolesWith(PERMS.CREATE_ORDERS), excludeUserId: user.id },
    )
  } catch (e) {
    console.error('[menu] push failed', e.message)
  }
  return change
}

/** Menu edits from the last week, newest first. */
export async function recentMenuChanges(now = Date.now()) {
  try {
    const rows = await query(`select value from settings where key = $1`, [MENU_CHANGES_KEY])
    const list = Array.isArray(rows[0]?.value) ? rows[0].value : []
    const since = now - MENU_CHANGE_DAYS * 24 * 60 * 60 * 1000
    return list.filter((c) => c?.id && Array.isArray(c.days) && new Date(c.createdAt).getTime() >= since)
  } catch {
    return []
  }
}

export async function deptMap({ all = true } = {}) {
  return Object.fromEntries((await listDepartments({ all })).map((d) => [d.id, d]))
}

export async function todayCountsByDepartment(today) {
  const rows = await query(
    `select department, count(*)::int as n from orders
     where created_at >= ($1::timestamp at time zone 'Asia/Riyadh')
       and created_at <  (($1::date + 1)::timestamp at time zone 'Asia/Riyadh')
     group by department`,
    [today],
  )
  return Object.fromEntries(rows.map((r) => [r.department, r.n]))
}


function isMissingExtrasCatalog(e) {
  return e?.code === '42P01' || e?.code === '42703'
}

function rowToExtra(r) {
  return {
    id: r.id,
    name_ar: r.name_ar,
    name_en: r.name_en || null,
    active: r.active !== false,
    created_by: r.created_by || null,
    created_at: r.created_at || null,
  }
}

async function listExtrasFallback() {
  let names = [...OPTIONAL_ITEMS]
  try {
    const rows = await query(
      `select name from meal_library where category in ('optional', 'any') and active = true`,
    )
    names = names.concat(rows.map((r) => r.name))
  } catch (e) {
    if (!isMissingExtrasCatalog(e)) throw e
  }
  return mergeExtraVariants(names).map((e, i) => ({
    id: 'fallback_' + i,
    name_ar: e.name_ar,
    name_en: e.name_en,
    active: true,
    created_by: null,
    created_at: null,
  }))
}

/** Active extras for the order form and the admin list. Falls back if the table is missing. */
export async function listActiveExtras() {
  try {
    const rows = await query(
      `select id, name_ar, name_en, active, created_by, created_at
         from extras_catalog where active = true`,
    )
    return rows
      .map(rowToExtra)
      .sort((a, b) => a.name_ar.localeCompare(b.name_ar, 'ar'))
  } catch (e) {
    if (!isMissingExtrasCatalog(e)) throw e
    return listExtrasFallback()
  }
}

/**
 * Upsert typed extras into the catalog. Idempotent on normalized name_ar.
 * Auto-save (reactivate=false) never re-enables a soft-deleted row; admin add does.
 * Never throws on a missing table when called through rememberExtras.
 */
export async function upsertExtrasFromNames(names, user, { reactivate = false } = {}) {
  const seen = new Set()
  const items = []
  for (const raw of names || []) {
    const parsed = typeof raw === 'object' && raw?.name_ar ? raw : parseExtraInput(raw)
    if (!parsed?.name_ar) continue
    const k = normalizeNameAr(parsed.name_ar)
    if (!k || seen.has(k)) continue
    seen.add(k)
    items.push({ name_ar: parsed.name_ar, name_en: parsed.name_en || null })
  }
  if (!items.length) return []
  const out = []
  for (const item of items) {
    const sql = reactivate
      ? `insert into extras_catalog (id, name_ar, name_en, active, created_by)
         values ($1,$2,$3,true,$4)
         on conflict (name_ar_norm) do update
           set active = true,
               name_en = coalesce(nullif(btrim(coalesce(excluded.name_en, '')), ''), extras_catalog.name_en)
         returning *`
      : `insert into extras_catalog (id, name_ar, name_en, active, created_by)
         values ($1,$2,$3,true,$4)
         on conflict (name_ar_norm) do update
           set name_en = coalesce(extras_catalog.name_en, excluded.name_en)
         returning *`
    const rows = await query(sql, [newId('ex_'), item.name_ar, item.name_en, user?.username || null])
    if (rows[0]) out.push(rowToExtra(rows[0]))
  }
  return out
}

/** Best-effort catalog save during order entry. Never fails the order write. */
export async function rememberExtras(names, user) {
  try {
    await upsertExtrasFromNames(names, user, { reactivate: false })
  } catch (e) {
    if (isMissingExtrasCatalog(e)) return
    console.error('[extras] catalog update failed', e.message)
  }
}

export async function addExtraToCatalog({ nameAr, nameEn } = {}, user) {
  const parsed = parseExtraInput(nameAr)
  if (!parsed) return null
  if (nameEn) parsed.name_en = String(nameEn).trim() || parsed.name_en
  try {
    const rows = await upsertExtrasFromNames([parsed], user, { reactivate: true })
    return rows[0] || parsed
  } catch (e) {
    if (isMissingExtrasCatalog(e)) {
      const err = new Error('لم يُطبَّق تحديث كتالوج الإضافات على قاعدة البيانات بعد')
      err.status = 503
      err.code = e.code
      throw err
    }
    throw e
  }
}

export async function deactivateExtra(id) {
  try {
    const rows = await query(`update extras_catalog set active = false where id = $1 returning id`, [id])
    return rows.length > 0
  } catch (e) {
    if (isMissingExtrasCatalog(e)) {
      const err = new Error('لم يُطبَّق تحديث كتالوج الإضافات على قاعدة البيانات بعد')
      err.status = 503
      err.code = e.code
      throw err
    }
    throw e
  }
}
