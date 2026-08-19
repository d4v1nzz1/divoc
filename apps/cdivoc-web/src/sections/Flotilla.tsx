import { Users, Briefcase, Star } from 'lucide-react'
import { useI18n } from '@/i18n'

const CATEGORIES = [
  {
    tier: 'Sedán Ejecutivo',
    models: 'Nissan Altima · Toyota Camry',
    capacity: '1–3 pasajeros',
    luggage: '2 maletas',
    ideal: 'Traslados aeropuerto, reuniones corporativas',
    features: ['Aire acondicionado', 'Wi-Fi a bordo', 'Agua cortesía', 'GPS tiempo real'],
    badge: 'Más solicitado',
    badgeColor: 'bg-divoc-gold text-divoc-navy',
    accentTop: 'bg-divoc-gold',
  },
  {
    tier: 'SUV Premium',
    models: 'Chevrolet Tahoe · Ford Explorer',
    capacity: '1–5 pasajeros',
    luggage: '4 maletas',
    ideal: 'Grupos ejecutivos, viajes de negocios',
    features: ['Espacio ampliado', 'Asientos de piel', 'Cargadores USB', 'Privacidad total'],
    badge: 'Más cómodo',
    badgeColor: 'bg-divoc-electric text-white',
    accentTop: 'bg-divoc-electric',
  },
  {
    tier: 'Suburban / Van',
    models: 'Chevrolet Suburban · Ford Transit',
    capacity: '6–14 pasajeros',
    luggage: '8+ maletas',
    ideal: 'Grupos grandes, traslados de personal',
    features: ['Capacidad grupal', 'Carga extra', 'Rutas personalizadas', 'Servicio corporativo'],
    badge: 'Para grupos',
    badgeColor: 'bg-slate-100 text-slate-600',
    accentTop: 'bg-emerald-500',
  },
]

export default function Flotilla() {
  const { t } = useI18n()
  return (
    <section id="flotilla" className="bg-white">
      <div className="max-w-7xl mx-auto px-6 lg:px-8 py-24">

        <div className="text-center max-w-2xl mx-auto mb-16">
          <div className="flex items-center justify-center gap-3 mb-6">
            <span className="w-[3px] h-5 bg-divoc-gold rounded-full shrink-0" />
            <p className="text-xs font-bold uppercase tracking-widest text-content-accent">{t('Nuestra flotilla')}</p>
            <span className="w-[3px] h-5 bg-divoc-gold rounded-full shrink-0" />
          </div>
          <h2 className="font-display text-4xl md:text-5xl font-bold text-divoc-navy leading-tight">
            {t('Vehículos para')}{' '}
            <span className="gold-gradient-text">{t('cada ocasión')}</span>
          </h2>
          <p className="mt-5 text-slate-500 leading-relaxed">
            {t('14 unidades certificadas, mantenidas con los más altos estándares de seguridad y confort.')}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-7">
          {CATEGORIES.map(cat => (
            <div
              key={cat.tier}
              className="relative bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col
                         hover:border-divoc-gold/50 hover:shadow-gold transition-all duration-300"
            >
              {/* Accent top line */}
              <span className={`absolute top-0 left-0 right-0 h-[3px] ${cat.accentTop}`} />

              {/* Badge */}
              <span className={`absolute top-5 right-5 text-xs font-bold px-3 py-1 rounded-full ${cat.badgeColor}`}>
                {t(cat.badge)}
              </span>

              {/* Vehicle image placeholder */}
              <div className="w-full h-36 bg-slate-100 flex items-center justify-center mx-0 mt-0">
                <div className="text-center">
                  <div className="w-14 h-14 mx-auto mb-2 rounded-full bg-slate-200 flex items-center justify-center">
                    <Star className="w-7 h-7 text-slate-400" />
                  </div>
                  {/* On slate-100 `content-secondary`/slate-500 drops to 4.34:1 and fails
                      AA; slate-600 is 6.92:1 on the same tint. */}
                  <p className="text-xs text-slate-600">{t('Foto próximamente')}</p>
                </div>
              </div>

              {/* Content */}
              <div className="p-7 flex flex-col flex-1">
                <h3 className="font-display font-bold text-divoc-navy text-xl mb-1">{t(cat.tier)}</h3>
                <p className="text-content-accent text-sm font-medium mb-4">{cat.models}</p>

                <div className="flex items-center gap-4 mb-4">
                  <div className="flex items-center gap-1.5 text-slate-500 text-sm">
                    <Users className="w-4 h-4" />
                    {t(cat.capacity)}
                  </div>
                  <div className="flex items-center gap-1.5 text-slate-500 text-sm">
                    <Briefcase className="w-4 h-4" />
                    {t(cat.luggage)}
                  </div>
                </div>

                <p className="text-slate-500 text-xs mb-5 italic">{t('Ideal')}: {t(cat.ideal)}</p>

                <ul className="space-y-2 mt-auto mb-6">
                  {cat.features.map(feat => (
                    <li key={feat} className="flex items-center gap-2 text-sm text-slate-600">
                      <span className="w-1.5 h-1.5 rounded-full bg-divoc-gold shrink-0" />
                      {t(feat)}
                    </li>
                  ))}
                </ul>

                <a
                  href="#reservar"
                  className="block w-full py-3 rounded-xl text-center text-sm font-bold uppercase tracking-wide
                             bg-divoc-navy text-white hover:bg-divoc-navy-2 transition"
                  aria-label={`${t('Reservar servicio')} ${t(cat.tier)}`}
                >
                  {t('Reservar este servicio')}
                </a>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
