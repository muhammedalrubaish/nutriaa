import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import {
  displayExtraName,
  mergeExtraVariants,
  parseExtraInput,
  proposedSeedExtras,
  LIVE_OPTIONAL_LIBRARY_NAMES,
} from '@/lib/extrasCatalog'
import { OPTIONAL_ITEMS } from '@/lib/constants'
import { effectivePerms, PERMS, can } from '@/lib/roles'
import { translate } from '@/lib/i18n'

describe('extras name merge', () => {
  it('maps Orange to برتقال and splits mixed Arabic -English strings', () => {
    expect(parseExtraInput('Orange')).toEqual({ name_ar: 'برتقال', name_en: 'Orange' })
    expect(parseExtraInput('دجاج كاري مع الأرز + Orange')).toEqual({
      name_ar: 'دجاج كاري مع الأرز + برتقال',
      name_en: null,
    })
    expect(parseExtraInput('دجاج كاري مع الأرز + برتقال -Chicken curry with rice + Orange')).toEqual({
      name_ar: 'دجاج كاري مع الأرز + برتقال',
      name_en: 'Chicken curry with rice + Orange',
    })
    expect(parseExtraInput("كفته داوود باشا مع الأرز + موز-Daoud Pasha's kofta with rice + Banana")).toEqual({
      name_ar: 'كفته داوود باشا مع الأرز + موز',
      name_en: "Daoud Pasha's kofta with rice + Banana",
    })
  })

  it('merges the live optional-library variants into one row per Arabic name', () => {
    const merged = mergeExtraVariants(LIVE_OPTIONAL_LIBRARY_NAMES)
    const curry = merged.filter((r) => r.name_ar.startsWith('دجاج كاري'))
    expect(curry.map((r) => r.name_ar).sort()).toEqual([
      'دجاج كاري مع الأرز + برتقال',
      'دجاج كاري مع الأرز + تفاح سكري',
      'دجاج كاري مع الأرز + موز',
    ])
    expect(merged.find((r) => r.name_ar === 'دجاج كاري مع الأرز + برتقال').name_en)
      .toBe('Chicken curry with rice + Orange')
    expect(merged.find((r) => r.name_ar === 'لحم طاجن مع الأرز + برتقال').name_en)
      .toBe('Tagen meat with rice + Orange')
    expect(merged.find((r) => r.name_ar === 'كفته داوود باشا مع الأرز + موز').name_en)
      .toBe("Daoud Pasha's kofta with rice + Banana")
    expect(merged.some((r) => /Orange/i.test(r.name_ar))).toBe(false)
    expect(merged).toHaveLength(10)
  })

  it('shows name_en only when the UI language is English and a translation exists', () => {
    const item = { name_ar: 'زبادي', name_en: 'Yogurt' }
    expect(displayExtraName(item, 'ar')).toBe('زبادي')
    expect(displayExtraName(item, 'en')).toBe('Yogurt')
    expect(displayExtraName({ name_ar: 'دجاج كاري مع الأرز + موز', name_en: null }, 'en'))
      .toBe('دجاج كاري مع الأرز + موز')
  })

  it('proposed seed keeps every simple extra and does not invent English for untranslated combos', () => {
    const seed = proposedSeedExtras()
    for (const n of OPTIONAL_ITEMS) {
      expect(seed.some((r) => r.name_ar === n)).toBe(true)
    }
    expect(seed.find((r) => r.name_ar === 'جلي').name_en).toBe('Jelly')
    expect(seed.find((r) => r.name_ar === 'لبن').name_en).toBe('Laban')
    expect(seed.find((r) => r.name_ar === 'دجاج كاري مع الأرز + موز').name_en).toBeNull()
    expect(seed).toHaveLength(20)
  })
})

describe('manage_extras permission', () => {
  it('is on by default for specialist and supervisor, not for a distributor', () => {
    expect(effectivePerms('specialist')).toContain(PERMS.MANAGE_EXTRAS)
    expect(effectivePerms('supervisor')).toContain(PERMS.MANAGE_EXTRAS)
    expect(effectivePerms('manager')).toContain(PERMS.MANAGE_EXTRAS)
    expect(effectivePerms('distributor')).not.toContain(PERMS.MANAGE_EXTRAS)
    expect(can('specialist', PERMS.MANAGE_EXTRAS)).toBe(true)
    expect(can('distributor', PERMS.MANAGE_EXTRAS)).toBe(false)
  })
})

describe('print-bar meal-cards title', () => {
  it('translates «بطاقات الوجبات» and the list/export callers use the i18n key', () => {
    expect(translate('ar', 'print.cardsTitle')).toBe('بطاقات الوجبات')
    expect(translate('en', 'print.cardsTitle')).toBe('Meal cards')
    expect(translate('en', 'print.cardTitle')).toBe('Meal card')
    const list = readFileSync(new URL('../pages/list.js', import.meta.url), 'utf8')
    const exp = readFileSync(new URL('../lib/export.js', import.meta.url), 'utf8')
    expect(list).toMatch(/t\('print\.cardsTitle'\)/)
    expect(exp).toMatch(/translate\(readStoredLang\(\), 'print\.cardsTitle'\)/)
    expect(exp).toMatch(/translate\(readStoredLang\(\), 'print\.cardTitle'\)/)
    expect(list).not.toMatch(/\['بطاقات الوجبات'/)
  })
})
