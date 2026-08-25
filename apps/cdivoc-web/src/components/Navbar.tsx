import { useState, useEffect } from 'react'
import { Menu, X } from 'lucide-react'
import LanguageSwitcher from './LanguageSwitcher'
import { useI18n } from '@/i18n'

const LINKS = [
  { href: '#inicio',   label: 'Inicio' },
  { href: '#acerca',   label: 'Acerca de nosotros' },
  { href: '#porque',   label: 'Por qué elegirnos' },
  { href: '#flotilla', label: 'Nuestra flotilla' },
  { href: '#contacto', label: 'Contacto' },
]

export default function Navbar() {
  const { t } = useI18n()
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const handler = () => setScrolled(window.scrollY > 60)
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
    : 'bg-transparent'

  /**
   * The header is transparent over the navy hero until the page scrolls, so the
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
    <header className={`fixed top-0 inset-x-0 z-50 transition-all duration-300 ${bgClass}`}>
      <div className="max-w-cdivoc-page mx-auto px-6 lg:px-8 h-16 flex items-center justify-between gap-8">

        {/* Logo */}
        <a href="#inicio" className={`flex items-center gap-3 shrink-0 rounded-cdivoc-btn ${focusOutline}`}>
          <div className="w-8 h-8 rounded-cdivoc-btn bg-divoc-gold flex items-center justify-center">
            <span className="font-bold text-content text-sm">D</span>
          </div>
          <span className={`font-semibold text-cdivoc-body-sm hidden sm:block transition-colors duration-300 ${scrolled || open ? 'text-content' : 'text-white'}`}>
            DIVOC <span className="font-normal opacity-60">{t('Transporte Ejecutivo')}</span>
          </span>
        </a>

        {/* Desktop nav */}
        <nav className="hidden lg:flex items-center gap-1 flex-1 justify-center">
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

        <div className="hidden lg:block"><LanguageSwitcher dark={!scrolled && !open} /></div>

        {/*
          * The one filled button on the page, so it carries the accent. Gold is a
          * fill-only colour: the label has to be `content` (7.93:1 on gold, and
          * 6.44:1 on the darker hover), never white, which would render 2.25:1.
          */}
        <a
          href="#reservar"
          className={`hidden sm:flex items-center gap-2 px-5 py-2 rounded-cdivoc-btn
                     bg-divoc-gold text-content font-semibold text-cdivoc-body-sm
                     hover:bg-divoc-gold-2 transition shrink-0 ${focusOutline}`}
        >
          {t('Reservar Servicio')}
        </a>

        {/* Mobile toggle */}
        <button
          onClick={() => setOpen(v => !v)}
          className={`lg:hidden transition p-2.5 -mr-2.5 rounded-cdivoc-btn ${focusOutline} ${scrolled || open ? 'text-content' : 'text-white/80 hover:text-white'}`}
          aria-label={open ? t('Cerrar menú') : t('Abrir menú')}
          aria-expanded={open}
          aria-controls="menu-movil"
        >
          {open ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {/* Mobile menu */}
      {open && (
        <div id="menu-movil" className="lg:hidden bg-divoc-sand border-t border-line px-6 pb-6 pt-3 space-y-1">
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
            {t('Reservar Servicio')}
          </a>
        </div>
      )}
    </header>
  )
}
