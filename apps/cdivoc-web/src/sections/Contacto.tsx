import { ArrowUpRight, ClipboardList, Mail, MapPin, Phone } from 'lucide-react'
import { useI18n } from '@/i18n'
import { CONTACT } from '@/lib/contact'
import '@/closing.css'

export default function Contacto() {
  const { t } = useI18n()
  const channels = [
    { Icon: Phone, label: 'Teléfono de oficina', value: CONTACT.phone, href: CONTACT.phoneHref, action: 'Hablar con coordinación', note: CONTACT.officeHours },
    { Icon: Mail, label: 'Correo de reservaciones', value: CONTACT.email, href: CONTACT.emailHref, action: 'Escribir a DIVOC', note: CONTACT.requestReception },
    { Icon: ClipboardList, label: 'Solicitud en línea', value: t('Cuéntenos su traslado'), href: '#reservar', action: 'Solicitar servicio', note: CONTACT.requestReception },
  ]

  return (
    <section id="contacto" aria-labelledby="contact-heading" className="divoc-assistance">
      <div className="divoc-assistance__scene" aria-hidden="true">
        <img src="/about/service.png" alt="" loading="lazy" width={1024} height={1536} />
      </div>
      <img src="/divoc-icon.svg" alt="" aria-hidden="true" className="divoc-assistance__mark" />
      <div className="divoc-closing-container divoc-assistance__layout">
        <div>
          <p className="divoc-closing-eyebrow"><span aria-hidden="true" />{t('Asistencia personal')}</p>
          <h2 id="contact-heading" className="divoc-assistance__heading">
            {t('Hay traslados que no caben')}<br className="hidden xl:block" />{' '}
            <span>{t('en un formulario.')}</span>
          </h2>
          <p className="divoc-assistance__intro">{t('El contacto directo es especialmente útil para itinerarios con varias etapas, transporte de grupos y acuerdos corporativos. Comparta su plan para coordinar los detalles con nuestro equipo.')}</p>
          <p className="divoc-assistance__invitation"><span aria-hidden="true" />{t('Puede escribirnos por correo o enviar su solicitud desde esta página.')}</p>
        </div>

        <div className="divoc-assistance__channels">
          {channels.map(({ Icon, label, value, href, action, note }) => (
            <a key={label} href={href} className="divoc-assistance__channel">
              <Icon aria-hidden="true" className="divoc-assistance__channel-icon" strokeWidth={1.5} />
              <div className="min-w-0">
                <p className="divoc-assistance__label">{t(label)}</p>
                <p className="divoc-assistance__value">{value}</p>
                {note && <p className="mt-2 text-sm leading-relaxed text-white/75">{t(note)}</p>}
              </div>
              <span className="divoc-assistance__action">{t(action)}<ArrowUpRight aria-hidden="true" className="h-4 w-4 shrink-0" /></span>
            </a>
          ))}
          <div className="divoc-assistance__coverage">
            <MapPin aria-hidden="true" className="divoc-assistance__channel-icon" strokeWidth={1.5} />
            <div><p>Ciudad Juárez · El Paso</p><p className="mt-2">{t(CONTACT.responseNotice)}</p><p className="mt-1">{t('Consulte disponibilidad y condiciones con nuestro equipo.')}</p></div>
          </div>
        </div>
      </div>
    </section>
  )
}
