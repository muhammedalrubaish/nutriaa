// Extras catalog helpers: normalize names, merge Arabic/English variants, pick a display label.
// Used by the order form, the admin page, order-save upserts, and the seed migration.
import { OPTIONAL_ITEMS } from './constants'

const FRUIT_EN_TO_AR = {
  orange: 'برتقال',
  banana: 'موز',
  apple: 'تفاح',
  apples: 'تفاح',
  pear: 'كمثرى',
  grape: 'عنب',
  grapes: 'عنب',
}

const FRUIT_AR_TO_EN = {
  'برتقال': 'Orange',
  'موز': 'Banana',
  'تفاح': 'Apple',
  'كمثرى': 'Pear',
  'عنب': 'Grapes',
}

/** Simple extras (hardcoded OPTIONAL_ITEMS plus names already used on orders). */
export const SIMPLE_EXTRA_PAIRS = [
  { name_ar: 'عصير طازج', name_en: 'Fresh juice' },
  { name_ar: 'فاكهة', name_en: 'Fruit' },
  { name_ar: 'زبادي', name_en: 'Yogurt' },
  { name_ar: 'حلى', name_en: 'Dessert' },
  { name_ar: 'شاي / قهوة', name_en: 'Tea / coffee' },
  { name_ar: 'ماء', name_en: 'Water' },
  { name_ar: 'سلطة', name_en: 'Salad' },
  { name_ar: 'شوربة', name_en: 'Soup' },
  { name_ar: 'جلي', name_en: 'Jelly' },
  { name_ar: 'لبن', name_en: 'Laban' },
]

const KNOWN_EN = Object.fromEntries([
  ...SIMPLE_EXTRA_PAIRS.map((p) => [normKey(p.name_ar), p.name_en]),
  ...Object.entries(FRUIT_AR_TO_EN).map(([ar, en]) => [normKey(ar), en]),
])

const KNOWN_AR_FROM_EN = Object.fromEntries([
  ...SIMPLE_EXTRA_PAIRS.map((p) => [p.name_en.toLowerCase(), p.name_ar]),
  ...Object.entries(FRUIT_EN_TO_AR),
])

/**
 * Live meal_library optional-category names (NAQLA, read-only, 2026-12-01).
 * These are the duplicates shown on the order-entry chip list today.
 */
export const LIVE_OPTIONAL_LIBRARY_NAMES = [
  'دجاج كاري مع الأرز + Orange',
  'دجاج كاري مع الأرز + برتقال',
  'دجاج كاري مع الأرز + برتقال -Chicken curry with rice + Orange',
  'دجاج كاري مع الأرز + تفاح سكري',
  'دجاج كاري مع الأرز + موز',
  'كفته داوود باشا مع الأرز + موز',
  "كفته داوود باشا مع الأرز + موز-Daoud Pasha's kofta with rice + Banana",
  'لحم طاجن مع الأرز + Orange',
  'لحم طاجن مع الأرز + برتقال',
  'لحم طاجن مع الأرز + برتقال-Tagen meat with rice + Orange',
  'لحم طاجن مع الأرز + تفاح-Tagen meat with rice + Apple',
  'مكرونه باشاميل مع كراة الدجاج + برتقال',
  'مكرونه باشاميل مع كراة الدجاج + تفاح -Bachamel pasta with chicken balls + Apples',
  'مكرونه باشاميل مع كراة الدجاج + تفاح سكري',
  'مكرونه باشاميل مع كراة الدجاج + موز',
  'مكرونه باشاميل مع كراة الدجاج + موز -Bachamel pasta with chicken balls + Banana',
]

/** Distinct values actually stored in orders.options (NAQLA, read-only, 2026-12-01). */
export const LIVE_ORDER_OPTION_NAMES = ['جلي', 'زبادي', 'لبن']

function hasArabic(s) {
  return /[\u0600-\u06FF]/.test(s || '')
}

function hasLatin(s) {
  return /[A-Za-z]/.test(s || '')
}

/** Collapse whitespace and normalize slash spacing; map an English fruit after «+». */
export function cleanNameAr(input) {
  let s = String(input || '').trim()
  if (!s) return ''
  s = s.replace(/\s+/g, ' ')
  s = s.replace(/\s*\/\s*/g, ' / ')
  s = s.replace(/\s*\+\s*/g, ' + ')
  s = s.replace(/\+\s*([A-Za-z][A-Za-z']*)\b/g, (all, en) => {
    const ar = FRUIT_EN_TO_AR[en.toLowerCase()]
    return ar ? `+ ${ar}` : all
  })
  s = s.replace(/[-–—]\s*$/g, '').trim()
  return s
}

function normKey(s) {
  return cleanNameAr(s).toLowerCase()
}

/** Unique-index key: lowercased, trimmed, collapsed spaces. Matches the SQL name_ar_norm. */
export function normalizeNameAr(s) {
  return normKey(s)
}

function knownArFromEn(s) {
  const k = String(s || '').trim().toLowerCase()
  if (!k) return ''
  if (KNOWN_AR_FROM_EN[k]) return KNOWN_AR_FROM_EN[k]
  const fruit = FRUIT_EN_TO_AR[k]
  return fruit || ''
}

function mapEnglishFruit(s) {
  return String(s || '').replace(/\+\s*([A-Za-z][A-Za-z']*)\b/g, (all, en) => {
    const ar = FRUIT_EN_TO_AR[en.toLowerCase()]
    return ar ? `+ ${ar}` : all
  })
}

/**
 * Split a raw extras string into Arabic / English parts.
 * Handles «عربي -English», «عربي-English», «عربي English», and «عربي + Orange».
 * English fruit words after «+» are mapped to Arabic on the Arabic side only,
 * so «دجاج كاري مع الأرز + Orange» merges with «… + برتقال».
 */
export function parseExtraInput(raw) {
  const s = String(raw || '').trim()
  if (!s) return null

  const wholeEn = knownArFromEn(s)
  if (wholeEn && !hasArabic(s)) {
    return { name_ar: wholeEn, name_en: KNOWN_EN[normKey(wholeEn)] || s }
  }

  let m = s.match(/^(.+?)\s*[-–—]\s*([A-Za-z].*)$/)
  if (m && hasArabic(m[1])) {
    return finish(mapEnglishFruit(m[1]), m[2])
  }

  // «عربي + Orange» (English fruit only, no dish translation) — do not treat
  // the fruit word as name_en, or it would not merge with the Arabic form.
  m = s.match(/^(.+)\+\s*([A-Za-z][A-Za-z']*)\s*$/)
  if (m && hasArabic(m[1]) && FRUIT_EN_TO_AR[m[2].toLowerCase()]) {
    return finish(`${m[1].replace(/\s+$/, '')}+ ${FRUIT_EN_TO_AR[m[2].toLowerCase()]}`, null)
  }

  m = s.match(/^(.+?)\s{1,}([A-Za-z].*)$/)
  if (m && hasArabic(m[1]) && hasLatin(m[2])) {
    return finish(mapEnglishFruit(m[1]), m[2])
  }

  return finish(s, null)
}

function finish(arRaw, enRaw) {
  const name_ar = cleanNameAr(arRaw)
  if (!name_ar) return null
  let name_en = enRaw ? String(enRaw).trim().replace(/\s+/g, ' ') : ''
  if (!name_en) name_en = KNOWN_EN[normKey(name_ar)] || ''
  return { name_ar, name_en: name_en || null }
}

/** Merge variant strings into de-duplicated {name_ar, name_en} rows, Arabic-sorted. */
export function mergeExtraVariants(rawNames = []) {
  const map = new Map()
  for (const raw of rawNames) {
    const parsed = parseExtraInput(raw)
    if (!parsed) continue
    const k = normalizeNameAr(parsed.name_ar)
    if (!k) continue
    const cur = map.get(k)
    if (!cur) {
      map.set(k, { name_ar: parsed.name_ar, name_en: parsed.name_en || null })
    } else if (!cur.name_en && parsed.name_en) {
      cur.name_en = parsed.name_en
    }
  }
  return [...map.values()].sort((a, b) => a.name_ar.localeCompare(b.name_ar, 'ar'))
}

/**
 * Seed rows for extras_catalog: hardcoded simple extras, live optional library
 * variants (merged), and distinct extras already stored on orders. Does not
 * rewrite orders.options.
 */
export function proposedSeedExtras() {
  return mergeExtraVariants([
    ...OPTIONAL_ITEMS,
    ...LIVE_OPTIONAL_LIBRARY_NAMES,
    ...LIVE_ORDER_OPTION_NAMES,
  ])
}

/** Label for the current UI language. English only when name_en is present. */
export function displayExtraName(item, lang) {
  if (!item) return ''
  if (lang === 'en' && item.name_en) return item.name_en
  return item.name_ar || ''
}

export function extrasFromNames(names) {
  return mergeExtraVariants(names)
}
