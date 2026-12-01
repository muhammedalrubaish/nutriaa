// Admin page: add or deactivate extras in the order-entry catalog.
import { useEffect, useState } from 'react'
import Head from 'next/head'
import { Plus, Trash2, Apple } from 'lucide-react'
import Nav from '@/components/Nav'
import Spinner from '@/components/Spinner'
import { Alert, PageHeader, TextField } from '@/components/forms'
import { useAuth } from '@/lib/useAuth'
import { PERMS } from '@/lib/roles'
import { APP_TITLE } from '@/lib/constants'
import { useLang } from '@/components/LangProvider'
import { displayExtraName } from '@/lib/extrasCatalog'

async function send(method, body, id) {
  const url = id ? '/api/extras?id=' + encodeURIComponent(id) : '/api/extras'
  const r = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  const d = await r.json().catch(() => ({}))
  return { ok: r.ok, status: r.status, ...d }
}

export default function ExtrasAdmin() {
  const { user, loading } = useAuth({ requirePerm: PERMS.MANAGE_EXTRAS })
  const { lang, t } = useLang()
  const [list, setList] = useState([])
  const [nameAr, setNameAr] = useState('')
  const [nameEn, setNameEn] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [busy, setBusy] = useState(false)

  const load = () =>
    fetch('/api/extras')
      .then((r) => r.json())
      .then((d) => setList(d.extras || []))
      .catch(() => {})

  useEffect(() => {
    if (user) load()
  }, [user])

  if (loading || !user) return <Spinner />

  const flash = (msg) => {
    setError('')
    setSuccess(msg)
    setTimeout(() => setSuccess(''), 2500)
  }

  const add = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const d = await send('POST', { nameAr, nameEn })
      if (d.ok) {
        flash(t('extras.added'))
        setNameAr('')
        setNameEn('')
        load()
      } else setError(d.error || t('extras.addError'))
    } catch {
      setError(t('extras.network'))
    } finally {
      setBusy(false)
    }
  }

  const remove = async (item) => {
    const label = displayExtraName(item, lang)
    if (!confirm(t('extras.confirmDeactivate').replace('{name}', label))) return
    setError('')
    setBusy(true)
    try {
      const d = await send('DELETE', null, item.id)
      if (d.ok) {
        flash(t('extras.deleted'))
        load()
      } else setError(d.error || t('extras.deleteError'))
    } catch {
      setError(t('extras.network'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen app-bg">
      <Head>
        <title>{t('extras.title')} | {APP_TITLE}</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      <Nav user={user} />
      <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 pb-8 space-y-6">
        <PageHeader icon={Apple} title={t('extras.title')} subtitle={t('extras.subtitle')} />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={add} className="card rounded-3xl p-6 space-y-4 h-fit">
            <h3 className="font-bold flex items-center gap-2">
              <Plus size={18} /> {t('extras.add')}
            </h3>
            <TextField label={t('extras.nameAr')} value={nameAr} onChange={setNameAr} required />
            <TextField label={t('extras.nameEn')} value={nameEn} onChange={setNameEn} />
            <Alert>{error}</Alert>
            <Alert kind="success">{success}</Alert>
            <button
              disabled={busy}
              className="w-full py-3 rounded-xl font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors disabled:opacity-60"
            >
              {t('extras.add')}
            </button>
          </form>
          <div className="card rounded-3xl p-6">
            <h3 className="font-bold mb-4">{t('extras.list')} ({list.length})</h3>
            <div className="space-y-2">
              {list.length === 0 && <p className="text-sm muted">{t('extras.empty')}</p>}
              {list.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-2 p-3 card-2 rounded-xl">
                  <div className="min-w-0 leading-tight">
                    <p className="text-sm font-medium truncate">{item.name_ar}</p>
                    {item.name_en && <p className="text-xs muted truncate">{item.name_en}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => remove(item)}
                    disabled={busy || String(item.id || '').startsWith('fallback_')}
                    className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-rose-500/15 text-rose-400 transition-colors disabled:opacity-40"
                    title={t('extras.deactivate')}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
