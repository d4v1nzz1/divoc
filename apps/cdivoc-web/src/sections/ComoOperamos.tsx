import { useId } from 'react'
import { ArrowRight } from 'lucide-react'
import { useI18n } from '@/i18n'

const STEPS = [
  { title: 'Envíe su solicitud', body: 'Indique origen, destino, fecha, pasajeros y sus datos de contacto.' },
  { title: 'Reciba disponibilidad y cotización', body: 'Nuestro equipo revisa su viaje y le contacta con la disponibilidad y la tarifa.' },
  { title: 'Confirme su servicio', body: 'Una vez aceptada la cotización, coordinamos con usted la confirmación y los detalles de recogida.' },
]

export default function ComoOperamos() {
  const { t } = useI18n()
  const headingId = useId()

  return (
    <section id="como-operamos" aria-labelledby={headingId} className="bg-divoc-sand px-6 py-12 sm:py-16 lg:px-8">
      <div className="mx-auto max-w-cdivoc-page">
        <h2 id={headingId} className="text-[clamp(1.75rem,3vw,2.75rem)] font-medium leading-tight tracking-[-0.035em] text-divoc-navy">
          {t('De su solicitud a la confirmación')}
        </h2>
        <ol className="mt-8 grid gap-8 md:grid-cols-3">
          {STEPS.map(({ title, body }, index) => (
            <li key={title} className="border-t border-content-accent/30 pt-5">
              <span aria-hidden="true" className="text-sm font-semibold text-content-accent">0{index + 1}</span>
              <h3 className="mt-3 text-lg font-semibold leading-snug text-divoc-navy">{t(title)}</h3>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-content-secondary-on-tint">{t(body)}</p>
            </li>
          ))}
        </ol>
        <div className="mt-8 flex flex-wrap items-center justify-between gap-5 border-t border-content-accent/20 pt-6">
          <p className="max-w-2xl text-sm leading-relaxed text-content-secondary-on-tint">
            {t('Enviar la solicitud no confirma el servicio ni genera un cobro.')}
          </p>
          <a href="#reservar" className="divoc-button-primary">
            {t('Solicitar servicio')}<ArrowRight aria-hidden="true" className="h-4 w-4" />
          </a>
        </div>
      </div>
    </section>
  )
}
