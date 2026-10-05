import { useState, useEffect } from 'react'
import { Menu, X } from 'lucide-react'
import LanguageSwitcher from './LanguageSwitcher'
import { useI18n } from '@/i18n'

const LINKS = [
  { href: '#inicio',   label: 'Inicio' },
  { href: '#servicios', label: 'Servicios' },
  { href: '#como-operamos', label: 'Cómo operamos' },
  { href: '#flotilla', label: 'Flotilla' },
  { href: '#preguntas', label: 'Preguntas frecuentes' },
  { href: '#contacto', label: 'Contacto' },
]

export default function Navbar() {
  const { t } = useI18n()
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const handler = () => setScrolled(window.scrollY > 60)
    handler()
    window.addEventListener('scroll', handler, { passive: true })
    return () => window.removeEventListener('scroll', handler)
  }, [])

  /**
   * Once the bar leaves the hero it lands on the sand canvas the light sections
   * share, so it takes the canvas colour and a hairline rule rather than a
   * shadow — nothing in this system floats.
   */
  const bgClass = scrolled || open
    ? 'bg-divoc-sand/95 backdrop-blur-sm border-b border-line'
    : 'bg-divoc-navy'

  /**
   * The header uses navy until the page scrolls, so the
   * default navy focus outline from `index.css` would be invisible there.
   * Gold gives 7.74:1 against `divoc-navy`, the stop the bar sits over at the
   * top of the page; once the bar turns sand the default navy (16.02:1) is the
   * right one, so this reverts to it.
   */
  const focusOutline = scrolled || open ? '' : 'focus-visible:outline-divoc-gold'

  /**
   * `content-secondary` (#64748B) is only cleared for white and slate-50. On the
   * sand canvas this bar now uses, the on-tint token (#475569, 6.72:1) is the
   * one that passes.
   */
  const linkRest = scrolled
    ? 'text-content-secondary-on-tint hover:text-content hover:bg-white'
    : 'text-white/80 hover:text-white hover:bg-white/10'

  return (
    <header className={`sticky top-0 z-50 transition-colors duration-300 ${bgClass}`}>
      <div className="max-w-cdivoc-page mx-auto px-4 sm:px-6 xl:px-8 h-16 flex items-center justify-between gap-3 xl:gap-5">

        {/* Logo */}
        <a href="#inicio" onClick={() => setOpen(false)} className={`flex items-center gap-3 shrink-0 rounded-cdivoc-btn ${focusOutline}`}>
          <img src="/divoc-wordmark.svg" alt="DIVOC" width={347} height={88} className={`h-auto w-28 ${scrolled || open ? '' : 'brightness-0 invert'}`} />
        </a>

        {/* Desktop nav */}
        <nav className="hidden xl:flex items-center gap-1 flex-1 justify-center">
          {LINKS.map(l => (
            <a
              key={l.href}
              href={l.href}
              className={`px-3 py-1.5 text-cdivoc-body-sm rounded-cdivoc-pill transition-colors duration-300 ${focusOutline} ${linkRest}`}
            >
              {t(l.label)}
            </a>
          ))}
        </nav>

        <div className="hidden xl:block"><LanguageSwitcher dark={!scrolled && !open} /></div>

        {/*
          * The one filled button on the page, so it carries the accent. Gold is a
          * fill-only colour: the label has to be `content` (7.93:1 on gold, and
          * 6.44:1 on the darker hover), never white, which would render 2.25:1.
          */}
        <a
          href="#reservar"
          onClick={() => setOpen(false)}
          className={`ml-auto flex min-h-11 items-center justify-center gap-2 px-3 sm:px-5 py-2 rounded-cdivoc-btn
                     bg-divoc-gold text-content font-semibold text-cdivoc-body-sm
                     hover:bg-divoc-gold-2 transition min-w-0 ${focusOutline}`}
        >
          <span className="max-w-[11rem] text-center leading-tight">{t('Solicitar servicio')}</span>
        </a>

        {/* Mobile toggle */}
        <button
          onClick={() => setOpen(v => !v)}
          className={`xl:hidden shrink-0 transition p-2.5 -mr-2.5 rounded-cdivoc-btn ${focusOutline} ${scrolled || open ? 'text-content' : 'text-white/80 hover:text-white'}`}
          aria-label={open ? t('Cerrar menú') : t('Abrir menú')}
          aria-expanded={open}
          aria-controls="menu-movil"
        >
          {open ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {/* Mobile menu */}
      {open && (
        <div id="menu-movil" className="absolute inset-x-0 top-full max-h-[calc(100dvh-4rem)] overflow-y-auto xl:hidden bg-divoc-sand border-t border-line px-6 pb-6 pt-3 space-y-1">
          <div className="px-3 pb-2"><LanguageSwitcher /></div>
          {LINKS.map(l => (
            <a
              key={l.href}
              href={l.href}
              onClick={() => setOpen(false)}
              className="block px-3 py-2.5 text-cdivoc-body-sm text-content-secondary-on-tint hover:text-content hover:bg-white rounded-cdivoc-btn transition"
            >
              {t(l.label)}
            </a>
          ))}
          <a
            href="#reservar"
            onClick={() => setOpen(false)}
            className="block mt-3 px-4 py-3 rounded-cdivoc-btn text-center bg-divoc-gold text-content font-semibold text-cdivoc-body-sm hover:bg-divoc-gold-2 transition"
          >
            {t('Solicitar servicio')}
          </a>
        </div>
      )}
    </header>
  )
}
