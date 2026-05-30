import { Phone, Mail, MapPin } from 'lucide-react'

const NAV = [
  { href: '#inicio',   label: 'Inicio' },
  { href: '#acerca',   label: 'Acerca de nosotros' },
  { href: '#porque',   label: 'Por qué elegirnos' },
  { href: '#flotilla', label: 'Nuestra flotilla' },
  { href: '#reservar', label: 'Reservar servicio' },
  { href: '#contacto', label: 'Contacto' },
]

export default function Footer() {
  return (
    <footer className="bg-divoc-ink text-white">
      <div className="max-w-7xl mx-auto px-6 lg:px-8 py-16">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-12">

          {/* Brand */}
          <div>
            <div className="flex items-center gap-3 mb-4">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-divoc-gold to-divoc-gold-2 flex items-center justify-center">
                <span className="font-display font-bold text-divoc-navy">D</span>
              </div>
              <div>
                <p className="font-display font-semibold text-white">DIVOC</p>
                <p className="text-xs text-white/40">Transporte Ejecutivo</p>
              </div>
            </div>
            <p className="text-sm text-white/50 leading-relaxed">
              Empresa 100% juarense dedicada a brindar soluciones de traslados profesionales
              en Ciudad Juárez y la región fronteriza.
            </p>
          </div>

          {/* Navigation */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-white/30 mb-5">Navegación</p>
            <ul className="space-y-3">
              {NAV.map(l => (
                <li key={l.href}>
                  <a href={l.href} className="text-sm text-white/50 hover:text-divoc-gold transition">
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-white/30 mb-5">Contacto</p>
            <ul className="space-y-4">
              <li>
                <a href="tel:6566114296" className="flex items-start gap-3 text-sm text-white/50 hover:text-divoc-gold transition">
                  <Phone className="w-4 h-4 mt-0.5 shrink-0 text-divoc-gold" />
                  (656) 611 4296
                </a>
              </li>
              <li>
                <a href="mailto:reservaciones@cdivoc.com" className="flex items-start gap-3 text-sm text-white/50 hover:text-divoc-gold transition break-all">
                  <Mail className="w-4 h-4 mt-0.5 shrink-0 text-divoc-gold" />
                  reservaciones@cdivoc.com
                </a>
              </li>
              <li>
                <div className="flex items-start gap-3 text-sm text-white/50">
                  <MapPin className="w-4 h-4 mt-0.5 shrink-0 text-divoc-gold" />
                  <span>Calle Jardín #9585, Local C<br />Col. Partido Senecú<br />Parque Industrial Bermúdez<br />Cd. Juárez, Chihuahua</span>
                </div>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-16 pt-8 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-white/25">
          <p>© 2022–2026 DIVOC Transporte Ejecutivo · Todos los derechos reservados</p>
          <p>www.cdivoc.com</p>
        </div>
      </div>
    </footer>
  )
}
