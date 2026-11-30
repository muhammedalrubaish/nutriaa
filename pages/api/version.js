// Note 10 (live updates): a tiny fingerprint of the data every screen shows. Clients poll it every few
// seconds while visible (lib/useLive.js) and reload only when it changes, so a new order, note,
// menu edit or order edit shows up on every open screen within seconds without a full refresh.
import { query } from '@/lib/db'
import { route } from '@/lib/api'

const VERSION_SQL = `select md5(concat_ws('|',
           (select count(*) from orders), (select max(created_at) from orders),
           (select max(updated_at) from orders),
           (select max(edited_at) from order_edits),
           (select count(*) from notes), (select max(created_at) from notes),
           (select count(*) from note_reads),
           (select max(updated_at) from menu),
           (select md5(value::text) from settings where key = 'menu_changes'),
           (select max(updated_at) from departments)
         )) as v`

// Pre-010 databases have neither orders.updated_at nor order_edits.
const VERSION_SQL_LEGACY = `select md5(concat_ws('|',
           (select count(*) from orders), (select max(created_at) from orders),
           (select count(*) from notes), (select max(created_at) from notes),
           (select count(*) from note_reads),
           (select max(updated_at) from menu),
           (select md5(value::text) from settings where key = 'menu_changes'),
           (select max(updated_at) from departments)
         )) as v`

export default route({
  GET: {
    handle: async (req, res) => {
      let rows
      try {
        rows = await query(VERSION_SQL)
      } catch (e) {
        if (e?.code !== '42703' && e?.code !== '42P01') throw e
        rows = await query(VERSION_SQL_LEGACY)
      }
      res.setHeader('Cache-Control', 'no-store')
      return res.status(200).json({ v: rows[0]?.v || '' })
    },
  },
})
