import { Languages } from 'lucide-react'
import { useLang } from '@/components/LangProvider'

export default function LangToggle({ className = '' }) {
  const { lang, setLang, t } = useLang()
  const next = lang === 'en' ? 'ar' : 'en'
  return (
    <button
      type="button"
      onClick={() => setLang(next)}
      title={t('lang.switchTo')}
      aria-label={t('lang.switchTo')}
      className={`p-2 rounded-xl hover:bg-white/10 transition-colors font-bold text-xs tracking-wide ${className}`}
    >
      <span className="inline-flex items-center gap-1">
        <Languages size={16} />
        {t('lang.toggle')}
      </span>
    </button>
  )
}
