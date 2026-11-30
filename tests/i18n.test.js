import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { applyLangToDocument, DICT, LANG_KEY, readStoredLang, translate } from '@/lib/i18n'

describe('language toggle', () => {
  it('has an English string for every Arabic key', () => {
    for (const [key, row] of Object.entries(DICT)) {
      expect(row.ar, key).toBeTruthy()
      expect(row.en, key).toBeTruthy()
      expect(row.en, key).not.toBe(row.ar)
    }
  })

  it('translates and persists English vs Arabic, including dir', () => {
    expect(translate('en', 'nav.orders')).toBe('New order')
    expect(translate('ar', 'nav.orders')).toBe('إدخال طلب')
    const ls = {}
    globalThis.localStorage = {
      getItem: (k) => ls[k] ?? null,
      setItem: (k, v) => { ls[k] = String(v) },
    }
    expect(readStoredLang()).toBe('ar')
    ls[LANG_KEY] = 'en'
    expect(readStoredLang()).toBe('en')
    const el = { lang: 'ar', dir: 'rtl' }
    globalThis.document = { documentElement: el }
    applyLangToDocument('en')
    expect(el.lang).toBe('en')
    expect(el.dir).toBe('ltr')
    applyLangToDocument('ar')
    expect(el.lang).toBe('ar')
    expect(el.dir).toBe('rtl')
  })

  it('keeps lang and dir out of the blocking theme script, and applies them in useEffect', () => {
    const src = readFileSync(new URL('../pages/_document.js', import.meta.url), 'utf8')
    const provider = readFileSync(new URL('../components/LangProvider.js', import.meta.url), 'utf8')
    expect(src).toMatch(/localStorage\.getItem\('theme'\)/)
    expect(src).not.toMatch(/ui-lang/)
    expect(src).not.toMatch(/r\.dir\s*=/)
    expect(src).not.toMatch(/r\.lang\s*=/)
    expect(provider).toMatch(/useEffect/)
    expect(provider).toMatch(/applyLangToDocument\(lang\)/)
  })

  it('shows the toggle on login (for foreign distributors) and in the nav', () => {
    const login = readFileSync(new URL('../pages/login.js', import.meta.url), 'utf8')
    const nav = readFileSync(new URL('../components/Nav.js', import.meta.url), 'utf8')
    expect(login).toMatch(/LangToggle/)
    expect(nav).toMatch(/LangToggle/)
  })
})
