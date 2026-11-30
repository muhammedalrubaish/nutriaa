// Fixed lookup lists. Departments are NOT here any more: they live in the
// `departments` table and are read through /api/departments (see lib/useDepartments.js).

export const APP_TITLE = 'قسم خدمات التغذية'
export const APP_SUBTITLE = 'مستشفى الولادة والأطفال ببريدة'

// Shown at the bottom of every page and every printed sheet. Fixed wording (Abdullah's rule), fixed year.
export const COPYRIGHT = '© 2026 جميع الحقوق محفوظة — تصميم وتطوير عبدالله الربيش، أخصائي تغذية'
export const IP_NOTE =
  'النظام — فكرةً وتصميماً وبرمجةً وهويةً — عمل فكري أصيل من تصميم وتطوير عبدالله الربيش، أخصائي تغذية، وجميع حقوق الملكية الفكرية فيه محفوظة له.'

// Card labels for the printed meal cards (note 2).
export const PERSON_CARD_LABEL = { patient: 'PATIENT', companion: 'MORAFEQ' }

export const BED_LABELS = ['A', 'B', 'C', 'D']

export const PERSON_TYPES = [
  { id: 'patient', name: 'مريض', nameEn: 'Patient' },
  { id: 'companion', name: 'مرافق', nameEn: 'Companion' },
]

export const MEAL_TIMES = [
  { id: 'breakfast', name: 'فطور', nameEn: 'Breakfast' },
  { id: 'lunch', name: 'غداء', nameEn: 'Lunch' },
  { id: 'dinner', name: 'عشاء', nameEn: 'Dinner' },
]
export const MEAL_TIME_BY_ID = Object.fromEntries(MEAL_TIMES.map((m) => [m.id, m]))

export const MAIN_MEALS = ['وجبة عادية', 'وجبة دايت', 'وجبة مرضى السكري', 'وجبة مرضى الضغط', 'وجبة سائلة', 'وجبة لينة']

export const OPTIONAL_ITEMS = ['عصير طازج', 'فاكهة', 'زبادي', 'حلى', 'شاي / قهوة', 'ماء', 'سلطة', 'شوربة']

export const WEEK_DAYS = [
  { id: 'sun', name: 'الأحد', nameEn: 'Sunday' },
  { id: 'mon', name: 'الإثنين', nameEn: 'Monday' },
  { id: 'tue', name: 'الثلاثاء', nameEn: 'Tuesday' },
  { id: 'wed', name: 'الأربعاء', nameEn: 'Wednesday' },
  { id: 'thu', name: 'الخميس', nameEn: 'Thursday' },
  { id: 'fri', name: 'الجمعة', nameEn: 'Friday' },
  { id: 'sat', name: 'السبت', nameEn: 'Saturday' },
]
export const DAY_BY_ID = Object.fromEntries(WEEK_DAYS.map((d) => [d.id, d]))

export const MEAL_TYPES = ['main', 'optional', 'custom']

export const personTypeName = (id) => PERSON_TYPES.find((p) => p.id === id)?.name || id
export const bedLabel = (bed) => BED_LABELS[Number(bed) - 1] || bed

export function labelOf(item, lang = 'ar') {
  if (!item) return ''
  return lang === 'en' ? (item.nameEn || item.name) : item.name
}
