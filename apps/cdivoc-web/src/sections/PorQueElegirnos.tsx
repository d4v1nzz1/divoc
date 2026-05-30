import { ShieldCheck, Clock, Globe2, Star, Users, Car } from 'lucide-react'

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
    body: 'Servicio disponible las 24 horas, los 365 días del año. Nuestro equipo siempre está listo para atenderlo.',
  },
  {
    icon: Car,
    title: 'Cruce Fronterizo',
    body: 'Especialistas en la dinámica fronteriza Juárez–El Paso. Experiencia en puentes internacionales y aduanas.',
  },
]

export default function PorQueElegirnos() {
  return (
    <section id="porque" className="bg-divoc-navy-2">
      <div className="max-w-7xl mx-auto px-6 lg:px-8 py-24">

        <div className="text-center max-w-2xl mx-auto mb-16">
          <p className="text-divoc-gold text-sm font-medium uppercase tracking-widest mb-4">Nuestras ventajas</p>
          <h2 className="font-display text-4xl md:text-5xl font-bold text-white leading-tight">
            Por qué elegir{' '}
            <span className="gold-gradient-text">DIVOC</span>
          </h2>
          <p className="mt-5 text-white/50 leading-relaxed">
            No somos solo un servicio de transporte. Somos su socio de movilidad profesional en la frontera.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {FEATURES.map(f => {
            const Icon = f.icon
            return (
              <div
                key={f.title}
                className="group bg-divoc-navy rounded-2xl p-7 border border-white/8 hover:border-divoc-gold/30 transition-all duration-300 hover:shadow-lux"
              >
                <div className="w-12 h-12 rounded-xl bg-divoc-gold/10 group-hover:bg-divoc-gold/20 transition flex items-center justify-center mb-5">
                  <Icon className="w-6 h-6 text-divoc-gold" />
                </div>
                <h3 className="font-display font-semibold text-white text-lg mb-3">{f.title}</h3>
                <p className="text-white/50 text-sm leading-relaxed">{f.body}</p>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
