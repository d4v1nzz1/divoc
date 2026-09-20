import { ArrowUpRight, Mail, MapPin, Phone } from 'lucide-react'
import { useI18n } from '@/i18n'
import { CONTACT } from '@/lib/contact'
import '@/closing.css'

export default function Contacto() {
  const { t } = useI18n()
  const channels = [
    { Icon: Phone, label: 'Coordinación directa', value: CONTACT.phone, href: CONTACT.phoneHref, action: 'Hablar con coordinación' },
    { Icon: Mail, label: 'Correo', value: CONTACT.email, href: CONTACT.emailHref, action: 'Escribir a DIVOC' },
  ]

  return (
    <section id="contacto" aria-labelledby="contact-heading" className="divoc-assistance">
      <div className="divoc-assistance__scene" aria-hidden="true">
        <img src="/about/service.png" alt="" loading="lazy" width={1024} height={1536} />
      </div>
      <img src="/divoc-icon.svg" alt="" aria-hidden="true" className="divoc-assistance__mark" />
      <div className="divoc-closing-container divoc-assistance__layout">
        <div>
          <p className="divoc-closing-eyebrow"><span aria-hidden="true" />06 / {t('Asistencia personal')}</p>
          <h2 id="contact-heading" className="divoc-assistance__heading">
            {t('Hay traslados que no caben')}<br className="hidden xl:block" />{' '}
            <span>{t('en un formulario.')}</span>
          </h2>
          <p className="divoc-assistance__intro">{t('Itinerarios complejos, múltiples pasajeros, cruces fronterizos o servicios corporativos. Cuando hace falta contexto, nuestro equipo coordina directamente con usted.')}</p>
          <p className="divoc-assistance__invitation"><span aria-hidden="true" />{t('Si es sencillo, resérvelo. Si requiere contexto, hablemos.')}</p>
        </div>

        <div className="divoc-assistance__channels">
          {channels.map(({ Icon, label, value, href, action }) => (
            <a key={label} href={href} className="divoc-assistance__channel">
              <Icon aria-hidden="true" className="divoc-assistance__channel-icon" strokeWidth={1.5} />
              <div className="min-w-0">
                <p className="divoc-assistance__label">{t(label)}</p>
                <p className="divoc-assistance__value">{value}</p>
              </div>
              <span className="divoc-assistance__action">{t(action)}<ArrowUpRight aria-hidden="true" className="h-4 w-4 shrink-0" /></span>
            </a>
          ))}
          <div className="divoc-assistance__coverage">
            <MapPin aria-hidden="true" className="divoc-assistance__channel-icon" strokeWidth={1.5} />
            <div><p>Ciudad Juárez · El Paso</p><p className="mt-2 flex items-baseline gap-2.5"><span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-divoc-gold" />{t('Disponibilidad: 24 horas · 365 días')}</p></div>
          </div>
        </div>
      </div>
    </section>
  )
}
