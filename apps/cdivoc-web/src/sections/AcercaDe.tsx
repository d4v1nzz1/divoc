import { Target, Eye } from 'lucide-react'
import { useI18n } from '@/i18n'

const STATS = [
  { value: '10+', label: 'Años de experiencia',       accent: 'bg-divoc-gold' },
  { value: '11',  label: 'Operadores certificados',   accent: 'bg-divoc-electric' },
  { value: '14',  label: 'Unidades en flotilla',       accent: 'bg-emerald-500' },
  { value: '98%', label: 'Clientes satisfechos',       accent: 'bg-divoc-gold-2' },
]

export default function AcercaDe() {
  const { t } = useI18n()
  return (
    <section id="acerca" className="bg-white">
      <div className="max-w-7xl mx-auto px-6 lg:px-8 py-24">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">

          {/* Text */}
          <div>
            {/* F1-style section marker */}
            <div className="flex items-center gap-3 mb-6">
              {/* The bar keeps `divoc-gold` — it is a non-text accent. The label does not:
                  gold renders 2.25:1 as text on white, `content-accent` renders 5.60:1. */}
              <span className="w-[3px] h-5 bg-divoc-gold rounded-full shrink-0" />
              <p className="text-xs font-bold uppercase tracking-widest text-content-accent">{t('Quiénes somos')}</p>
            </div>

            <h2 className="font-display text-4xl md:text-5xl font-bold text-divoc-navy leading-tight">
              {t('Somos su transporte')}{' '}
              <span className="gold-gradient-text">{t('ejecutivo')}</span>
            </h2>
            <p className="mt-6 text-slate-600 leading-relaxed">
              {t('Empresa 100% juarense dedicada a brindar soluciones de traslados profesionales con conductores altamente capacitados con dominio del inglés y español, listos para atenderle en Ciudad Juárez y la región fronteriza.')}
            </p>

            {/* Stats — KPI F1 style */}
            <div className="mt-10 grid grid-cols-2 gap-4">
              {STATS.map(s => (
                <div key={s.label} className="relative bg-white border border-slate-200 rounded-xl p-5 overflow-hidden">
                  <span className={`absolute top-0 left-0 right-0 h-[3px] ${s.accent}`} />
                  <p className="text-3xl font-bold text-divoc-navy tabular-nums mt-1">{s.value}</p>
                  <p className="text-xs text-slate-500 uppercase tracking-widest mt-1.5">{t(s.label)}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Mission / Vision — deliberadamente en navy oscuro para contraste */}
          <div className="space-y-5">
            <div className="bg-divoc-navy rounded-2xl p-7 border border-divoc-navy-2">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-divoc-gold/10 flex items-center justify-center">
                  <Target className="w-5 h-5 text-divoc-gold" />
                </div>
                <h3 className="font-display font-semibold text-white text-lg">{t('Misión')}</h3>
              </div>
              <p className="text-white/60 text-sm leading-relaxed">
                {t('Brindar transporte seguro y confiable generando valor al viaje mediante una cultura de servicio y mejora continua de los procesos.')}
              </p>
            </div>

            <div className="bg-divoc-navy rounded-2xl p-7 border border-divoc-navy-2">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-divoc-gold/10 flex items-center justify-center">
                  <Eye className="w-5 h-5 text-divoc-gold" />
                </div>
                <h3 className="font-display font-semibold text-white text-lg">{t('Visión')}</h3>
              </div>
              <p className="text-white/60 text-sm leading-relaxed">
                {t('Convertirnos en líderes del mercado ofreciendo un servicio excelente priorizando la satisfacción de nuestros clientes.')}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
