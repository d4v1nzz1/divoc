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
    <section id="porque" className="bg-slate-50">
      <div className="max-w-7xl mx-auto px-6 lg:px-8 py-24">

        <div className="text-center max-w-2xl mx-auto mb-16">
          <div className="flex items-center justify-center gap-3 mb-6">
            <span className="w-[3px] h-5 bg-divoc-gold rounded-full shrink-0" />
            {/* On slate-50: gold is 2.15:1 as text, `content-accent` is 5.35:1. */}
            <p className="text-xs font-bold uppercase tracking-widest text-content-accent">{t('Nuestras ventajas')}</p>
            <span className="w-[3px] h-5 bg-divoc-gold rounded-full shrink-0" />
          </div>
          <h2 className="font-display text-4xl md:text-5xl font-bold text-divoc-navy leading-tight">
            {t('Por qué elegir')}{' '}
            <span className="gold-gradient-text">DIVOC</span>
          </h2>
          <p className="mt-5 text-slate-500 leading-relaxed">
            {t('No somos solo un servicio de transporte. Somos su socio de movilidad profesional en la frontera.')}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {FEATURES.map(f => {
            const Icon = f.icon
            return (
              <div
                key={f.title}
                className="group bg-white border border-slate-200 rounded-xl p-6
                           border-l-4 border-l-transparent hover:border-l-divoc-gold
                           hover:shadow-lux transition-all duration-300"
              >
                <div className="w-11 h-11 rounded-xl bg-divoc-gold/10 group-hover:bg-divoc-gold/20 transition flex items-center justify-center mb-5">
                  <Icon className="w-5 h-5 text-divoc-gold" />
                </div>
                <h3 className="font-display font-semibold text-divoc-navy text-base mb-2">{t(f.title)}</h3>
                <p className="text-slate-500 text-sm leading-relaxed">{t(f.body)}</p>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
