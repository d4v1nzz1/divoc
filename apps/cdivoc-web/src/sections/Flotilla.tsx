import { Users, Briefcase } from 'lucide-react'
import { useI18n } from '@/i18n'

const CATEGORIES = [
  {
    tier: 'Sedán Ejecutivo',
    models: 'Nissan Altima · Toyota Camry',
    seats: '1–3',
    capacity: '1–3 pasajeros',
    luggage: '2 maletas',
    ideal: 'Traslados aeropuerto, reuniones corporativas',
    features: ['Aire acondicionado', 'Wi-Fi a bordo', 'Agua cortesía', 'GPS tiempo real'],
    badge: 'Más solicitado',
    /* Gold marks the one category we want chosen; text on gold is `content`, 7.93:1. */
    badgeColor: 'bg-divoc-gold text-content',
  },
  {
    tier: 'SUV Premium',
    models: 'Chevrolet Tahoe · Ford Explorer',
    seats: '1–5',
    capacity: '1–5 pasajeros',
    luggage: '4 maletas',
    ideal: 'Grupos ejecutivos, viajes de negocios',
    features: ['Espacio ampliado', 'Asientos de piel', 'Cargadores USB', 'Privacidad total'],
    badge: 'Más cómodo',
    badgeColor: 'bg-divoc-sand text-content',
  },
  {
    tier: 'Suburban / Van',
    models: 'Chevrolet Suburban · Ford Transit',
    seats: '6–14',
    capacity: '6–14 pasajeros',
    luggage: '8+ maletas',
    ideal: 'Grupos grandes, traslados de personal',
    features: ['Capacidad grupal', 'Carga extra', 'Rutas personalizadas', 'Servicio corporativo'],
    badge: 'Para grupos',
    badgeColor: 'bg-divoc-sand text-content',
  },
]

export default function Flotilla() {
  const { t } = useI18n()
  return (
    <section id="flotilla" className="bg-divoc-sand">
      <div className="max-w-cdivoc-page mx-auto px-6 lg:px-8 py-cdivoc-section lg:py-cdivoc-section-lg">

        <div className="max-w-2xl mb-16">
          <p className="text-cdivoc-caption font-semibold uppercase text-content-accent mb-5">
            {t('Nuestra flotilla')}
          </p>
          <h2 className="text-cdivoc-display-xs md:text-cdivoc-display-sm text-content text-balance">
            {t('Vehículos para')}{' '}
            <span className="text-content-accent">{t('cada ocasión')}</span>
          </h2>
          <p className="mt-6 text-cdivoc-body text-content-secondary-on-tint">
            {t('14 unidades certificadas, mantenidas con los más altos estándares de seguridad y confort.')}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {CATEGORIES.map(cat => (
            <div
              key={cat.tier}
              className="relative bg-white rounded-cdivoc-card overflow-hidden flex flex-col"
            >
              {/* Badge */}
              <span className={`absolute top-5 right-5 z-10 text-cdivoc-caption font-semibold uppercase px-3 py-1 rounded-cdivoc-badge ${cat.badgeColor}`}>
                {t(cat.badge)}
              </span>

              {/*
                * Vehicle image slot. Fixed 4:3 so the three cards stay aligned
                * whatever lands here; when the fleet photography arrives it drops
                * in as a single `img` with `h-full w-full object-cover` and the
                * layout does not move. Until then the slot carries the one number
                * a visitor actually scans for, rather than an apology for the
                * missing photo.
                */}
              <div className="aspect-[4/3] bg-divoc-sand flex flex-col items-center justify-center">
                <p className="text-cdivoc-display-sm text-content tabular-nums">{cat.seats}</p>
                <p className="text-cdivoc-caption uppercase text-content-secondary-on-tint mt-1">{t('pasajeros')}</p>
              </div>

              {/* Content */}
              <div className="p-8 flex flex-col flex-1">
                <h3 className="text-cdivoc-heading-sm text-content mb-1">{t(cat.tier)}</h3>
                {/* On the white card, `content-accent` is 5.60:1. */}
                <p className="text-cdivoc-body-sm text-content-accent font-medium mb-5">{cat.models}</p>

                <div className="flex items-center gap-5 mb-4">
                  <div className="flex items-center gap-2 text-content-secondary text-cdivoc-body-sm">
                    <Users className="w-4 h-4 shrink-0" />
                    {t(cat.capacity)}
                  </div>
                  <div className="flex items-center gap-2 text-content-secondary text-cdivoc-body-sm">
                    <Briefcase className="w-4 h-4 shrink-0" />
                    {t(cat.luggage)}
                  </div>
                </div>

                <p className="text-cdivoc-body-sm text-content-secondary mb-6">{t('Ideal')}: {t(cat.ideal)}</p>

                <ul className="space-y-2.5 mt-auto mb-7">
                  {cat.features.map(feat => (
                    <li key={feat} className="flex items-center gap-2.5 text-cdivoc-body-sm text-content-secondary">
                      <span className="w-1.5 h-1.5 rounded-full bg-divoc-gold shrink-0" />
                      {t(feat)}
                    </li>
                  ))}
                </ul>

                {/* Secondary CTA: the gold fill is reserved for the hero and the
                    navbar, so the card button takes the dark pill instead. */}
                <a
                  href="#reservar"
                  className="block w-full py-3.5 rounded-cdivoc-btn text-center text-cdivoc-body-sm font-semibold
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
