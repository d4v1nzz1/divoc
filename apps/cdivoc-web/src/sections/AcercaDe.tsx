import { useId, useState } from 'react'
import { ArrowUpRight, Plus, X } from 'lucide-react'
import { useI18n } from '@/i18n'

interface ValueCardProps {
  title: string
  description: string
  image: string
  tone: 'navy' | 'gold'
  className?: string
}

function ValueCard({ title, description, image, tone, className = '' }: ValueCardProps) {
  const [revealed, setRevealed] = useState(false)
  const descriptionId = useId()

  return (
    <button
      type="button"
      aria-label={title}
      aria-expanded={revealed}
      aria-controls={descriptionId}
      onPointerEnter={event => {
        if (event.pointerType === 'mouse') setRevealed(true)
      }}
      onPointerLeave={event => {
        if (event.pointerType === 'mouse') setRevealed(false)
      }}
      onFocus={event => {
        if (event.currentTarget.matches(':focus-visible')) setRevealed(true)
      }}
      onBlur={() => setRevealed(false)}
      onClick={() => setRevealed(value => !value)}
      onKeyDown={event => {
        if (event.key === 'Escape') setRevealed(false)
      }}
      className={`relative isolate z-10 min-h-[252px] overflow-hidden rounded-[24px] border-2 border-divoc-sand bg-divoc-navy text-left shadow-[0_14px_36px_-24px_rgba(11,27,43,0.45)] focus-visible:outline-divoc-gold focus-visible:outline-offset-4 ${className}`}
    >
      <img src={image} alt="" width={1536} height={1024} loading="lazy" decoding="async" className="absolute inset-0 -z-20 h-full w-full object-cover" />
      <span aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-divoc-navy/80 via-transparent to-transparent" />
      <span aria-hidden="true" className={`absolute bottom-5 left-6 text-xl font-semibold text-white transition-opacity duration-300 motion-reduce:transition-none ${revealed ? 'opacity-0' : 'opacity-100'}`}>
        {title}
      </span>
      <span
        id={descriptionId}
        aria-hidden={!revealed}
        className={`relative flex min-h-[252px] h-full flex-col justify-center px-6 py-12 transition-opacity duration-300 motion-reduce:transition-none ${tone === 'navy' ? 'bg-divoc-navy/95 text-white' : 'bg-divoc-gold/95 text-divoc-navy'} ${revealed ? 'opacity-100' : 'opacity-0'}`}
      >
        <span className={`mb-3 block text-xl font-semibold ${tone === 'navy' ? 'text-divoc-gold' : 'text-divoc-navy'}`}>{title}</span>
        <span className="block text-sm leading-relaxed">{description}</span>
      </span>
      <span aria-hidden="true" className={`absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full border ${revealed && tone === 'gold' ? 'border-divoc-navy/40 text-divoc-navy' : 'border-white/70 bg-divoc-navy/30 text-white'}`}>
        {revealed ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
      </span>
    </button>
  )
}

export default function AcercaDe() {
  const { t } = useI18n()
  const titleId = useId()

  return (
    <section id="acerca" aria-labelledby={titleId} className="relative isolate overflow-hidden bg-divoc-sand">
      <div aria-hidden="true" className="pointer-events-none absolute -right-8 top-8 -z-10 h-[360px] w-[360px] bg-divoc-gold opacity-[0.14] [mask-image:url('/divoc-icon.svg')] [mask-repeat:no-repeat] [mask-size:contain] md:h-[440px] md:w-[440px]" />
      <div className="mx-auto max-w-[1800px] px-6 py-cdivoc-section sm:px-10 xl:px-[clamp(40px,5vw,96px)] xl:py-cdivoc-section-lg">
        <div className="grid items-center gap-12 xl:grid-cols-[0.39fr_0.61fr] xl:gap-9">
          <div className="xl:border-r xl:border-content-accent/70 xl:py-3 xl:pr-9">
            <p className="mb-6 flex items-center gap-5 text-xs font-semibold uppercase tracking-[0.24em] text-divoc-navy sm:text-sm">
              <span aria-hidden="true" className="h-px w-12 shrink-0 bg-content-accent" />
              <span>01 / {t('Quiénes somos')}</span>
            </p>
            <h2 id={titleId} className="max-w-[620px] text-[clamp(2.5rem,4.5vw,5rem)] font-semibold leading-[0.99] tracking-[-0.055em] text-content">
              {t('Somos su transporte')}{' '}
              <span className="block text-content-accent">{t('ejecutivo')}</span>
            </h2>
            <p className="mt-7 max-w-[600px] text-base leading-relaxed text-content-secondary-on-tint 2xl:text-lg">
              {t('Empresa 100% juarense dedicada a brindar soluciones de traslados profesionales con conductores altamente capacitados con dominio del inglés y español, listos para atenderle en Ciudad Juárez y la región fronteriza.')}
            </p>
            <a href="#reservar" className="mt-8 inline-flex min-h-12 items-center gap-8 rounded-cdivoc-btn bg-divoc-navy px-6 py-4 text-sm font-semibold text-white transition-colors hover:bg-divoc-navy-2 motion-reduce:transition-none">
              {t('Reservar servicio')}
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>

          <div className="divoc-about-collage">
            <div className="divoc-about-collage__main relative isolate min-h-[400px] overflow-hidden rounded-[28px] bg-divoc-navy shadow-[0_20px_50px_-30px_rgba(11,27,43,0.4)]">
              <img src="/about/service.png" alt="" width={1024} height={1536} loading="lazy" decoding="async" className="absolute inset-0 -z-20 h-full w-full object-cover object-[center_75%]" />
              <div className="absolute inset-0 -z-10 bg-divoc-navy/20" />
              <div className="absolute left-0 top-0 w-[70%] p-7 sm:p-8 2xl:p-10">
                <img src="/divoc-wordmark.svg" alt="DIVOC" width={347} height={88} className="h-auto w-full max-w-[270px] brightness-0 invert drop-shadow-lg" />
              </div>
            </div>
            <ValueCard
              title={t('Misión')}
              description={t('Brindar transporte seguro y confiable generando valor al viaje mediante una cultura de servicio y mejora continua de los procesos.')}
              image="/about/mission.png"
              tone="navy"
              className="divoc-about-collage__mission"
            />
            <ValueCard
              title={t('Visión')}
              description={t('Convertirnos en líderes del mercado ofreciendo un servicio excelente priorizando la satisfacción de nuestros clientes.')}
              image="/about/vision.png"
              tone="gold"
              className="divoc-about-collage__vision"
            />
          </div>
        </div>
      </div>
    </section>
  )
}
