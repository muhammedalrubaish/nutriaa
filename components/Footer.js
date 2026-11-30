import Link from 'next/link'
import { useRouter } from 'next/router'
import { useEffect, useRef } from 'react'
import { COPYRIGHT } from '@/lib/constants'
import { useLang } from '@/components/LangProvider'

// © footer, same markup and look as the Cafeteria app (cafeteria/src/components/Footer.tsx): centred © text and
// «عن النظام» on its own line. Pinned to the screen on every page (Abdullah 19 Nov «ثبت الحقوق في جميع الصفحات
// بالاسفل» / «خل الحقوق هي اخر شي»): position fixed, flush at the very bottom with the iOS safe area — it is
// the last thing on the screen. It never scrolls or moves with pull-to-refresh. On phones the tab bar is
// fixed directly above it. Measured heights are published as --footer-real / --nav-real so page content is
// padded and never hidden behind them. Screen only: print and the PDF keep their own footer.
export default function Footer() {
  const { pathname } = useRouter()
  const bar = useRef(null)
  useEffect(() => {
    const el = bar.current
    if (typeof document === 'undefined' || !el) return
    const root = document.documentElement
    let nav = null
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => set()) : null
    const observe = (node, opts) => {
      if (!ro || !node) return
      try {
        if (opts) ro.observe(node, opts)
        else ro.observe(node)
      } catch {
        try { ro.observe(node) } catch { /* older WebKit without options */ }
      }
    }
    function set() {
      try {
        const n = document.querySelector('[data-bottom-nav]')
        if (n !== nav) {
          if (nav) { try { ro.unobserve(nav) } catch { /* ignore */ } }
          nav = n
          observe(nav, { box: 'border-box' })
        }
        const navH = nav && getComputedStyle(nav).display !== 'none' ? Math.ceil(nav.getBoundingClientRect().height) : 0
        root.style.setProperty('--nav-real', `${navH}px`)
        root.style.setProperty('--footer-real', `${Math.ceil(el.getBoundingClientRect().height)}px`)
      } catch { /* ignore */ }
    }
    set()
    observe(el, { box: 'border-box' })
    observe(document.body)
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', set)
      window.addEventListener('orientationchange', set)
    }
    return () => {
      try { ro && ro.disconnect() } catch { /* ignore */ }
      try {
        if (typeof window !== 'undefined') {
          window.removeEventListener('resize', set)
          window.removeEventListener('orientationchange', set)
        }
        root.style.removeProperty('--nav-real')
        root.style.removeProperty('--footer-real')
      } catch { /* ignore */ }
    }
  }, [pathname])
  const { dir, t } = useLang()
  return (
    <footer ref={bar} data-testid="app-footer" className="app-footer print:hidden" dir={dir}>
      <span className="app-footer-text" dir="rtl" lang="ar">{COPYRIGHT}</span>
      <Link href="/about" className="app-footer-link" data-testid="about-link">
        {t('footer.about')}
      </Link>
    </footer>
  )
}
