import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { LANGS, applyLangToDocument, readStoredLang, translate, LANG_KEY } from '@/lib/i18n'

const LangContext = createContext({
  lang: 'ar',
  dir: 'rtl',
  t: (key) => translate('ar', key),
  setLang: () => {},
})

export function LangProvider({ children }) {
  const [lang, setLangState] = useState('ar')
  useEffect(() => {
    const next = readStoredLang()
    setLangState(next)
    applyLangToDocument(next)
  }, [])
  const setLang = (next) => {
    const id = next === 'en' ? 'en' : 'ar'
    try {
      localStorage.setItem(LANG_KEY, id)
    } catch { /* ignore quota / private mode */ }
    setLangState(id)
    applyLangToDocument(id)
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
