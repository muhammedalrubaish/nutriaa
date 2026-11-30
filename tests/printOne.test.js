import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { cardPages, CARDS_CSS, CARDS_PER_PAGE } from '@/lib/report/cards'
import { printSheetCss } from '@/lib/printView'

const order = (over = {}) => ({
  id: 'o_1', department: 'ob1', room: '130', bed: 2, patientName: 'نورة',
  personType: 'patient', day: 'wed', mealTime: 'lunch', mainMeal: 'كبسة', mealType: 'main',
  options: [], notes: '', ...over,
})
const DEPTS = { ob1: { name: 'قسم الولادة ١', sortOrder: 1 } }

describe('print a single patient or companion card', () => {
  it('puts one card alone on an A4 page (7 blanks), never splitting it', () => {
    const pages = cardPages([order()], DEPTS)
    expect(pages).toHaveLength(1)
    expect(pages[0]).toMatch(/class="a4"/)
    const real = pages[0].match(/class="mcard"/g) || []
    const blanks = pages[0].match(/class="mcard blank"/g) || []
    expect(real).toHaveLength(1)
    expect(blanks).toHaveLength(CARDS_PER_PAGE - 1)
    expect(pages[0]).toContain('نورة')
    expect(pages[0]).toContain('PATIENT')
    expect(CARDS_CSS).toMatch(/break-inside:\s*avoid/)
    expect(CARDS_CSS).toMatch(/page-break-inside:\s*avoid/)
  })

  it('prints a companion card the same way, alone on the sheet', () => {
    const pages = cardPages([order({ personType: 'companion', patientName: 'أحمد' })], DEPTS)
    expect(pages[0]).toContain('MORAFEQ')
    expect(pages[0]).toContain('أحمد')
    expect((pages[0].match(/class="mcard blank"/g) || []).length).toBe(7)
  })

  it('uses the same-page print view (no new tab) and A4 rules identical from a mobile viewport', () => {
    const printView = readFileSync(new URL('../lib/printView.js', import.meta.url), 'utf8')
    const exp = readFileSync(new URL('../lib/export.js', import.meta.url), 'utf8')
    expect(printView).not.toMatch(/window\.open\s*\(/)
    expect(printView).not.toMatch(/target="_blank"/)
    expect(exp).toMatch(/export function printOneOrderCard/)
    expect(exp).toMatch(/printOrderCards\(\[order\]/)
    const list = readFileSync(new URL('../pages/list.js', import.meta.url), 'utf8')
    expect(list).toMatch(/printOneOrderCard/)

    // Printed sheets are specified in millimetres (A4 / the 192×242mm base), never vw/vh,
    // so a 390px phone viewport does not change the printed size.
    const chrome = printSheetCss({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36', vendor: 'Google Inc.' })
    expect(chrome).toMatch(/210mm/)
    expect(chrome).not.toMatch(/vw|vh/)
    const safariPhone = printSheetCss({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' })
    expect(safariPhone).toBe('') // uses the base 192×242mm sheet in printView, not a viewport unit
    expect(printView).toMatch(/192mm|210mm/)
    expect(printView).not.toMatch(/width:\s*\d+vw/)
    expect(CARDS_CSS).toMatch(/mm/)
    expect(CARDS_CSS).not.toMatch(/vw|vh/)
    if (typeof globalThis.window === 'undefined') globalThis.window = {}
    globalThis.window.innerWidth = 390
    globalThis.window.innerHeight = 844
    const afterViewport = printSheetCss({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' })
    expect(afterViewport).toBe(safariPhone)
  })
})
