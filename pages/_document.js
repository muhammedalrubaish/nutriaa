import { Html, Head, Main, NextScript } from 'next/document'

const THEME_SCRIPT =
  "(function(){try{var t=localStorage.getItem('theme')||'dark';var r=document.documentElement;if(t==='dark')r.classList.add('dark');else r.classList.remove('dark');var l=localStorage.getItem('ui-lang')||'ar';r.lang=l==='en'?'en':'ar';r.dir=l==='en'?'ltr':'rtl';}catch(e){}})();"

export default function Document() {
  return (
    <Html lang="ar" dir="rtl" className="dark">
      <Head>
        <link rel="icon" href="/favicon.png" type="image/png" />
        <link rel="icon" href="/icon-192.png" sizes="192x192" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="manifest" href="/manifest.webmanifest" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="قسم التغذية" />
        <meta name="theme-color" content="#081c44" />
        <meta name="application-name" content="قسم خدمات التغذية" />
        <link rel="preload" href="/fonts/cairo-arabic-700-normal.woff2" as="font" type="font/woff2" crossOrigin="" />
      </Head>
      <body>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <Main />
        <NextScript />
      </body>
    </Html>
  )
}
