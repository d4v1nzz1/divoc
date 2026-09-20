import { useId } from 'react'
import { CalendarCheck2, Route } from 'lucide-react'
import { useI18n } from '@/i18n'

const BEFORE = [
  { Icon: CalendarCheck2, title: 'Su agenda marca el ritmo', body: 'Coordinamos horarios, vuelos y puntos de encuentro.' },
  { Icon: Route, title: 'Siempre sabe qué sigue', body: 'Información clara antes de salir y durante el servicio.' },
]

const DURING = [
  { title: 'Puede soltar el pendiente', body: 'Su traslado ya está coordinado.' },
  { title: 'Lo reciben como espera', body: 'Atención profesional, bilingüe y discreta.' },
  { title: 'Juárez y El Paso, conectados', body: 'Traslados fronterizos coordinados con su agenda.' },
]

function BrandArrows({ className }: { className: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 160 160" fill="currentColor" className={className}>
      <path d="M0 8h36l72 72-72 72H0l72-72L0 8Z" />
      <path d="M76 34h26l46 46-46 46H76l46-46-46-46Z" />
    </svg>
  )
}

export default function PorQueElegirnos() {
  const { t } = useI18n()
  const headingId = useId()

  return (
    <section id="porque" aria-labelledby={headingId} className="relative isolate overflow-hidden bg-white">
      <BrandArrows className="pointer-events-none absolute -right-8 top-4 -z-10 hidden h-80 w-80 text-divoc-gold/10 lg:block 2xl:right-12" />
      <div className="mx-auto max-w-[1800px] px-6 py-cdivoc-section sm:px-10 xl:px-[clamp(40px,5vw,96px)] xl:py-cdivoc-section-lg">
        <header className="relative mb-12 max-w-[1200px] sm:mb-16">
          <p className="mb-6 flex items-center gap-5 text-xs font-medium uppercase tracking-[0.2em] text-content-accent">
            <span aria-hidden="true" className="h-px w-12 shrink-0 bg-current" />
            <span>03 / {t('La experiencia DIVOC')}</span>
          </p>
          <h2 id={headingId} className="text-[clamp(2.125rem,3.65vw,4.25rem)] font-medium leading-[1.08] tracking-[-0.045em] text-divoc-navy">
            {t('Nos eligen por el traslado.')}
            <br />
            {t('Vuelven por la')}{' '}
            <span className="text-content-accent">{t('tranquilidad.')}</span>
          </h2>
          <p className="mt-5 max-w-[800px] text-base leading-relaxed text-content-secondary-on-tint md:text-lg">
            {t('Coordinamos horarios, rutas y puntos de encuentro.')}
            <br className="hidden sm:block" />{' '}
            {t('Usted puede seguir con su día.')}
          </p>
        </header>

        <div className="divoc-experience__steps">
          <div aria-hidden="true" className="divoc-experience__timeline"><i /><i /><i /></div>
          <article className="divoc-experience__step rounded-[28px] bg-divoc-sand p-7 2xl:p-9">
            <h3 className="text-xs font-medium uppercase tracking-[0.18em] text-content-accent">{t('Antes del viaje')}</h3>
            <ul className="mt-8 grid gap-6 sm:grid-cols-2 xl:grid-cols-1">
              {BEFORE.map(({ Icon, title, body }) => (
                <li key={title} className="flex gap-5 border-content-accent/20 first:border-0 max-sm:[&+li]:border-t max-sm:[&+li]:pt-6 xl:[&+li]:border-t xl:[&+li]:pt-6">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-divoc-gold/15 2xl:h-14 2xl:w-14">
                    <Icon aria-hidden="true" strokeWidth={1.5} className="h-6 w-6 text-content-accent" />
                  </span>
                  <div className="min-w-0">
                    <h4 className="text-lg font-semibold leading-snug tracking-[-0.025em] text-divoc-navy">{t(title)}</h4>
                    <p className="mt-2 text-sm leading-relaxed text-content-secondary-on-tint 2xl:text-base">{t(body)}</p>
                  </div>
                </li>
              ))}
            </ul>
          </article>

          <article className="divoc-experience__step divoc-experience__during isolate overflow-hidden rounded-[28px] bg-divoc-sand">
            <img src="/experience/passenger.png" alt="" width={1536} height={1024} loading="lazy" decoding="async" className="absolute inset-0 -z-20 h-full w-full object-cover object-[65%_center]" />
            <div aria-hidden="true" className="divoc-experience__photo-shade absolute inset-0 -z-10" />
            <div className="divoc-experience__during-copy relative p-7 2xl:p-9">
              <h3 className="text-xs font-medium uppercase tracking-[0.18em] text-content-accent">{t('Durante el trayecto')}</h3>
              <ul className="mt-8 divide-y divide-content-accent/20">
                {DURING.map(({ title, body }) => (
                  <li key={title} className="py-4 first:pt-0 last:pb-0">
                    <h4 className="text-lg font-semibold leading-snug tracking-[-0.025em] text-divoc-navy">{t(title)}</h4>
                    <p className="mt-1.5 text-sm leading-relaxed text-content-secondary-on-tint 2xl:text-base">{t(body)}</p>
                  </li>
                ))}
              </ul>
            </div>
          </article>

          <article className="divoc-experience__step relative overflow-hidden rounded-[28px] bg-divoc-navy p-7 text-white 2xl:p-9">
            <h3 className="text-xs font-medium uppercase tracking-[0.18em] text-white/85">{t('Después')}</h3>
            <p className="mt-9 max-w-[400px] text-[clamp(2rem,2.3vw,2.75rem)] font-medium leading-[1.12] tracking-[-0.035em]">
              {t('La próxima vez,')}<br />
              {t('piense en')}{' '}<span className="text-divoc-gold">DIVOC.</span>
            </p>
            <p className="relative z-10 mt-6 max-w-[330px] pb-16 text-base leading-relaxed text-white/75">
              {t('Para su siguiente vuelo, reunión o cruce: cuente con el equipo que ya conoce.')}
            </p>
            <BrandArrows className="pointer-events-none absolute bottom-6 right-7 h-20 w-20 text-white/15" />
          </article>
        </div>
      </div>
    </section>
  )
}
