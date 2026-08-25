import { ShieldCheck, Clock, Globe2, Star, Users, Car } from 'lucide-react'
import { useI18n } from '@/i18n'

const FEATURES = [
  {
    icon: ShieldCheck,
    title: 'Seguridad Garantizada',
    body: 'Vehículos con GPS en tiempo real, conductores verificados y pólizas de seguro de pasajeros en cada viaje.',
  },
  {
    icon: Clock,
    title: 'Puntualidad Total',
    body: 'Monitoreo de vuelos y cruces fronterizos para ajustar horarios automáticamente. Nunca lo dejaremos esperando.',
  },
  {
    icon: Globe2,
    title: 'Bilingüe Inglés–Español',
    body: 'Todos nuestros conductores se comunican fluidamente en inglés y español para atender ejecutivos internacionales.',
  },
  {
    icon: Star,
    title: 'Flota Ejecutiva',
    body: 'Sedanes, SUVs y vans premium meticulosamente mantenidos para brindar la máxima comodidad en cada traslado.',
  },
  {
    icon: Users,
    title: 'Atención 24 / 7',
    body: 'Servicio disponible las 24 horas, los 365 días del año. Nuestro equipo siempre está listo para atenderle.',
  },
  {
    icon: Car,
    title: 'Cruce Fronterizo',
    body: 'Especialistas en la dinámica fronteriza Juárez–El Paso. Experiencia en puentes internacionales y aduanas.',
  },
]

export default function PorQueElegirnos() {
  const { t } = useI18n()
  return (
    <section id="porque" className="bg-white">
      <div className="max-w-cdivoc-page mx-auto px-6 lg:px-8 py-cdivoc-section lg:py-cdivoc-section-lg">

        <div className="max-w-2xl mb-16">
          {/* On white, `content-accent` renders 5.60:1. */}
          <p className="text-cdivoc-caption font-semibold uppercase text-content-accent mb-5">
            {t('Nuestras ventajas')}
          </p>
          <h2 className="text-cdivoc-display-xs md:text-cdivoc-display-sm text-content text-balance">
            {t('Por qué elegir')}{' '}
            <span className="text-content-accent">DIVOC</span>
          </h2>
          <p className="mt-6 text-cdivoc-body text-content-secondary">
            {t('No somos solo un servicio de transporte. Somos su socio de movilidad profesional en la frontera.')}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {FEATURES.map(f => {
            const Icon = f.icon
            return (
              /*
               * No shadow and no border: the card is legible as a card because of
               * its tint and its 36px corner. The only hover affordance is the
               * icon chip deepening, which needs no elevation to read.
               */
              <div key={f.title} className="group bg-divoc-sand rounded-cdivoc-card p-8">
                <div className="w-11 h-11 rounded-cdivoc-badge bg-divoc-gold/15 group-hover:bg-divoc-gold/30 transition-colors duration-300 flex items-center justify-center mb-6">
                  <Icon className="w-5 h-5 text-divoc-gold" />
                </div>
                <h3 className="text-cdivoc-heading-sm text-content mb-3">{t(f.title)}</h3>
                {/* Sand is a tint, so the on-tint secondary token (6.72:1) applies. */}
                <p className="text-cdivoc-body-sm text-content-secondary-on-tint leading-relaxed">{t(f.body)}</p>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
