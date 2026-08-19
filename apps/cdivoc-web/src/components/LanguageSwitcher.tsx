import { Languages } from 'lucide-react'
import { localeNames, locales, useI18n, type Locale } from '@/i18n'

export default function LanguageSwitcher({ dark = false }: { dark?: boolean }) {
  const { locale, setLocale, t } = useI18n()
  return <label className="relative flex items-center shrink-0"><Languages className={`pointer-events-none absolute left-2.5 h-4 w-4 ${dark ? 'text-divoc-gold' : 'text-content-accent'}`} aria-hidden="true" /><span className="sr-only">{t('Idioma')}</span><select value={locale} onChange={event => setLocale(event.target.value as Locale)} aria-label={t('Idioma')} className={`h-10 w-[8.5rem] appearance-none rounded-xl border py-2 pl-8 pr-2 text-xs outline-none transition focus:ring-2 focus:ring-divoc-gold ${dark ? 'border-white/25 bg-divoc-navy text-white' : 'border-line-control bg-white text-divoc-navy'}`}>{locales.map(item => <option key={item} value={item}>{localeNames[item]}</option>)}</select></label>
}
