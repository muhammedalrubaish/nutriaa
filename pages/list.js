import { useCallback, useEffect, useState } from 'react'
import Head from 'next/head'
import { useRouter } from 'next/router'
import { Download, FileText, Filter, History, ListChecks, Pencil, Printer, Trash2, Users } from 'lucide-react'
import Nav from '@/components/Nav'
import Spinner from '@/components/Spinner'
import { useAuth } from '@/lib/useAuth'
import { useDepartments } from '@/lib/useDepartments'
import { can, PERMS, roleName } from '@/lib/roles'
import { APP_TITLE, DAY_BY_ID, MEAL_TIME_BY_ID, MEAL_TIMES, MEAL_TYPES, PERSON_TYPES, WEEK_DAYS, bedLabel, personTypeName } from '@/lib/constants'
import { fmtDate, nameLabels, timeAgo } from '@/lib/format'
import { exportOrdersXlsx, openReport, printOneOrderCard, printOrderCards } from '@/lib/export'
import { fieldChangeLabel, orderEditStamp } from '@/lib/editStamp'
import { useLang } from '@/components/LangProvider'
import { riyadhDate } from '@/lib/time'
import { useLive } from '@/lib/useLive'

export default function List() {
  const { user, loading } = useAuth({ requirePerm: PERMS.VIEW_REPORTS })
  const { dir, lang, t } = useLang()
  const router = useRouter()
  const { departments, byId } = useDepartments({ all: true, enabled: !!user })
  const [orders, setOrders] = useState([])
  const [department, setDepartment] = useState('')
  const [date, setDate] = useState('')
  const [userFilter, setUserFilter] = useState('')
  const [staff, setStaff] = useState([])
  const [busy, setBusy] = useState(false)
  const [reporting, setReporting] = useState(false)
  const [editing, setEditing] = useState(null)
  const [historyFor, setHistoryFor] = useState(null)

  useEffect(() => {
    if (!router.isReady) return
    if (router.query.department) setDepartment(String(router.query.department))
    if (router.query.date) setDate(String(router.query.date))
    if (router.query.user) setUserFilter(String(router.query.user))
  }, [router.isReady])

  useEffect(() => {
    if (!user) return
    fetch('/api/staff')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setStaff(nameLabels(d?.users)))
      .catch(() => {})
  }, [user])

  const load = useCallback(() => {
    const p = new URLSearchParams()
    if (department) p.set('department', department)
    if (date) p.set('date', date)
    // QA: the log, its cards and its Excel follow the MEAL date, not the entry date.
    p.set('by', 'meal')
    if (userFilter) p.set('user', userFilter)
    fetch('/api/orders?' + p.toString())
      .then((r) => r.json())
      .then((d) => setOrders(d.orders || []))
      .catch(() => {})
  }, [department, date, userFilter])

  useEffect(() => {
    if (user) load()
  }, [user, load])
  // Note 10: new or deleted orders appear without reloading the page.
  useLive(load, !!user)

  if (loading || !user) return <Spinner />

  const userName = staff.find((u) => u.username === userFilter)?.label || ''
  // Used as the print window title (the default PDF file name) and the Excel file name.
  const fileTitle = [t('print.cardsTitle'), userName, date].filter(Boolean).join(' - ')

  const canDelete = can(user, PERMS.DELETE_ORDERS)
  const canExport = can(user, PERMS.EXPORT_REPORTS)
  const canEdit = can(user, PERMS.EDIT_ORDERS)

  // Note 4: a PDF report of exactly the orders this log shows (same filters).
  const logReport = async () => {
    setReporting(true)
    try {
      const days = orders.map((o) => o.mealDate || riyadhDate(new Date(o.createdAt))).sort()
      const from = date || days[0] || riyadhDate()
      const to = date || days[days.length - 1] || from
      const menu = await fetch('/api/menu').then((r) => r.json()).then((d) => d.menu).catch(() => null)
      await openReport({
        kind: 'log',
        title: 'تقرير سجل الطلبات',
        periodLabel: from === to ? from : `${from} إلى ${to}`,
        filtersLabel: [
          department ? `القسم: ${byId[department]?.name || department}` : '',
          userFilter ? `المستخدم: ${userName}` : '',
        ].filter(Boolean).join(' · '),
        orders,
        from,
        to,
        departments,
        deptById: byId,
        users: staff,
        menu,
        generatedBy: user.name,
      })
    } finally {
      setReporting(false)
    }
  }

  const remove = async (id) => {
    if (!confirm(t('list.deleteConfirm'))) return
    setBusy(true)
    await fetch('/api/orders?id=' + encodeURIComponent(id), { method: 'DELETE' }).catch(() => {})
    setBusy(false)
    load()
  }

  return (
    <div className="min-h-screen app-bg" dir={dir}>
      <Head>
        <title>{t('list.title')} | {APP_TITLE}</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      <Nav user={user} />
      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-8 space-y-6">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 bg-emerald-600/15 text-emerald-500 rounded-xl flex items-center justify-center">
              <ListChecks size={22} />
            </div>
            <div>
              <h2 className="text-2xl font-bold">{t('list.title')}</h2>
              <p className="text-sm muted">{t('list.subtitle')}</p>
            </div>
          </div>
          {canExport && (
            <div className="flex gap-2 flex-wrap">
              <button
                onClick={() => printOrderCards(orders, byId, fileTitle)}
                disabled={orders.length === 0}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold bg-violet-600 hover:bg-violet-500 text-white transition-colors disabled:opacity-50"
              >
                <Printer size={18} /> {t('list.printCards')} ({orders.length})
              </button>
              <button
                onClick={logReport}
                disabled={orders.length === 0 || reporting}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold bg-navy hover:bg-navy-700 dark:bg-sky-800 text-white transition-colors disabled:opacity-50"
              >
                <FileText size={18} /> {reporting ? t('list.pdfBusy') : t('list.pdf')}
              </button>
              <button
                onClick={() => exportOrdersXlsx(orders, byId, ['تقرير-الطلبات', userName].filter(Boolean).join('-'), [], { date })}
                disabled={orders.length === 0}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors disabled:opacity-50"
              >
                <Download size={18} /> {t('list.excel')} ({orders.length})
              </button>
            </div>
          )}
        </div>

        <div className="card rounded-2xl p-4 flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-2 text-sm muted">
            <Filter size={16} /> {t('list.filter')}
          </span>
          <select value={department} onChange={(e) => setDepartment(e.target.value)} className="field rounded-lg p-2 text-sm">
            <option value="">{t('list.allDepts')}</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
                {d.active ? '' : ' (غير مفعّل)'}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-sm">
            <span className="muted whitespace-nowrap">{t('list.mealDate')}</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} title={t('list.mealDate')} className="field rounded-lg p-2 text-sm" />
          </label>
          <label className="flex items-center gap-2">
            <Users size={16} className="muted shrink-0" />
            <select value={userFilter} onChange={(e) => setUserFilter(e.target.value)} className="field rounded-lg p-2 text-sm">
              <option value="">{t('list.allUsers')}</option>
              {staff.map((u) => (
                <option key={u.username} value={u.username}>
                  {u.label}
                </option>
              ))}
            </select>
          </label>
          {(department || date || userFilter) && (
            <button
              onClick={() => {
                setDepartment('')
                setDate('')
                setUserFilter('')
              }}
              className="text-sm muted hover:text-emerald-500"
            >
              مسح
            </button>
          )}
          <span className="text-sm muted mr-auto">{orders.length} {t('list.count')}</span>
        </div>

        <div className="card rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="card-2 muted text-right">
                <tr>
                  <Th>{t('list.col.dept')}</Th>
                  <Th>{t('list.col.room')}</Th>
                  <Th>{t('list.col.bed')}</Th>
                  <Th>{t('list.col.name')}</Th>
                  <Th>{t('list.col.type')}</Th>
                  <Th>{t('list.col.day')}</Th>
                  <Th>{t('list.mealDate')}</Th>
                  <Th>{t('list.col.meal')}</Th>
                  <Th>{t('list.col.main')}</Th>
                  <Th>{t('list.col.extras')}</Th>
                  <Th>{t('list.col.staff')}</Th>
                  <Th>{t('list.col.time')}</Th>
                  <Th>{t('list.col.ago')}</Th>
                  {(canDelete || canEdit || canExport) && <Th />}
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id} className="border-t border-token hover:bg-emerald-500/[0.04]">
                    <Td>{byId[o.department]?.name || o.department}</Td>
                    <Td>{o.room}</Td>
                    <Td>{bedLabel(o.bed)}</Td>
                    <Td className="font-medium">{o.patientName || '—'}</Td>
                    <Td>
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs ${
                          o.personType === 'patient' ? 'bg-sky-500/15 text-sky-500' : 'bg-indigo-500/15 text-indigo-400'
                        }`}
                      >
                        {lang === 'en' ? (o.personType === 'companion' ? 'Companion' : 'Patient') : personTypeName(o.personType)}
                      </span>
                    </Td>
                    <Td className="muted">{o.day ? (lang === 'en' ? DAY_BY_ID[o.day]?.nameEn : DAY_BY_ID[o.day]?.name) || o.day : '—'}</Td>
                    <Td className="muted text-xs whitespace-nowrap" dir="ltr">{o.mealDate || '—'}</Td>
                    <Td>{(lang === 'en' ? MEAL_TIME_BY_ID[o.mealTime]?.nameEn : MEAL_TIME_BY_ID[o.mealTime]?.name) || o.mealTime}</Td>
                    <Td>
                      <span className={o.mealType === 'main' ? 'text-green-600 dark:text-green-400' : o.mealType === 'optional' ? 'text-sky-500' : 'text-violet-400'}>
                        {o.mainMeal}
                      </span>
                    </Td>
                    <Td className="muted text-xs max-w-[160px]">{o.options?.length ? o.options.join('، ') : '—'}</Td>
                    <Td className="muted">
                      <div>{o.createdByName || o.createdBy}</div>
                      {o.updatedAt && (
                        <button
                          type="button"
                          onClick={() => setHistoryFor(o)}
                          className="mt-1 text-[11px] leading-snug text-violet-600 dark:text-violet-300 text-right hover:underline"
                          title="عرض سجل التعديل"
                        >
                          {orderEditStamp(o, lang)}
                        </button>
                      )}
                    </Td>
                    <Td className="muted text-xs whitespace-nowrap">{fmtDate(o.createdAt)}</Td>
                    <Td className="text-xs whitespace-nowrap text-emerald-500">{timeAgo(o.createdAt)}</Td>
                    {(canDelete || canEdit || canExport) && (
                      <Td>
                        <div className="flex items-center gap-1">
                          {canExport && (
                            <button
                              type="button"
                              onClick={() => printOneOrderCard(o, byId)}
                              className="muted hover:text-violet-500 p-1"
                              title={t('list.printOne')}
                            >
                              <Printer size={16} />
                            </button>
                          )}
                          {canEdit && (
                            <button type="button" onClick={() => setEditing(o)} className="muted hover:text-sky-500 p-1" title={t('list.edit')}>
                              <Pencil size={16} />
                            </button>
                          )}
                          {canDelete && (
                            <button disabled={busy} onClick={() => remove(o.id)} className="muted hover:text-rose-500 p-1" title={t('list.delete')}>
                              <Trash2 size={16} />
                            </button>
                          )}
                        </div>
                      </Td>
                    )}
                  </tr>
                ))}
                {orders.length === 0 && (
                  <tr>
                    <td colSpan={13} className="text-center py-12 muted">
                      {t('list.empty')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
      {editing && (
        <EditOrder
          order={editing}
          departments={departments}
          onClose={() => setEditing(null)}
          onSaved={(order) => {
            setOrders((list) => list.map((o) => (o.id === order.id ? { ...o, ...order } : o)))
            setEditing(null)
          }}
        />
      )}
      {historyFor && (
        <EditHistory order={historyFor} onClose={() => setHistoryFor(null)} />
      )}
    </div>
  )
}

const Th = ({ children }) => <th className="px-4 py-3 font-medium whitespace-nowrap">{children}</th>
const Td = ({ children, className = '' }) => <td className={`px-4 py-3 ${className}`}>{children}</td>

function EditOrder({ order, departments, onClose, onSaved }) {
  const { dir, lang, t } = useLang()
  const [form, setForm] = useState({
    patientName: order.patientName || '',
    personType: order.personType || 'patient',
    department: order.department,
    room: order.room,
    bed: String(order.bed),
    day: order.day,
    mealTime: order.mealTime,
    mealType: order.mealType || 'main',
    mainMeal: order.mainMeal || '',
    optionsText: (order.options || []).join('، '),
    notes: order.notes || '',
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  const dept = departments.find((d) => d.id === form.department)

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const options = form.optionsText.split(/[،,]+/).map((s) => s.trim()).filter(Boolean)
      const r = await fetch('/api/orders', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: order.id,
          patientName: form.patientName,
          personType: form.personType,
          department: form.department,
          room: form.room,
          bed: Number(form.bed),
          day: form.day,
          mealTime: form.mealTime,
          mealType: form.mealType,
          mainMeal: form.mainMeal,
          options,
          notes: form.notes,
        }),
      })
      const d = await r.json().catch(() => ({}))
      if (r.ok) onSaved(d.order)
      else setError(d.error || 'تعذّر حفظ التعديل')
    } catch {
      setError('خطأ في الاتصال بالشبكة')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 bg-black/40" dir={dir}>
      <div className="card rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-lg font-bold flex items-center gap-2">
            <Pencil size={18} className="text-sky-500" /> {t('list.editTitle')}
          </h3>
          <button type="button" onClick={onClose} className="muted hover:text-rose-500 text-sm">إغلاق</button>
        </div>
        {order.updatedAt && <p className="text-xs text-violet-600 dark:text-violet-300">{orderEditStamp(order, lang)}</p>}
        <form onSubmit={submit} className="space-y-3">
          <label className="block text-sm space-y-1">
            <span className="muted">الاسم</span>
            <input className="w-full field rounded-xl p-3" value={form.patientName} onChange={(e) => set('patientName', e.target.value)} />
          </label>
          <div className="grid grid-cols-2 gap-2">
            {PERSON_TYPES.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => set('personType', p.id)}
                className={`rounded-xl py-2 text-sm border ${form.personType === p.id ? 'bg-emerald-600 border-emerald-500 text-white font-bold' : 'card-2'}`}
              >
                {p.name}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-sm space-y-1">
              <span className="muted">القسم</span>
              <select className="w-full field rounded-xl p-2" value={form.department} onChange={(e) => set('department', e.target.value)}>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </label>
            <label className="block text-sm space-y-1">
              <span className="muted">الغرفة</span>
              <select className="w-full field rounded-xl p-2" value={form.room} onChange={(e) => set('room', e.target.value)}>
                {(dept?.rooms || [form.room]).map((n) => (
                  <option key={n} value={n}>غرفة {n}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[1, 2, 3, 4].map((n) => (
              <button key={n} type="button" onClick={() => set('bed', String(n))} className={`rounded-xl py-2 text-sm border ${String(form.bed) === String(n) ? 'bg-emerald-600 border-emerald-500 text-white font-bold' : 'card-2'}`}>
                {bedLabel(n)}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-sm space-y-1">
              <span className="muted">اليوم</span>
              <select className="w-full field rounded-xl p-2" value={form.day} onChange={(e) => set('day', e.target.value)}>
                {WEEK_DAYS.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </label>
            <label className="block text-sm space-y-1">
              <span className="muted">وقت الوجبة</span>
              <select className="w-full field rounded-xl p-2" value={form.mealTime} onChange={(e) => set('mealTime', e.target.value)}>
                {MEAL_TIMES.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
            </label>
          </div>
          <label className="block text-sm space-y-1">
            <span className="muted">نوع الوجبة</span>
            <select className="w-full field rounded-xl p-2" value={form.mealType} onChange={(e) => set('mealType', e.target.value)}>
              {MEAL_TYPES.map((id) => (
                <option key={id} value={id}>{id === 'main' ? 'أساسية' : id === 'optional' ? 'اختيارية' : 'مخصصة'}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm space-y-1">
            <span className="muted">الوجبة</span>
            <input className="w-full field rounded-xl p-3" value={form.mainMeal} onChange={(e) => set('mainMeal', e.target.value)} />
          </label>
          <label className="block text-sm space-y-1">
            <span className="muted">إضافات (افصل بينها بفاصلة)</span>
            <input className="w-full field rounded-xl p-3" value={form.optionsText} onChange={(e) => set('optionsText', e.target.value)} placeholder="زبادي، عصير طازج" />
          </label>
          <label className="block text-sm space-y-1">
            <span className="muted">ملاحظات</span>
            <textarea className="w-full field rounded-xl p-3" rows={2} value={form.notes} onChange={(e) => set('notes', e.target.value)} />
          </label>
          {error && <div className="text-sm text-rose-500 bg-rose-500/10 border border-rose-500/20 rounded-xl p-3">{error}</div>}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="flex-1 py-3 rounded-xl card-2">إلغاء</button>
            <button disabled={busy} className="flex-1 py-3 rounded-xl bg-emerald-600 text-white font-bold disabled:opacity-60">
              {busy ? 'جارٍ الحفظ...' : 'حفظ التعديل'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function EditHistory({ order, onClose }) {
  const { dir, lang, t } = useLang()
  const [edits, setEdits] = useState(null)
  useEffect(() => {
    fetch('/api/orders?id=' + encodeURIComponent(order.id))
      .then((r) => r.json())
      .then((d) => setEdits(d.edits || []))
      .catch(() => setEdits([]))
  }, [order.id])
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 bg-black/40" dir={dir}>
      <div className="card rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-lg font-bold flex items-center gap-2">
            <History size={18} className="text-violet-500" /> {t('list.history')}
          </h3>
          <button type="button" onClick={onClose} className="muted hover:text-rose-500 text-sm">إغلاق</button>
        </div>
        <p className="text-sm">{order.patientName} — {personTypeName(order.personType)}</p>
        {order.updatedAt && <p className="text-xs text-violet-600 dark:text-violet-300">{orderEditStamp(order, lang)}</p>}
        {!edits && <p className="text-sm muted">جارٍ التحميل...</p>}
        {edits && edits.length === 0 && <p className="text-sm muted">لا يوجد تفصيل محفوظ لهذا التعديل.</p>}
        {edits && edits.map((e) => (
          <div key={e.id} className="rounded-xl card-2 p-3 space-y-1">
            <p className="text-sm font-bold text-violet-600 dark:text-violet-300">
              {e.editedByRole === 'specialist' ? `تعديل بواسطة الأخصائية ${e.editedByName}` : `تعديل بواسطة ${roleName(e.editedByRole)} ${e.editedByName}`}
            </p>
            <p className="text-xs muted">{fmtDate(e.editedAt)}</p>
            <ul className="text-sm space-y-0.5">
              {Object.entries(e.changes || {}).map(([k, v]) => (
                <li key={k}>
                  <span className="muted">{fieldChangeLabel(k, lang)}:</span>{' '}
                  {Array.isArray(v.from) || Array.isArray(v.to)
                    ? `${(v.from || []).join('، ') || '—'} ← ${(v.to || []).join('، ') || '—'}`
                    : `${v.from ?? '—'} ← ${v.to ?? '—'}`}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  )
}
