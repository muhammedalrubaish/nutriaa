/** @vitest-environment jsdom */
import { describe, it, expect, beforeEach } from 'vitest'
import { LANG_KEY } from '@/lib/i18n'
import { openPrintView } from '@/lib/printView'

describe('print overlay chrome', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    document.documentElement.lang = 'ar'
    document.documentElement.dir = 'rtl'
    window.localStorage.clear()
  })

  it('labels Print / Back in English and follows LTR when ui-lang is en', () => {
    window.localStorage.setItem(LANG_KEY, 'en')
    const close = openPrintView({ title: 'Card', pages: ['<section class="a4"></section>'] })
    const root = document.getElementById('pv-root') || document.querySelector('[id], .pv-bar')?.parentElement
    const bar = document.querySelector('.pv-bar')
    expect(bar).toBeTruthy()
    expect(document.querySelector('.pv-print')?.textContent).toBe('Print')
    expect(document.querySelector('.pv-close')?.textContent).toBe('Back')
    expect(bar.closest('[dir]')?.getAttribute('dir')).toBe('ltr')
    close?.()
  })

  it('keeps Arabic labels and RTL by default', () => {
    const close = openPrintView({ title: 'بطاقة', pages: ['<section class="a4"></section>'] })
    expect(document.querySelector('.pv-print')?.textContent).toBe('طباعة')
    expect(document.querySelector('.pv-close')?.textContent).toBe('رجوع')
    expect(document.querySelector('.pv-bar')?.closest('[dir]')?.getAttribute('dir')).toBe('rtl')
    close?.()
  })
})
