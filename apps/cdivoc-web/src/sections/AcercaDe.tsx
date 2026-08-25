import { Target, Eye } from 'lucide-react'
import { useI18n } from '@/i18n'

const STATS = [
  { value: '10+', label: 'Años de experiencia' },
  { value: '11',  label: 'Operadores certificados' },
  { value: '14',  label: 'Unidades en flotilla' },
  { value: '98%', label: 'Clientes satisfechos' },
]

export default function AcercaDe() {
  const { t } = useI18n()
  return (
    <section id="acerca" className="bg-divoc-sand">
      <div className="max-w-cdivoc-page mx-auto px-6 lg:px-8 py-cdivoc-section lg:py-cdivoc-section-lg">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">

          {/* Text */}
          <div>
            {/*
              * Gold renders 2.25:1 as text on any light surface; `content-accent`
              * (#7F6425) is the token that carries the brand warmth legibly —
              * 4.98:1 on this sand canvas.
              */}
            <p className="text-cdivoc-caption font-semibold uppercase text-content-accent mb-5">
              {t('Quiénes somos')}
            </p>

            <h2 className="text-cdivoc-display-xs md:text-cdivoc-display-sm text-content text-balance">
              {t('Somos su transporte')}{' '}
              <span className="text-content-accent">{t('ejecutivo')}</span>
            </h2>
            {/* `content-secondary` is only cleared for white and slate-50; on a
                tinted surface the on-tint token (#475569, 6.72:1) is the one. */}
            <p className="mt-6 text-cdivoc-body text-content-secondary-on-tint">
              {t('Empresa 100% juarense dedicada a brindar soluciones de traslados profesionales con conductores altamente capacitados con dominio del inglés y español, listos para atenderle en Ciudad Juárez y la región fronteriza.')}
            </p>

            {/* Stats */}
            <div className="mt-12 grid grid-cols-2 gap-4">
              {STATS.map(s => (
                <div key={s.label} className="bg-white rounded-cdivoc-card p-6">
                  <p className="text-cdivoc-heading-lg text-content tabular-nums">{s.value}</p>
                  {/* The card is white, so plain `content-secondary` (4.76:1) applies. */}
                  <p className="text-cdivoc-caption uppercase text-content-secondary mt-2">{t(s.label)}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Mission / Vision — dark cards, deliberately, to break the tint */}
          <div className="space-y-5">
            <div className="bg-divoc-navy rounded-cdivoc-card p-8">
              <div className="flex items-center gap-3 mb-5">
                <div className="w-11 h-11 rounded-cdivoc-badge bg-divoc-gold/15 flex items-center justify-center shrink-0">
                  <Target className="w-5 h-5 text-divoc-gold" />
                </div>
                <h3 className="text-cdivoc-subheading font-semibold text-white">{t('Misión')}</h3>
              </div>
              <p className="text-cdivoc-body-sm text-white/70 leading-relaxed">
                {t('Brindar transporte seguro y confiable generando valor al viaje mediante una cultura de servicio y mejora continua de los procesos.')}
              </p>
            </div>

            <div className="bg-divoc-navy rounded-cdivoc-card p-8">
              <div className="flex items-center gap-3 mb-5">
                <div className="w-11 h-11 rounded-cdivoc-badge bg-divoc-gold/15 flex items-center justify-center shrink-0">
                  <Eye className="w-5 h-5 text-divoc-gold" />
                </div>
                <h3 className="text-cdivoc-subheading font-semibold text-white">{t('Visión')}</h3>
              </div>
              <p className="text-cdivoc-body-sm text-white/70 leading-relaxed">
                {t('Convertirnos en líderes del mercado ofreciendo un servicio excelente priorizando la satisfacción de nuestros clientes.')}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
