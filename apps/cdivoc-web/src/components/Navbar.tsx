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

  const bgClass = scrolled || open
    ? 'bg-white/95 backdrop-blur-sm shadow-sm border-b border-slate-200'
    : 'bg-transparent'

  /**
   * The header is transparent over the navy hero until the page scrolls, so the
   * default navy focus outline from `index.css` would be invisible there.
   * Gold gives 7.74:1 against `divoc-navy`, the gradient stop the bar sits over
   * at the top of the page; once the bar turns white the default navy (17.41:1)
   * is the right one, so this reverts to it.
   */
  const focusOutline = scrolled || open ? '' : 'focus-visible:outline-divoc-gold'

  return (
    <header className={`fixed top-0 inset-x-0 z-50 transition-all duration-300 ${bgClass}`}>
      <div className="max-w-7xl mx-auto px-6 lg:px-8 h-16 flex items-center justify-between gap-8">

        {/* Logo */}
        <a href="#inicio" className={`flex items-center gap-3 shrink-0 rounded-lg ${focusOutline}`}>
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-divoc-gold to-divoc-gold-2 flex items-center justify-center">
            <span className="font-display font-bold text-divoc-navy text-sm">D</span>
          </div>
          <span className={`font-display font-semibold text-sm hidden sm:block transition-colors duration-300 ${scrolled || open ? 'text-divoc-navy' : 'text-white'}`}>
            DIVOC <span className="font-normal opacity-60">Transporte Ejecutivo</span>
          </span>
        </a>

        {/* Desktop nav */}
        <nav className="hidden lg:flex items-center gap-1 flex-1 justify-center">
          {LINKS.map(l => (
            <a
              key={l.href}
              href={l.href}
              className={`px-3 py-1.5 text-sm rounded-lg transition-colors duration-300 ${focusOutline}
                ${scrolled ? 'text-slate-600 hover:text-divoc-navy hover:bg-slate-50' : 'text-white/80 hover:text-white hover:bg-white/10'}`}
            >
              {t(l.label)}
            </a>
          ))}
        </nav>

        <div className="hidden lg:block"><LanguageSwitcher dark={!scrolled && !open} /></div>

        {/* Desktop CTA */}
        <a
          href="#reservar"
          className={`hidden sm:flex items-center gap-2 px-5 py-2 rounded-xl
                     bg-divoc-navy text-white font-semibold text-sm
                     hover:bg-divoc-navy-2 transition shrink-0 ${focusOutline}`}
        >
          {t('Reservar Servicio')}
        </a>

        {/* Mobile toggle */}
        <button
          onClick={() => setOpen(v => !v)}
          className={`lg:hidden transition p-2.5 -mr-2.5 rounded-lg ${focusOutline} ${scrolled || open ? 'text-divoc-navy' : 'text-white/80 hover:text-white'}`}
          aria-label={open ? t('Cerrar menú') : t('Abrir menú')}
          aria-expanded={open}
          aria-controls="menu-movil"
        >
          {open ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {/* Mobile menu */}
      {open && (
        <div id="menu-movil" className="lg:hidden bg-white border-t border-slate-100 px-6 pb-6 pt-3 space-y-1">
          <div className="px-3 pb-2"><LanguageSwitcher /></div>
          {LINKS.map(l => (
            <a
              key={l.href}
              href={l.href}
              onClick={() => setOpen(false)}
              className="block px-3 py-2.5 text-sm text-slate-600 hover:text-divoc-navy hover:bg-slate-50 rounded-xl transition"
            >
              {t(l.label)}
            </a>
          ))}
          <a
            href="#reservar"
            onClick={() => setOpen(false)}
            className="block mt-3 px-4 py-3 rounded-xl text-center bg-divoc-navy text-white font-semibold text-sm hover:bg-divoc-navy-2 transition"
          >
            {t('Reservar Servicio')}
          </a>
        </div>
      )}
    </header>
  )
}
