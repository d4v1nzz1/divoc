import { Target, Eye } from 'lucide-react'

const STATS = [
  { value: '10+', label: 'Años de experiencia' },
  { value: '11', label: 'Operadores certificados' },
  { value: '14', label: 'Unidades en flotilla' },
  { value: '98%', label: 'Clientes satisfechos' },
]

export default function AcercaDe() {
  return (
    <section id="acerca" className="bg-divoc-navy">
      <div className="max-w-7xl mx-auto px-6 lg:px-8 py-24">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">

          {/* Text */}
          <div>
            <p className="text-divoc-gold text-sm font-medium uppercase tracking-widest mb-4">Quiénes somos</p>
            <h2 className="font-display text-4xl md:text-5xl font-bold text-white leading-tight">
              Somos tu transporte{' '}
              <span className="gold-gradient-text">ejecutivo</span>
            </h2>
            <p className="mt-6 text-white/60 leading-relaxed">
              Empresa 100% juarense dedicada a brindar soluciones de traslados profesionales
              con conductores altamente capacitados con dominio del inglés y español, listos
              para atenderte en Ciudad Juárez y la región fronteriza.
            </p>

            {/* Stats */}
            <div className="mt-10 grid grid-cols-2 gap-4">
              {STATS.map(s => (
                <div key={s.label} className="bg-white/5 rounded-2xl p-5 border border-white/10">
                  <p className="font-display text-3xl font-bold gold-gradient-text">{s.value}</p>
                  <p className="text-white/50 text-sm mt-1">{s.label}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Mission / Vision cards */}
          <div className="space-y-5">
            <div className="bg-divoc-navy-2 rounded-2xl p-7 border border-white/10 shadow-lux">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-divoc-gold/10 flex items-center justify-center">
                  <Target className="w-5 h-5 text-divoc-gold" />
                </div>
                <h3 className="font-display font-semibold text-white text-lg">Misión</h3>
              </div>
              <p className="text-white/60 text-sm leading-relaxed">
                Brindar transporte seguro y confiable generando valor al viaje mediante una
                cultura de servicio y mejora continua de los procesos.
              </p>
            </div>

            <div className="bg-divoc-navy-2 rounded-2xl p-7 border border-white/10 shadow-lux">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-divoc-gold/10 flex items-center justify-center">
                  <Eye className="w-5 h-5 text-divoc-gold" />
                </div>
                <h3 className="font-display font-semibold text-white text-lg">Visión</h3>
              </div>
              <p className="text-white/60 text-sm leading-relaxed">
                Convertirnos en líderes del mercado ofreciendo un servicio excelente
                priorizando la satisfacción de nuestros clientes.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
