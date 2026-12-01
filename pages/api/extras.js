// Extras catalog behind the order-entry chip list and the admin page.
import { route, str } from '@/lib/api'
import { PERMS } from '@/lib/roles'
import { addExtraToCatalog, deactivateExtra, listActiveExtras } from '@/lib/repo'

const MISSING = 'لم يُطبَّق تحديث كتالوج الإضافات على قاعدة البيانات بعد'

function missing(e) {
  return e?.status === 503 || e?.code === '42P01' || e?.code === '42703'
}

export default route({
  GET: {
    perm: PERMS.CREATE_ORDERS,
    handle: async (req, res) => {
      const extras = await listActiveExtras()
      return res.status(200).json({ extras })
    },
  },
  POST: {
    perm: PERMS.MANAGE_EXTRAS,
    handle: async (req, res, user) => {
      try {
        const item = await addExtraToCatalog({
          nameAr: str(req.body?.nameAr ?? req.body?.name_ar, 200),
          nameEn: str(req.body?.nameEn ?? req.body?.name_en, 200),
        }, user)
        if (!item) return res.status(400).json({ error: 'اكتب اسم الإضافة بالعربية' })
        return res.status(201).json({ extra: item })
      } catch (e) {
        if (missing(e)) return res.status(503).json({ error: MISSING })
        throw e
      }
    },
  },
  DELETE: {
    perm: PERMS.MANAGE_EXTRAS,
    handle: async (req, res) => {
      const id = String(req.query.id || req.body?.id || '')
      if (!id) return res.status(400).json({ error: 'المعرّف مطلوب' })
      try {
        const ok = await deactivateExtra(id)
        if (!ok) return res.status(404).json({ error: 'الإضافة غير موجودة' })
        return res.status(200).json({ ok: true })
      } catch (e) {
        if (missing(e)) return res.status(503).json({ error: MISSING })
        throw e
      }
    },
  },
})
