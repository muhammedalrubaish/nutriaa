// Forced auto-update: when a new deploy goes live, every open tab (Safari, home-screen PWA) reloads
// itself. Checks on load, every 60s, when the tab becomes visible, on focus and on bfcache restore.
// If the user is typing, a small banner shows and the reload waits for the field to lose focus
// (max 2 minutes). A client-side route change after a new deploy becomes a full page load.
import { useEffect, useState } from 'react'
import { useRouter } from 'next/router'
import { isNewVersion, canReload, markReload, isBusy, decideAction } from './appUpdate'
import { safeSessionStorage } from './safeBrowser'

export const CLIENT_VERSION = process.env.NEXT_PUBLIC_APP_VERSION || ''
const CHECK_EVERY_MS = 60_000

export function useAppUpdate() {
  const router = useRouter()
  const [pending, setPending] = useState(false)

  useEffect(() => {
    if (typeof window === 'undefined' || !CLIENT_VERSION) return
    let target = null
    let detectedAt = 0
    let lastInputAt = 0
    let checking = false
    let deferTimer = null
    let iv = null

    try {
      const store = safeSessionStorage()

      const busyNow = () => {
        try {
          const el = typeof document !== 'undefined' ? document.activeElement : null
          return isBusy({ activeTag: el && el.tagName, activeEditable: !!(el && el.isContentEditable), lastInputAt })
        } catch {
          return false
        }
      }

      const reloadNow = () => {
        try {
          if (!target || !canReload(store, target)) return false
          markReload(store, target)
          if (window.location && typeof window.location.reload === 'function') window.location.reload()
          return true
        } catch {
          return false
        }
      }

      const tryApply = () => {
        try {
          if (!target) return
          const action = decideAction({ busy: busyNow(), detectedAt })
          if (action === 'reload') {
            if (!reloadNow()) setPending(false)
            return
          }
          setPending(true)
          clearTimeout(deferTimer)
          deferTimer = setTimeout(tryApply, 5_000)
        } catch { /* never crash the page for an update */ }
      }

      const check = async () => {
        if (checking) return
        checking = true
        try {
          try {
            if (typeof navigator !== 'undefined' && navigator.serviceWorker && navigator.serviceWorker.getRegistration) {
              navigator.serviceWorker.getRegistration().then((r) => r && r.update && r.update()).catch(() => {})
            }
          } catch { /* ignore */ }
          const r = await fetch('/api/app-version', { cache: 'no-store' })
          if (!r.ok) return
          const data = await r.json().catch(() => ({}))
          const version = data && data.version
          if (isNewVersion(CLIENT_VERSION, version)) {
            if (target !== version) { target = version; detectedAt = Date.now() }
            tryApply()
          }
        } catch {
        } finally {
          checking = false
        }
      }

      const onVisible = () => {
        try {
          if (typeof document !== 'undefined' && document.visibilityState === 'visible') check()
        } catch { /* ignore */ }
      }
      const onInput = () => { lastInputAt = Date.now() }
      const onBlur = () => { if (target) setTimeout(tryApply, 300) }
      const onSubmit = () => { lastInputAt = 0 }
      const onRoute = (url) => {
        try {
          if (target && canReload(store, target) && window.location && typeof window.location.assign === 'function') {
            markReload(store, target)
            window.location.assign(url)
          }
        } catch { /* ignore */ }
      }

      check()
      iv = setInterval(check, CHECK_EVERY_MS)
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', onVisible)
        document.addEventListener('input', onInput, true)
        document.addEventListener('focusout', onBlur, true)
        document.addEventListener('submit', onSubmit, true)
      }
      window.addEventListener('focus', check)
      window.addEventListener('pageshow', check)
      if (router && router.events) router.events.on('routeChangeStart', onRoute)
      return () => {
        clearInterval(iv)
        clearTimeout(deferTimer)
        try {
          if (typeof document !== 'undefined') {
            document.removeEventListener('visibilitychange', onVisible)
            document.removeEventListener('input', onInput, true)
            document.removeEventListener('focusout', onBlur, true)
            document.removeEventListener('submit', onSubmit, true)
          }
          window.removeEventListener('focus', check)
          window.removeEventListener('pageshow', check)
          if (router && router.events) router.events.off('routeChangeStart', onRoute)
        } catch { /* ignore */ }
      }
    } catch {
      return undefined
    }
  }, [router])

  return pending
}
