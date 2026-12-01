// Arabic (default, RTL) / English (LTR) UI language. Official title, subtitle, copyright
// and the legal «عن النظام» wording stay in Arabic (Abdullah's fixed wording).
import { storageGet } from './safeBrowser'

export const LANG_KEY = 'ui-lang'
export const LANGS = {
  ar: { id: 'ar', dir: 'rtl', locale: 'ar', label: 'العربية', short: 'عربي' },
  en: { id: 'en', dir: 'ltr', locale: 'en', label: 'English', short: 'EN' },
}

export function readStoredLang() {
  try {
    const v = storageGet('local', LANG_KEY)
    return v === 'en' ? 'en' : 'ar'
  } catch {
    return 'ar'
  }
}

export function applyLangToDocument(lang) {
  try {
    const meta = LANGS[lang] || LANGS.ar
    if (typeof document === 'undefined' || !document.documentElement) return
    const r = document.documentElement
    r.lang = meta.id
    r.dir = meta.dir
  } catch { /* ignore */ }
}

const DICT = {
  'nav.dashboard': { ar: 'المؤشرات', en: 'Dashboard' },
  'nav.orders': { ar: 'إدخال طلب', en: 'New order' },
  'nav.list': { ar: 'السجل', en: 'Log' },
  'nav.menu': { ar: 'القائمة', en: 'Menu' },
  'nav.import': { ar: 'استيراد', en: 'Import' },
  'nav.users': { ar: 'الموظفون', en: 'Staff' },
  'nav.departments': { ar: 'الأقسام', en: 'Departments' },
  'nav.extras': { ar: 'الإضافات', en: 'Extras' },
  'nav.about': { ar: 'عن النظام', en: 'About' },
  'nav.logout': { ar: 'تسجيل الخروج', en: 'Log out' },
  'nav.more': { ar: 'المزيد', en: 'More' },
  'nav.close': { ar: 'إغلاق', en: 'Close' },
  'lang.toggle': { ar: 'English', en: 'العربية' },
  'lang.switchTo': { ar: 'Switch to English', en: 'التبديل إلى العربية' },
  'footer.about': { ar: 'عن النظام', en: 'About' },
  'about.title': { ar: 'عن النظام', en: 'About the system' },
  'about.tagline': { ar: 'نظام إدارة طلبات وجبات المرضى والمرافقين', en: 'A system for managing patient and companion meal orders' },
  'about.what': { ar: 'ما هو النظام؟', en: 'What is the system?' },
  'about.whatBody': {
    ar: 'النظام يساعد قسم خدمات التغذية على إدخال طلبات وجبات المرضى والمرافقين، وطباعة بطاقات الوجبات، ومتابعة المؤشرات والتقارير وقائمة الوجبات الأسبوعية، مع تحديث لحظي وإشعارات للفريق.',
    en: 'The system helps the nutrition services department enter patient and companion meal orders, print meal cards, and follow indicators, reports and the weekly menu, with live updates and team notifications.',
  },
  'about.ip': { ar: 'الملكية الفكرية', en: 'Intellectual property' },
  'about.rights': { ar: 'الحقوق', en: 'Rights' },
  'about.back': { ar: 'رجوع', en: 'Back' },
  'print.print': { ar: 'طباعة', en: 'Print' },
  'print.back': { ar: 'رجوع', en: 'Back' },
  'print.preparing': { ar: 'جارٍ التجهيز…', en: 'Preparing…' },
  'print.pdfError': { ar: 'تعذّر إنشاء ملف PDF', en: 'Could not create the PDF file' },
  'print.cardsTitle': { ar: 'بطاقات الوجبات', en: 'Meal cards' },
  'print.cardTitle': { ar: 'بطاقة وجبة', en: 'Meal card' },
  'update.banner': { ar: 'يوجد تحديث جديد، سيتم التحديث تلقائيًا', en: 'A new update is available and will apply automatically' },

  'extras.title': { ar: 'إدارة الإضافات', en: 'Manage extras' },
  'extras.subtitle': { ar: 'إضافة وإيقاف العناصر التي تظهر في قائمة الإضافات عند إدخال الطلب', en: 'Add or deactivate items shown in the extras list on the order form' },
  'extras.add': { ar: 'إضافة', en: 'Add' },
  'extras.nameAr': { ar: 'الاسم بالعربية', en: 'Arabic name' },
  'extras.nameEn': { ar: 'الاسم بالإنجليزية (اختياري)', en: 'English name (optional)' },
  'extras.list': { ar: 'الإضافات', en: 'Extras' },
  'extras.empty': { ar: 'لا توجد إضافات بعد', en: 'No extras yet' },
  'extras.added': { ar: 'تمت إضافة الإضافة', en: 'Extra added' },
  'extras.deleted': { ar: 'تم إيقاف الإضافة', en: 'Extra deactivated' },
  'extras.deactivate': { ar: 'إيقاف', en: 'Deactivate' },
  'extras.confirmDeactivate': { ar: 'هل تريد إيقاف "{name}"؟', en: 'Deactivate "{name}"?' },
  'extras.addError': { ar: 'تعذّر إضافة الإضافة', en: 'Could not add the extra' },
  'extras.deleteError': { ar: 'تعذّر إيقاف الإضافة', en: 'Could not deactivate the extra' },
  'extras.network': { ar: 'خطأ في الاتصال بالشبكة', en: 'Network error' },

  'login.title': { ar: 'تسجيل الدخول', en: 'Sign in' },
  'login.username': { ar: 'اسم المستخدم', en: 'Username' },
  'login.password': { ar: 'كلمة المرور', en: 'Password' },
  'login.submit': { ar: 'دخول', en: 'Sign in' },
  'login.error': { ar: 'تعذّر تسجيل الدخول', en: 'Could not sign in' },
  'login.network': { ar: 'خطأ في الاتصال بالشبكة', en: 'Network error' },

  'orders.title': { ar: 'إدخال طلب وجبة', en: 'Enter a meal order' },
  'orders.subtitle': { ar: 'للمريض أو المرافق', en: 'For the patient or companion' },
  'orders.step1': { ar: 'الخطوة ١ — البيانات', en: 'Step 1 — Details' },
  'orders.step2': { ar: 'الخطوة ٢ — اختيار الوجبة', en: 'Step 2 — Choose the meal' },
  'orders.step3': { ar: 'الخطوة ٣ — حفظ', en: 'Step 3 — Save' },
  'orders.day': { ar: 'اليوم', en: 'Day' },
  'orders.name': { ar: 'الاسم', en: 'Name' },
  'orders.namePlaceholder': { ar: 'اكتب الاسم...', en: 'Enter the name…' },
  'orders.type': { ar: 'النوع', en: 'Type' },
  'orders.patient': { ar: 'مريض', en: 'Patient' },
  'orders.companion': { ar: 'مرافق', en: 'Companion' },
  'orders.department': { ar: 'القسم', en: 'Department' },
  'orders.room': { ar: 'رقم الغرفة', en: 'Room number' },
  'orders.pickRoom': { ar: 'اختر الغرفة', en: 'Choose a room' },
  'orders.pickDeptFirst': { ar: 'اختر القسم أولاً', en: 'Choose a department first' },
  'orders.roomN': { ar: 'غرفة', en: 'Room' },
  'orders.mealTime': { ar: 'وقت الوجبة', en: 'Meal time' },
  'orders.bed': { ar: 'السرير', en: 'Bed' },
  'orders.main': { ar: 'الوجبة الأساسية', en: 'Main meal' },
  'orders.optional': { ar: 'الوجبات الاختيارية', en: 'Optional meals' },
  'orders.optionalN': { ar: 'الوجبة الاختيارية', en: 'Optional meal' },
  'orders.noOptional': { ar: 'لا توجد وجبة اختيارية', en: 'No optional meal' },
  'orders.unspecified': { ar: 'غير محددة', en: 'Not set' },
  'orders.pickDayFirst': { ar: 'اختر اليوم أولاً', en: 'Choose the day first' },
  'orders.custom': { ar: 'وجبة مخصصة — اكتب من عندك', en: 'Custom meal — type it yourself' },
  'orders.customPlaceholder': { ar: 'اكتب اسم الوجبة...', en: 'Type the meal name…' },
  'orders.extras': { ar: 'إضافات (اختياري)', en: 'Extras (optional)' },
  'orders.extrasHint': {
    ar: 'إذا سبق واختار المريض أو المرافق وجبته، يمكنك إضافة وجبة مخصصة أو إضافات هنا دون إلغاء اختياره.',
    en: 'If the patient or companion already chose a meal, you can add a custom meal or extras here without cancelling their choice.',
  },
  'orders.extraOther': { ar: 'إضافة أخرى...', en: 'Another extra…' },
  'orders.add': { ar: 'إضافة', en: 'Add' },
  'orders.notes': { ar: 'ملاحظات (اختياري)', en: 'Notes (optional)' },
  'orders.notesPlaceholder': { ar: 'حساسية، بدون ملح، طلب خاص...', en: 'Allergy, no salt, special request…' },
  'orders.save': { ar: 'حفظ الطلب', en: 'Save order' },
  'orders.saved': { ar: 'تم الحفظ', en: 'Saved' },
  'orders.attached': {
    ar: 'تمت الإضافة على الطلب الحالي دون إلغاء اختيار المريض أو المرافق',
    en: 'Added to the existing order without cancelling the patient or companion’s choice',
  },
  'orders.dupTitle': { ar: 'طلب مكرر — لم يُحفظ', en: 'Duplicate order — not saved' },
  'orders.err.day': { ar: 'الرجاء اختيار اليوم', en: 'Please choose the day' },
  'orders.err.noMain': { ar: 'لا توجد وجبة أساسية لهذا اليوم في القائمة — لا يمكن إدخال طلب له', en: 'There is no main meal for this day on the menu — an order cannot be entered' },
  'orders.err.slot': { ar: 'الرجاء تعبئة القسم والغرفة والسرير', en: 'Please fill in the department, room and bed' },
  'orders.err.name': { ar: 'الرجاء كتابة الاسم', en: 'Please enter the name' },
  'orders.err.meal': { ar: 'الرجاء اختيار الوجبة', en: 'Please choose the meal' },
  'orders.err.custom': { ar: 'الرجاء كتابة اسم الوجبة المخصصة', en: 'Please type the custom meal name' },
  'orders.err.save': { ar: 'تعذّر حفظ الطلب', en: 'Could not save the order' },
  'orders.err.network': { ar: 'خطأ في الاتصال بالشبكة — أعد المحاولة', en: 'Network error — please try again' },
  'orders.err.noMainDay': {
    ar: 'لا توجد وجبة أساسية لهذا اليوم في القائمة الأسبوعية، لذلك لا يمكن إدخال طلب له. اطلب من المشرف تحديث القائمة.',
    en: 'There is no main meal for this day on the weekly menu, so an order cannot be entered. Ask a supervisor to update the menu.',
  },

  'list.title': { ar: 'سجل الطلبات', en: 'Order log' },
  'list.subtitle': { ar: 'جميع طلبات الوجبات حسب تاريخ الوجبة، مع وقت التسجيل والوقت المنقضي', en: 'All meal orders by meal date, with the time they were entered' },
  'list.printCards': { ar: 'طباعة بطاقات', en: 'Print cards' },
  'list.printOne': { ar: 'طباعة هذه البطاقة', en: 'Print this card' },
  'list.pdf': { ar: 'تقرير PDF', en: 'PDF report' },
  'list.pdfBusy': { ar: 'جارٍ التجهيز...', en: 'Preparing…' },
  'list.excel': { ar: 'تصدير Excel', en: 'Export Excel' },
  'list.filter': { ar: 'تصفية:', en: 'Filter:' },
  'list.allDepts': { ar: 'كل الأقسام', en: 'All departments' },
  'list.mealDate': { ar: 'تاريخ الوجبة', en: 'Meal date' },
  'list.allUsers': { ar: 'كل المستخدمين', en: 'All users' },
  'list.clear': { ar: 'مسح', en: 'Clear' },
  'list.count': { ar: 'طلب', en: 'orders' },
  'list.empty': { ar: 'لا توجد طلبات مطابقة.', en: 'No matching orders.' },
  'list.edit': { ar: 'تعديل', en: 'Edit' },
  'list.delete': { ar: 'حذف', en: 'Delete' },
  'list.deleteConfirm': { ar: 'حذف هذا الطلب؟', en: 'Delete this order?' },
  'list.editTitle': { ar: 'تعديل الطلب', en: 'Edit order' },
  'list.editSave': { ar: 'حفظ التعديل', en: 'Save changes' },
  'list.editSaving': { ar: 'جارٍ الحفظ...', en: 'Saving…' },
  'list.editErr': { ar: 'تعذّر حفظ التعديل', en: 'Could not save the change' },
  'list.cancel': { ar: 'إلغاء', en: 'Cancel' },
  'list.close': { ar: 'إغلاق', en: 'Close' },
  'list.history': { ar: 'سجل التعديل', en: 'Edit history' },
  'list.historyEmpty': { ar: 'لا يوجد تفصيل محفوظ لهذا التعديل.', en: 'No saved history for this edit.' },
  'list.loading': { ar: 'جارٍ التحميل...', en: 'Loading…' },
  'list.col.dept': { ar: 'القسم', en: 'Department' },
  'list.col.room': { ar: 'الغرفة', en: 'Room' },
  'list.col.bed': { ar: 'السرير', en: 'Bed' },
  'list.col.name': { ar: 'اسم المريض', en: 'Name' },
  'list.col.type': { ar: 'النوع', en: 'Type' },
  'list.col.day': { ar: 'اليوم', en: 'Day' },
  'list.col.mealDate': { ar: 'تاريخ الوجبة', en: 'Meal date' },
  'list.col.meal': { ar: 'الوجبة', en: 'Meal time' },
  'list.col.main': { ar: 'الأساسية', en: 'Meal' },
  'list.col.extras': { ar: 'إضافات', en: 'Extras' },
  'list.col.staff': { ar: 'الموظف', en: 'Staff' },
  'list.col.time': { ar: 'وقت التسجيل', en: 'Entered at' },
  'list.col.ago': { ar: 'منذ', en: 'Ago' },
  'list.extrasHint': { ar: 'إضافات (افصل بينها بفاصلة)', en: 'Extras (separate with commas)' },
  'list.notes': { ar: 'ملاحظات', en: 'Notes' },
  'list.mealType': { ar: 'نوع الوجبة', en: 'Meal type' },
  'list.type.main': { ar: 'أساسية', en: 'Main' },
  'list.type.optional': { ar: 'اختيارية', en: 'Optional' },
  'list.type.custom': { ar: 'مخصصة', en: 'Custom' },

  'users.perms': { ar: 'الصلاحيات الفردية', en: 'Individual permissions' },
  'users.permsHint': {
    ar: 'يمكنك منح أو منع كل صلاحية لهذا الحساب، أو ترك الافتراضي حسب الدور.',
    en: 'Grant or deny each permission for this account, or leave the role default.',
  },
  'users.permDefault': { ar: 'افتراضي', en: 'Default' },
  'users.permOn': { ar: 'منح', en: 'Allow' },
  'users.permOff': { ar: 'منع', en: 'Deny' },
  'users.permAllowed': { ar: 'مسموح', en: 'Allowed' },
  'users.permDenied': { ar: 'غير مسموح', en: 'Not allowed' },
  'users.noSelfPerms': { ar: 'لا يمكنك تغيير صلاحيات حسابك', en: 'You cannot change the permissions on your own account' },
}

export function translate(lang, key) {
  const row = DICT[key]
  if (!row) return key
  return row[lang] || row.ar || key
}

export { DICT }
