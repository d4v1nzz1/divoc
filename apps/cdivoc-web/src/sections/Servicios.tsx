import { useId } from 'react'
import { ArrowUpRight, BriefcaseBusiness, Plane, Route, Users } from 'lucide-react'
import { useI18n } from '@/i18n'
import { CROSS_BORDER_NOTICE, SERVICES, type ServiceId } from '@/lib/services'

const ICONS = { airport: Plane, 'cross-border': Route, corporate: BriefcaseBusiness, groups: Users }

export default function Servicios({ onRequest, disabled }: { onRequest: (service: ServiceId) => void; disabled: boolean }) {
  const { t } = useI18n()
  const headingId = useId()

  return (
    <section id="servicios" aria-labelledby={headingId} className="bg-white px-6 py-14 sm:py-16 lg:px-8">
      <div className="mx-auto max-w-cdivoc-page">
        <p className="mb-4 flex items-center gap-4 text-xs font-medium uppercase tracking-[0.18em] text-content-accent">
          <span aria-hidden="true" className="h-px w-10 bg-current" />{t('Servicios')}
        </p>
        <h2 id={headingId} className="text-[clamp(1.875rem,3vw,2.75rem)] font-medium leading-tight tracking-[-0.035em] text-divoc-navy">{t('Un servicio para cada viaje')}</h2>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-content-secondary-on-tint">{t('Elija el tipo de traslado. Conservaremos su selección al iniciar la solicitud.')}</p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {SERVICES.map(service => {
            const Icon = ICONS[service.id]
            return (
              <article key={service.id} className="flex min-w-0 flex-col rounded-[24px] border border-line bg-divoc-sand/60 p-6">
                <Icon aria-hidden="true" strokeWidth={1.5} className="mb-6 h-7 w-7 text-content-accent" />
                <h3 className="text-xl font-semibold leading-snug tracking-tight text-divoc-navy">{t(service.title)}</h3>
                <p className="mt-3 text-sm leading-relaxed text-content-secondary-on-tint">{t(service.description)}</p>
                {service.id === 'cross-border' && <p className="mt-4 border-t border-content-accent/20 pt-3 text-xs leading-relaxed text-content-secondary-on-tint">{t(CROSS_BORDER_NOTICE)}</p>}
                <a href="#reservar" onClick={event => { if (disabled) event.preventDefault(); else onRequest(service.id) }} aria-disabled={disabled || undefined}
                  aria-label={t('Solicitar: {servicio}', { servicio: t(service.title) })}
                  className="mt-auto flex min-h-12 items-center justify-between gap-3 pt-6 text-sm font-semibold text-divoc-navy underline-offset-4 hover:underline aria-disabled:cursor-wait aria-disabled:opacity-50">
                  {t('Solicitar servicio')}<ArrowUpRight aria-hidden="true" className="h-4 w-4 shrink-0" />
                </a>
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}
