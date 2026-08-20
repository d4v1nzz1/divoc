import { Languages } from 'lucide-react'
import { localeNames, locales, useI18n, type Locale } from '@/i18n'

export default function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { locale, setLocale, t } = useI18n()
  return (
    <label className="relative flex items-center text-white" title={t('language')}>
      <Languages className="pointer-events-none absolute left-2.5 h-4 w-4 text-divoc-gold" aria-hidden="true" />
      <span className="sr-only">{t('language')}</span>
      <select value={locale} onChange={event => setLocale(event.target.value as Locale)} aria-label={t('language')} className={`min-h-10 appearance-none rounded-xl border border-white/15 bg-divoc-night/90 py-2 pl-8 pr-2 text-xs text-white outline-none transition focus:border-divoc-gold ${compact ? 'w-[4.7rem]' : 'w-[8.5rem]'}`}>
        {locales.map(item => <option key={item} value={item}>{compact ? item.split('-')[0].toUpperCase() : localeNames[item]}</option>)}
      </select>
    </label>
  )
}
