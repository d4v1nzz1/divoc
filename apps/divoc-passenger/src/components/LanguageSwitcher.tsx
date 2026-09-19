import { ChevronDown, Languages } from 'lucide-react'
import { localeNames, locales, useI18n, type Locale } from '@/i18n'

export default function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { locale, setLocale, t } = useI18n()
  return (
    <label className="relative flex items-center text-white" title={t('language')}>
      <Languages className="pointer-events-none absolute left-2.5 h-4 w-4 text-divoc-gold" aria-hidden="true" />
      <span className="sr-only">{t('language')}</span>
      <select value={locale} onChange={event => setLocale(event.target.value as Locale)} aria-label={t('language')} className={`min-h-11 appearance-none rounded-2xl border border-blue-300/40 bg-divoc-night/70 py-2 pl-8 pr-6 text-xs text-white outline-none transition focus:border-divoc-gold ${compact ? 'w-[5rem]' : 'w-[9rem]'}`}>
        {locales.map(item => <option key={item} value={item}>{compact ? item === 'zh-TW' ? '繁' : item === 'zh-CN' ? '简' : item.split('-')[0].toUpperCase() : localeNames[item]}</option>)}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2 h-3 w-3 text-blue-200" aria-hidden="true" />
    </label>
  )
}
