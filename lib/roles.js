export const PERMS = {
  CREATE_ORDERS: 'create_orders',
  VIEW_DASHBOARD: 'view_dashboard',
  VIEW_REPORTS: 'view_reports',
  EXPORT_REPORTS: 'export_reports',
  DELETE_ORDERS: 'delete_orders',
  MANAGE_USERS: 'manage_users',
  EDIT_MENU: 'edit_menu',
  SEND_NOTES: 'send_notes',
  EDIT_ORDERS: 'edit_orders',
  MANAGE_EXTRAS: 'manage_extras',
}

// Ranked from the top. Everyone can manage only accounts ranked strictly below them, so there is
// exactly one system admin (nobody can create, edit or delete one from the app) and a manager cannot
// touch other managers. Specialist and distributor share the lowest rank.
export const ROLES = {
  sysadmin: {
    id: 'sysadmin',
    name: 'مدير النظام',
    desc: 'جميع الصلاحيات وإدارة المدراء (حساب واحد)',
    rank: 4,
    perms: Object.values(PERMS),
  },
  manager: { id: 'manager', name: 'مدير', desc: 'جميع الصلاحيات عدا إدارة المدراء', rank: 3, perms: Object.values(PERMS) },
  supervisor: {
    id: 'supervisor',
    name: 'مشرف',
    desc: 'الطلبات والتقارير والقائمة والملاحظات',
    rank: 2,
    perms: [
      PERMS.CREATE_ORDERS, PERMS.VIEW_DASHBOARD, PERMS.VIEW_REPORTS, PERMS.EXPORT_REPORTS, PERMS.DELETE_ORDERS,
      PERMS.EDIT_MENU, PERMS.SEND_NOTES, PERMS.EDIT_ORDERS, PERMS.MANAGE_EXTRAS,
    ],
  },
  specialist: {
    id: 'specialist',
    name: 'أخصائية',
    desc: 'إدخال الطلبات وسجل الطلبات وتصديره (بدون لوحة المؤشرات)',
    rank: 1,
    perms: [PERMS.CREATE_ORDERS, PERMS.VIEW_REPORTS, PERMS.EXPORT_REPORTS, PERMS.EDIT_ORDERS, PERMS.MANAGE_EXTRAS],
  },
  distributor: { id: 'distributor', name: 'موظفة موزّعة', desc: 'إدخال الطلبات فقط', rank: 1, perms: [PERMS.CREATE_ORDERS] },
}

export const ROLE_LIST = Object.values(ROLES).map((r) => ({ id: r.id, name: r.name, desc: r.desc }))

export function roleName(id) {
  return ROLES[id]?.name || id
}

export function rankOf(role) {
  return ROLES[role]?.rank || 0
}

/** Roles `actorRole` may give to other accounts: strictly below its own rank. */
export function assignableRoles(actorRole) {
  return ROLE_LIST.filter((r) => rankOf(r.id) < rankOf(actorRole))
}

/** Whether `actor` may edit or delete `target` (own account: name and password only, never role). */
export function canManageUser(actor, target) {
  return !!actor && !!target && (actor.id === target.id || rankOf(target.role) < rankOf(actor.role))
}

export function rolesWith(perm) {
  return Object.values(ROLES).filter((r) => r.perms.includes(perm)).map((r) => r.id)
}

/** Labels for the per-user permission editor (admin). */
export const PERM_LABELS = {
  [PERMS.CREATE_ORDERS]: { ar: 'إدخال الطلبات', en: 'Create orders' },
  [PERMS.VIEW_DASHBOARD]: { ar: 'لوحة المؤشرات', en: 'Dashboard' },
  [PERMS.VIEW_REPORTS]: { ar: 'سجل الطلبات والتقارير', en: 'Order log and reports' },
  [PERMS.EXPORT_REPORTS]: { ar: 'تصدير وطباعة التقارير', en: 'Export and print reports' },
  [PERMS.DELETE_ORDERS]: { ar: 'حذف الطلبات', en: 'Delete orders' },
  [PERMS.MANAGE_USERS]: { ar: 'إدارة الموظفين', en: 'Manage staff' },
  [PERMS.EDIT_MENU]: { ar: 'تعديل القائمة', en: 'Edit the menu' },
  [PERMS.SEND_NOTES]: { ar: 'إرسال الملاحظات', en: 'Send notes' },
  [PERMS.EDIT_ORDERS]: { ar: 'تعديل الطلبات', en: 'Edit orders' },
  [PERMS.MANAGE_EXTRAS]: { ar: 'إدارة الإضافات', en: 'Manage extras' },
}

export const PERM_LIST = Object.values(PERMS)

export function normalizePermissions(raw) {
  try {
    let value = raw
    if (typeof value === 'string') {
      const s = value.trim()
      if (!s) return {}
      value = JSON.parse(s)
    }
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
    const out = {}
    for (const key of PERM_LIST) {
      if (value[key] === true) out[key] = true
      else if (value[key] === false) out[key] = false
    }
    return out
  } catch {
    return {}
  }
}

/** Role defaults, with optional per-user true/false overrides. */
export function effectivePerms(roleOrUser) {
  if (roleOrUser && typeof roleOrUser === 'object') {
    const base = new Set(ROLES[roleOrUser.role]?.perms || [])
    const ov = normalizePermissions(roleOrUser.permissions)
    for (const [k, v] of Object.entries(ov)) {
      if (v === true) base.add(k)
      else base.delete(k)
    }
    return [...base]
  }
  return [...(ROLES[roleOrUser]?.perms || [])]
}

/** Accepts a role id string or a user object (so per-user overrides apply). */
export function can(roleOrUser, perm) {
  return effectivePerms(roleOrUser).includes(perm)
}

/** إدارة الموظفين may be granted only to supervisor and above, never to a distributor (or specialist). */
export function canAssignPermissionToRole(role, perm) {
  if (perm === PERMS.MANAGE_USERS) return rankOf(role) >= rankOf('supervisor')
  return true
}

/** Specialist and above may add a custom meal or extras onto an existing order without cancelling it. */
export const ADD_ON_EXISTING_ROLES = ['specialist', 'supervisor', 'manager', 'sysadmin']

export function canAddOnExistingOrder(role) {
  return ADD_ON_EXISTING_ROLES.includes(role)
}

export function homeFor(roleOrUser) {
  if (can(roleOrUser, PERMS.VIEW_DASHBOARD)) return '/'
  if (can(roleOrUser, PERMS.VIEW_REPORTS)) return '/list'
  return can(roleOrUser, PERMS.CREATE_ORDERS) ? '/orders' : '/login'
}
