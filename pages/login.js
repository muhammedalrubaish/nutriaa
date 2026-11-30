import { useState } from 'react'
import Head from 'next/head'
import { useRouter } from 'next/router'
import { motion } from 'framer-motion'
import { LogIn } from 'lucide-react'
import ThemeToggle from '@/components/ThemeToggle'
import LangToggle from '@/components/LangToggle'
import { useLang } from '@/components/LangProvider'
import { homeFor } from '@/lib/roles'
import { APP_SUBTITLE, APP_TITLE } from '@/lib/constants'

export default function Login() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const router = useRouter()
  const { dir, t } = useLang()

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const r = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      })
      const d = await r.json()
      if (r.ok) router.replace(homeFor(d.user))
      else setError(d.error || t('login.error'))
    } catch {
      setError(t('login.network'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen app-bg flex items-center justify-center p-6" dir={dir}>
      <Head>
        <title>{t('login.title')} | {APP_TITLE}</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      <div className="absolute top-4 inset-x-4 flex items-center justify-between">
        <LangToggle className="hover:bg-black/5 dark:hover:bg-white/10" />
        <ThemeToggle />
      </div>
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-8">
          <img
            src="/qhc-logo.jpeg"
            alt="تجمع القصيم الصحي"
            className="w-24 h-24 rounded-2xl object-cover shadow-xl shadow-black/30 mb-4"
          />
          <h1 className="text-2xl font-bold">{APP_TITLE}</h1>
          <p className="text-sm muted mt-1">{APP_SUBTITLE}</p>
        </div>
        <form onSubmit={submit} className="card rounded-3xl p-7 space-y-5 backdrop-blur-xl">
          <div className="space-y-2">
            <label className="text-sm muted">{t('login.username')}</label>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full field rounded-xl p-3 transition-colors"
              placeholder={t('login.username')}
              autoComplete="username"
              autoFocus
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm muted">{t('login.password')}</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full field rounded-xl p-3 transition-colors"
              placeholder="••••••••"
              autoComplete="current-password"
            />
          </div>
          {error && (
            <div className="text-sm text-rose-500 bg-rose-500/10 border border-rose-500/20 rounded-xl p-3 text-center">{error}</div>
          )}
          <button
            disabled={loading}
            className="w-full py-3.5 rounded-xl font-bold flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white transition-colors disabled:opacity-60"
          >
            {loading ? (
              <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                <LogIn size={18} /> {t('login.submit')}
              </>
            )}
          </button>
        </form>
      </motion.div>
    </div>
  )
}
