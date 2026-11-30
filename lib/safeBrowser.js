// Safe access to browser globals. iOS Safari (private mode, ITP, older WebViews)
// can throw on localStorage / sessionStorage / some navigator calls.
export function hasWindow() {
  return typeof window !== 'undefined'
}

function storageOf(type) {
  const root = typeof window !== 'undefined' ? window : globalThis
  const s = type === 'session' ? root.sessionStorage : root.localStorage
  return s && typeof s.getItem === 'function' ? s : null
}

export function storageGet(type, key) {
  try {
    const s = storageOf(type)
    if (!s) return null
    const v = s.getItem(key)
    return v == null ? null : String(v)
  } catch {
    return null
  }
}

export function storageSet(type, key, value) {
  try {
    const s = storageOf(type)
    if (!s || typeof s.setItem !== 'function') return false
    s.setItem(key, String(value))
    return true
  } catch {
    return false
  }
}

export function safeSessionStorage() {
  try {
    return storageOf('session')
  } catch {
    return null
  }
}
