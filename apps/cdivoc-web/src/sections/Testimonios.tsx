import { useId } from 'react'
import { Quote } from 'lucide-react'
import { useI18n } from '@/i18n'
import { testimonials, type PublicTestimonial } from '@/content/company'

export default function Testimonios({ entries = testimonials }: { entries?: readonly PublicTestimonial[] }) {
  const { t } = useI18n()
  const headingId = useId()
  const visible = entries.filter(entry => entry.quote.trim())
  if (visible.length === 0) return null

  return (
    <section id="testimonios" aria-labelledby={headingId} className="bg-divoc-sand px-6 py-14 sm:py-16 lg:px-8">
      <div className="mx-auto max-w-cdivoc-page">
        <p className="mb-4 text-xs font-medium uppercase tracking-[0.18em] text-content-accent">{t('Testimonios')}</p>
        <h2 id={headingId} className="text-[clamp(1.875rem,3vw,2.75rem)] font-medium leading-tight tracking-[-0.035em] text-divoc-navy">{t('Experiencias de viaje')}</h2>
        <div className="mt-8 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {visible.map(entry => (
            <figure key={entry.id} className="flex min-w-0 flex-col rounded-[24px] border border-line bg-white p-6 sm:p-7">
              <Quote aria-hidden="true" strokeWidth={1.5} className="mb-5 h-6 w-6 text-content-accent" />
              <blockquote lang={entry.language} className="whitespace-pre-line break-words text-base leading-relaxed text-divoc-navy">{entry.quote}</blockquote>
              <figcaption className="mt-auto pt-6 text-xs leading-relaxed text-content-secondary-on-tint">{t('Opinión compartida de forma anónima')}</figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  )
}
