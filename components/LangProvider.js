import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { LANGS, applyLangToDocument, readStoredLang, translate, LANG_KEY } from '@/lib/i18n'
import { storageSet } from '@/lib/safeBrowser'

const LangContext = createContext({
  lang: 'ar',
  dir: 'rtl',
  t: (key) => translate('ar', key),
  setLang: () => {},
})

export function LangProvider({ children }) {
  // Always start as Arabic so the first client render matches SSR (<Html lang="ar" dir="rtl">).
  const [lang, setLangState] = useState('ar')

  useEffect(() => {
    try {
      setLangState(readStoredLang())
    } catch {
      setLangState('ar')
    }
  }, [])

  // lang/dir are applied only after mount, never in the blocking document script.
  useEffect(() => {
    try {
      applyLangToDocument(lang)
    } catch { /* ignore */ }
  }, [lang])

  const setLang = (next) => {
    const id = next === 'en' ? 'en' : 'ar'
    storageSet('local', LANG_KEY, id)
    setLangState(id)
  }
  const value = useMemo(() => {
    const meta = LANGS[lang] || LANGS.ar
    return { lang, dir: meta.dir, t: (key) => translate(lang, key), setLang }
  }, [lang])
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>
}

export function useLang() {
  return useContext(LangContext)
}
