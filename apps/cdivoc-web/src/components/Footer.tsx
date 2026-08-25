import { Phone, Mail, MapPin } from 'lucide-react'
import { useI18n } from '@/i18n'

const NAV = [
  { href: '#inicio',   label: 'Inicio' },
  { href: '#acerca',   label: 'Acerca de nosotros' },
  { href: '#porque',   label: 'Por qué elegirnos' },
  { href: '#flotilla', label: 'Nuestra flotilla' },
  { href: '#reservar', label: 'Reservar servicio' },
  { href: '#contacto', label: 'Contacto' },
]

/**
 * Focus indicator for this section. The footer sits on `divoc-ink` (#0F172A),
 * so the default navy outline of `index.css` would be invisible; gold renders
 * 7.93:1 against ink, well over the 3:1 of SC 1.4.11.
 */
const FOCUS_ON_INK = 'focus-visible:outline-divoc-gold rounded-sm'

export default function Footer() {
  const { t } = useI18n()
  return (
    <footer className="bg-divoc-ink text-white">
      <div className="max-w-cdivoc-page mx-auto px-6 lg:px-8 py-cdivoc-section">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-12">

          {/* Brand */}
          <div>
            <div className="flex items-center gap-3 mb-5">
              <div className="w-9 h-9 rounded-cdivoc-btn bg-divoc-gold flex items-center justify-center">
                <span className="font-bold text-content">D</span>
              </div>
              <div>
                <p className="font-semibold text-white">DIVOC</p>
                {/* white/40 rendered 3.80:1 on ink and failed AA; /70 gives 9.13:1. */}
                <p className="text-cdivoc-caption text-white/70">{t('Transporte Ejecutivo')}</p>
              </div>
            </div>
            <p className="text-cdivoc-body-sm text-white/70 leading-relaxed">
              {t('Empresa 100% juarense dedicada a brindar soluciones de traslados profesionales en Ciudad Juárez y la región fronteriza.')}
            </p>
          </div>

          {/* Navigation */}
          <div>
            {/* white/30 rendered 2.69:1 on ink; /70 gives 9.13:1. */}
            <p className="text-cdivoc-caption font-semibold uppercase text-white/70 mb-5">{t('Navegación')}</p>
            <ul className="space-y-3">
              {NAV.map(l => (
                <li key={l.href}>
                  <a href={l.href} className={`text-cdivoc-body-sm text-white/70 hover:text-divoc-gold transition ${FOCUS_ON_INK}`}>
                    {t(l.label)}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact */}
          <div>
            <p className="text-cdivoc-caption font-semibold uppercase text-white/70 mb-5">{t('Contacto')}</p>
            <ul className="space-y-4">
              <li>
                <a href="tel:6566114296" className={`flex items-start gap-3 text-cdivoc-body-sm text-white/70 hover:text-divoc-gold transition ${FOCUS_ON_INK}`}>
                  <Phone className="w-4 h-4 mt-0.5 shrink-0 text-divoc-gold" />
                  (656) 611 4296
                </a>
              </li>
              <li>
                <a href="mailto:reservaciones@cdivoc.com" className={`flex items-start gap-3 text-cdivoc-body-sm text-white/70 hover:text-divoc-gold transition break-all ${FOCUS_ON_INK}`}>
                  <Mail className="w-4 h-4 mt-0.5 shrink-0 text-divoc-gold" />
                  reservaciones@cdivoc.com
                </a>
              </li>
              <li>
                <div className="flex items-start gap-3 text-cdivoc-body-sm text-white/70">
                  <MapPin className="w-4 h-4 mt-0.5 shrink-0 text-divoc-gold" />
                  <span>Calle Jardín #9585, Local C<br />Col. Partido Senecú<br />Parque Industrial Bermúdez<br />Cd. Juárez, Chihuahua</span>
                </div>
              </li>
            </ul>
          </div>
        </div>

        {/* white/25 rendered 2.25:1 on ink — the worst text on the page; /60 gives 7.00:1. */}
        <div className="mt-cdivoc-section pt-8 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-cdivoc-caption text-white/60">
          <p>© 2022–2026 DIVOC {t('Transporte Ejecutivo')} · {t('Todos los derechos reservados')}</p>
          <p>www.cdivoc.com</p>
        </div>
      </div>
    </footer>
  )
}
