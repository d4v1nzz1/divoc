import { useState, type FormEvent } from 'react'
import { Phone, Mail, MapPin, Clock, Loader2, CheckCircle2 } from 'lucide-react'
import { useI18n } from '@/i18n'

const CONTACT_ITEMS = [
  { icon: Phone, label: 'Teléfono',       value: '(656) 611 4296',               href: 'tel:6566114296' },
  { icon: Mail,  label: 'Correo',         value: 'reservaciones@cdivoc.com',     href: 'mailto:reservaciones@cdivoc.com' },
  {
    icon: MapPin, label: 'Dirección',
    value: 'Calle Jardín #9585, Local C\nCol. Partido Senecú · Parque Industrial Bermúdez\nCd. Juárez, Chihuahua',
    href: undefined,
  },
  { icon: Clock, label: 'Disponibilidad', value: 'Servicio 24 horas\nLos 365 días del año', href: undefined },
]

const INPUT_BASE = 'w-full bg-white border rounded-cdivoc-input px-4 py-3.5 text-content placeholder-content-secondary text-cdivoc-body-sm focus:outline-none focus:ring-2 focus:ring-focus focus:ring-offset-2 focus:border-focus transition'
/**
 * SC 1.4.11 asks 3:1 of the visual boundary of a control. `slate-300` gave
 * 1.48:1 and its `slate-400` hover 2.56:1 — both fail. `line-control` (#64748B)
 * is 4.76:1 on the white field, and `content` (#0F172A) 17.85:1 on hover.
 */
const INPUT_OK  = 'border-line-control hover:border-content'
/** `red-400` was 2.77:1 on white and failed 1.4.11; `status-danger` (#B91C1C) is 6.47:1. */
const INPUT_ERR = 'border-status-danger'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type ContactStatus = 'idle' | 'loading' | 'success' | 'error'
type ContactField = 'name' | 'email' | 'message'
type ContactErrors = Partial<Record<ContactField, string>>

/** Espeja el contrato de `/api/public/contact` (name 2-100, email, message 10-2000). */
function validateContact(name: string, email: string, message: string): ContactErrors {
  const errors: ContactErrors = {}
  const trimmedName = name.trim()
  const trimmedEmail = email.trim()
  const trimmedMessage = message.trim()

  if (trimmedName.length < 2) errors.name = 'Indique su nombre (mínimo 2 caracteres).'
  else if (trimmedName.length > 100) errors.name = 'El nombre no puede exceder 100 caracteres.'

  if (!EMAIL_PATTERN.test(trimmedEmail)) errors.email = 'Indique un correo electrónico válido.'

  if (trimmedMessage.length < 10) errors.message = 'Escriba su mensaje (mínimo 10 caracteres).'
  else if (trimmedMessage.length > 2000) errors.message = 'El mensaje no puede exceder 2,000 caracteres.'

  return errors
}

export default function Contacto() {
  const { t } = useI18n()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [status, setStatus] = useState<ContactStatus>('idle')
  const [errorMsg, setErrorMsg] = useState('')
  const [errors, setErrors] = useState<ContactErrors>({})

  function clearError(field: ContactField) {
    setErrors(prev => {
      if (!prev[field]) return prev
      const next = { ...prev }
      delete next[field]
      return next
    })
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const fieldErrors = validateContact(name, email, message)
    if (Object.keys(fieldErrors).length > 0) {
      setErrors(fieldErrors)
      setStatus('idle')
      setErrorMsg('')
      return
    }
    setErrors({})
    setStatus('loading'); setErrorMsg('')
    try {
      const res = await fetch('/api/public/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), email: email.trim(), message: message.trim() }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({})) as { message?: string }
        throw new Error(body.message ?? `Error ${res.status}`)
      }
      setStatus('success')
    } catch (err) {
      setStatus('error')
      setErrorMsg(err instanceof Error ? err.message : 'Ocurrió un error. Intente de nuevo.')
    }
  }

  return (
    <section id="contacto" className="bg-divoc-sand">
      <div className="max-w-cdivoc-page mx-auto px-6 lg:px-8 py-cdivoc-section lg:py-cdivoc-section-lg">

        <div className="max-w-2xl mb-16">
          <p className="text-cdivoc-caption font-semibold uppercase text-content-accent mb-5">{t('Contáctenos')}</p>
          <h2 className="text-cdivoc-display-xs md:text-cdivoc-display-sm text-content text-balance">
            {t('Estamos para')}{' '}
            <span className="text-content-accent">{t('servirle')}</span>
          </h2>
          <p className="mt-6 text-cdivoc-body text-content-secondary-on-tint">
            {t('¿Tiene preguntas o necesita información adicional? Con gusto le atendemos.')}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">

          {/* Contact info cards */}
          <div className="space-y-4">
            {CONTACT_ITEMS.map(item => {
              const Icon = item.icon
              const card = (
                <div className="bg-white rounded-cdivoc-card p-6 flex items-start gap-4 h-full">
                  <div className="w-11 h-11 rounded-cdivoc-badge bg-divoc-gold/15 flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5 text-divoc-gold" />
                  </div>
                  <div>
                    <p className="text-cdivoc-caption font-semibold uppercase text-content-secondary mb-1.5">{t(item.label)}</p>
                    <p className="text-content text-cdivoc-body-sm font-medium leading-relaxed whitespace-pre-line">{t(item.value)}</p>
                  </div>
                </div>
              )
              return item.href ? (
                <a key={item.label} href={item.href} className="block rounded-cdivoc-card">
                  {card}
                </a>
              ) : (
                <div key={item.label}>{card}</div>
              )
            })}
          </div>

          {/* Contact form */}
          <div className="bg-white rounded-cdivoc-card p-8">
            {status === 'success' ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-8">
                <div className="w-16 h-16 rounded-full bg-divoc-gold/15 flex items-center justify-center mb-5">
                  <CheckCircle2 className="w-8 h-8 text-divoc-gold" />
                </div>
                <h3 className="text-cdivoc-subheading font-semibold text-content mb-2">{t('¡Mensaje enviado!')}</h3>
                <p className="text-content-secondary text-cdivoc-body-sm leading-relaxed max-w-xs mb-6">
                  {t('Le responderemos a la brevedad posible a su correo electrónico.')}
                </p>
                <button
                  onClick={() => { setStatus('idle'); setName(''); setEmail(''); setMessage(''); setErrors({}) }}
                  className="text-cdivoc-body-sm text-content-accent hover:text-content transition underline underline-offset-4 rounded-sm"
                >
                  {t('Enviar otro mensaje')}
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate className="space-y-5">
                <h3 className="text-cdivoc-subheading font-semibold text-content mb-6">{t('Envíenos un mensaje')}</h3>

                <div>
                  <label htmlFor="contacto-nombre" className="block text-cdivoc-body-sm font-medium text-content mb-2">
                    {t('Nombre')} <span className="text-content-accent">*</span>
                  </label>
                  <input
                    id="contacto-nombre"
                    name="name"
                    type="text"
                    value={name}
                    onChange={e => { setName(e.target.value); clearError('name') }}
                    required
                    aria-required="true"
                    aria-invalid={errors.name ? true : undefined}
                    aria-describedby={errors.name ? 'contacto-nombre-error' : undefined}
                    placeholder={t('Su nombre completo')}
                    className={`${INPUT_BASE} ${errors.name ? INPUT_ERR : INPUT_OK}`}
                  />
                  {errors.name && (
                    <p id="contacto-nombre-error" role="alert" className="mt-2 text-cdivoc-body-sm text-status-danger">{t(errors.name)}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="contacto-email" className="block text-cdivoc-body-sm font-medium text-content mb-2">
                    {t('Correo electrónico')} <span className="text-content-accent">*</span>
                  </label>
                  <input
                    id="contacto-email"
                    name="email"
                    type="email"
                    value={email}
                    onChange={e => { setEmail(e.target.value); clearError('email') }}
                    required
                    aria-required="true"
                    aria-invalid={errors.email ? true : undefined}
                    aria-describedby={errors.email ? 'contacto-email-error' : undefined}
                    placeholder="correo@empresa.com"
                    className={`${INPUT_BASE} ${errors.email ? INPUT_ERR : INPUT_OK}`}
                  />
                  {errors.email && (
                    <p id="contacto-email-error" role="alert" className="mt-2 text-cdivoc-body-sm text-status-danger">{t(errors.email)}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="contacto-mensaje" className="block text-cdivoc-body-sm font-medium text-content mb-2">
                    {t('Mensaje')} <span className="text-content-accent">*</span>
                  </label>
                  <textarea
                    id="contacto-mensaje"
                    name="message"
                    value={message}
                    onChange={e => { setMessage(e.target.value); clearError('message') }}
                    required
                    aria-required="true"
                    aria-invalid={errors.message ? true : undefined}
                    aria-describedby={errors.message ? 'contacto-mensaje-error' : undefined}
                    rows={5}
                    placeholder={t('¿En qué podemos ayudarle?')}
                    className={`${INPUT_BASE} resize-none ${errors.message ? INPUT_ERR : INPUT_OK}`}
                  />
                  {errors.message && (
                    <p id="contacto-mensaje-error" role="alert" className="mt-2 text-cdivoc-body-sm text-status-danger">{t(errors.message)}</p>
                  )}
                </div>

                {status === 'error' && (
                  <p role="alert" className="text-cdivoc-body-sm text-status-danger">{errorMsg}</p>
                )}

                <button
                  type="submit"
                  disabled={status === 'loading'}
                  className="w-full py-3.5 rounded-cdivoc-btn bg-divoc-navy text-white font-semibold text-cdivoc-body-sm
                             hover:bg-divoc-navy-2 transition disabled:opacity-50 disabled:cursor-not-allowed
                             flex items-center justify-center gap-2"
                >
                  {status === 'loading'
                    ? <><Loader2 className="w-4 h-4 animate-spin" />{t('Enviando…')}</>
                    : t('Enviar mensaje')
                  }
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
