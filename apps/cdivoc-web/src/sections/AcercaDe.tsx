import { useId } from 'react'
import { ArrowUpRight, Plus } from 'lucide-react'
import { useI18n } from '@/i18n'
import { companyPhotos } from '@/content/company'

const VALUES = [
  { id: 'mision', title: 'Misión', description: 'Cuidar el tiempo y la tranquilidad de nuestros clientes con traslados ejecutivos seguros, puntuales y coordinados, brindando atención profesional y cercana en cada viaje.' },
  { id: 'vision', title: 'Visión', description: 'Ser la primera opción de transporte ejecutivo en Ciudad Juárez y El Paso, reconocida por la confianza que inspiramos, la calidad del servicio y el cuidado de cada detalle.' },
]
const PHOTO_LABELS = { vehicles: 'Nuestras unidades', interiors: 'Nuestros interiores', team: 'Nuestro equipo' }

export default function AcercaDe() {
  const { t } = useI18n()
  const titleId = useId()

  return (
    <section id="acerca" aria-labelledby={titleId} className="bg-divoc-sand px-6 py-14 sm:py-16 lg:px-8">
      <div className="mx-auto max-w-cdivoc-page">
        <div className="grid items-start gap-8 lg:grid-cols-[1.15fr_1fr] lg:gap-16">
          <div>
            <p className="mb-4 flex items-center gap-4 text-xs font-medium uppercase tracking-[0.18em] text-content-accent">
              <span aria-hidden="true" className="h-px w-10 shrink-0 bg-current" />{t('Quiénes somos')}
            </p>
            <h2 id={titleId} className="max-w-xl text-[clamp(1.875rem,3vw,2.75rem)] font-medium leading-tight tracking-[-0.035em] text-divoc-navy">
              {t('Un equipo que cuida su viaje.')}
            </h2>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-content-secondary-on-tint">
              {t('Somos una empresa de Ciudad Juárez dedicada al transporte ejecutivo. Coordinamos sus traslados con atención bilingüe, profesional y cercana.')}
            </p>
            <a href="#reservar" className="mt-6 inline-flex min-h-12 items-center gap-6 rounded-cdivoc-btn bg-divoc-navy px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-divoc-navy-2">
              {t('Solicitar servicio')}<ArrowUpRight aria-hidden="true" className="h-4 w-4" />
            </a>
          </div>
          <div className="lg:pt-9">
            <h3 className="mb-3 text-xs font-medium uppercase tracking-[0.16em] text-content-accent">{t('Lo que nos guía')}</h3>
            <div className="divide-y divide-content-accent/25 border-y border-content-accent/25">
              {VALUES.map(value => (
                <details key={value.id} id={value.id} className="group">
                  <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-5 rounded-sm py-4 text-base font-medium text-divoc-navy [&::-webkit-details-marker]:hidden">
                    {t(value.title)}<Plus aria-hidden="true" className="h-4 w-4 shrink-0 transition-transform group-open:rotate-45 motion-reduce:transition-none" />
                  </summary>
                  <p className="pb-6 pr-6 text-sm leading-relaxed text-content-secondary-on-tint">{t(value.description)}</p>
                </details>
              ))}
            </div>
          </div>
        </div>
        {companyPhotos.length > 0 && <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {companyPhotos.map(photo => (
            <figure key={photo.id} className="min-w-0">
              <img src={photo.src} alt={t(photo.alt)} width={photo.width} height={photo.height} loading="lazy" decoding="async"
                className="aspect-[4/3] w-full rounded-[24px] object-cover" />
              <figcaption className="mt-3 text-sm font-medium text-divoc-navy">{t(PHOTO_LABELS[photo.id])}</figcaption>
            </figure>
          ))}
        </div>}
      </div>
    </section>
  )
}
