import { roleName } from './roles'
import { fmtDate } from './format'

/** Visible stamp for a saved-order edit, clearly naming the specialist (or other editor) and when. */
export function orderEditStamp(order, lang = 'ar') {
  if (!order?.updatedAt) return ''
  const name = order.updatedByName || order.updatedBy || ''
  const when = fmtDate(order.updatedAt)
  if (lang === 'en') {
    if (order.updatedByRole === 'specialist') return `Edited by the specialist ${name} — ${when}`
    return `Edited by ${roleName(order.updatedByRole)} ${name} — ${when}`.replace(/\s+/g, ' ').trim()
  }
  if (order.updatedByRole === 'specialist') return `تعديل بواسطة الأخصائية ${name} — ${when}`
  return `تعديل بواسطة ${roleName(order.updatedByRole)} ${name} — ${when}`
}

export function fieldChangeLabel(key, lang = 'ar') {
  const ar = {
    department: 'القسم', room: 'الغرفة', bed: 'السرير', patientName: 'الاسم',
    personType: 'النوع', day: 'اليوم', mealTime: 'وقت الوجبة', mainMeal: 'الوجبة',
    mealType: 'نوع الوجبة', options: 'الإضافات', notes: 'الملاحظات',
  }
  const en = {
    department: 'Department', room: 'Room', bed: 'Bed', patientName: 'Name',
    personType: 'Type', day: 'Day', mealTime: 'Meal time', mainMeal: 'Meal',
    mealType: 'Meal type', options: 'Extras', notes: 'Notes',
  }
  return (lang === 'en' ? en : ar)[key] || key
}
