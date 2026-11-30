import Head from 'next/head'
import Link from 'next/link'
import { ArrowLeft, ArrowRight, Info } from 'lucide-react'
import ThemeToggle from '@/components/ThemeToggle'
import LangToggle from '@/components/LangToggle'
import { useLang } from '@/components/LangProvider'
import { APP_SUBTITLE, APP_TITLE, COPYRIGHT } from '@/lib/constants'

// «عن النظام»: what the system is, the intellectual-property note and the fixed copyright line.
// Public (no sign-in needed) so it can be linked from the login page and every footer.
// Official title, copyright and the legal IP wording stay Arabic (Abdullah's fixed wording).
export default function About() {
  const { dir, lang, t } = useLang()
  return (
    <div className="min-h-screen app-bg" dir={dir} lang={lang}>
      <Head>
        <title>{t('about.title')} | {APP_TITLE}</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      <header className="sticky top-0 z-30 bg-gradient-to-l from-navy to-navy-700 text-white shadow-lg">
        <div className="max-w-3xl mx-auto px-4 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img src="/qhc-logo.jpeg" alt="تجمع القصيم الصحي" className="h-9 w-9 rounded-lg object-cover shrink-0 bg-white" />
            <div className="leading-tight min-w-0">
              <p className="text-[13px] sm:text-sm font-extrabold break-words" dir="rtl" lang="ar">{APP_TITLE}</p>
              <p className="text-[10px] text-sky-200 truncate" dir="rtl" lang="ar">{APP_SUBTITLE}</p>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0 [&_button]:text-sky-100">
            <LangToggle className="hover:bg-white/10" />
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main className="max-w-3xl mx-auto px-4 sm:px-6 pt-6 pb-8 space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 bg-sky-600/15 text-sky-500 rounded-xl flex items-center justify-center">
              <Info size={22} />
            </div>
            <div>
              <h2 className="text-2xl font-bold">{t('about.title')}</h2>
              <p className="text-sm muted">{t('about.tagline')}</p>
            </div>
          </div>
          <Link href="/" className="card-2 rounded-xl px-4 py-2 text-sm font-bold flex items-center gap-1.5">
            {dir === 'ltr' ? <ArrowLeft size={16} /> : <ArrowRight size={16} />} {t('about.back')}
          </Link>
        </div>
        <section className="card rounded-3xl p-5 space-y-2 leading-7">
          <h3 className="font-bold text-lg">{t('about.what')}</h3>
          <p>{t('about.whatBody')}</p>
        </section>
        <section className="card rounded-3xl p-5 space-y-2 leading-7" dir="rtl" lang="ar">
          <h3 className="font-bold text-lg">{t('about.ip')}</h3>
          <p>
            النظام — فكرةً وتصميماً وبرمجةً وهويةً — عمل فكري أصيل من تصميم وتطوير <b>عبدالله الربيش، أخصائي تغذية</b>،
            وجميع حقوق الملكية الفكرية فيه محفوظة له.
          </p>
          <p>
            استخدام النظام داخل قسم خدمات التغذية لا ينقل ملكيته ولا يمنح أي جهة حق نسخه أو تعديله أو إعادة توزيعه أو بناء
            أعمال مشتقة منه دون إذن خطي مسبق من المالك.
          </p>
          <p>البيانات التشغيلية المدخلة (الطلبات والأقسام والقوائم) تخص جهة العمل وتُعامل بسرية، ولا تُستخدم خارج غرض النظام.</p>
        </section>
        <section className="card rounded-3xl p-5 space-y-2" dir="rtl" lang="ar">
          <h3 className="font-bold text-lg">{t('about.rights')}</h3>
          <p>{COPYRIGHT}</p>
        </section>
      </main>
    </div>
  )
}
