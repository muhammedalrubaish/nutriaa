import { useEffect } from 'react'
import '@/styles/globals.css'
import Footer from '@/components/Footer'
import { useAppUpdate } from '@/lib/useAppUpdate'
import PullToRefresh from '@/components/PullToRefresh'
import { LangProvider, useLang } from '@/components/LangProvider'

function Shell({ Component, pageProps }) {
  const updatePending = useAppUpdate()
  const { dir, t } = useLang()
  return (
    <>
      {updatePending && (
        <div
          dir={dir}
          role="status"
          className="print:hidden fixed top-2 left-1/2 -translate-x-1/2 z-[1000] rounded-lg bg-emerald-700 text-white text-sm px-4 py-2 shadow-lg"
        >
          {t('update.banner')}
        </div>
      )}
      <PullToRefresh />
      <Component {...pageProps} />
      <Footer />
    </>
  )
}

export default function App({ Component, pageProps }) {
  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {})
  }, [])
  return (
    <LangProvider>
      <Shell Component={Component} pageProps={pageProps} />
    </LangProvider>
  )
}
