import { useRef, useState, type FormEvent } from 'react'
import { businessDateKey, businessDateTimeToInstant, publicReservationRequestSchema } from '@divoc/shared-types'
import { CheckCircle2, AlertCircle, Loader2 } from 'lucide-react'
import LocationAutocomplete from '@/components/ui/LocationAutocomplete'
import { useI18n } from '@/i18n'

type Field = {
  label: string
  name: string
  type: string
  placeholder: string
  required?: boolean
  min?: number
  max?: number
}

const FIELD_GROUPS: { heading: string; fields: Field[] }[] = [
  {
    heading: 'Sus datos',
    fields: [
      { label: 'Nombre completo', name: 'nombre', type: 'text', placeholder: 'Ej. Juan Rodríguez', required: true },
      { label: 'Teléfono', name: 'telefono', type: 'tel', placeholder: 'Ej. (656) 100 2030', required: true },
      { label: 'Correo electrónico', name: 'email', type: 'email', placeholder: 'correo@empresa.com', required: true },
    ],
  },
  {
    heading: 'Origen y destino',
    fields: [
      { label: 'Punto de recogida', name: 'origen', type: 'text', placeholder: 'Hotel, aeropuerto, domicilio…', required: true },
      { label: 'Destino', name: 'destino', type: 'text', placeholder: 'Hotel, oficina, puente…', required: true },
    ],
  },
  {
    heading: 'Fecha y hora',
    fields: [
      { label: 'Fecha del servicio', name: 'fecha', type: 'date', placeholder: '', required: true },
      { label: 'Hora de recogida (Ciudad Juárez)', name: 'hora', type: 'time', placeholder: '', required: true },
    ],
  },
  {
    heading: 'Pasajeros y equipaje',
    fields: [
      { label: 'Número de pasajeros', name: 'pasajeros', type: 'number', placeholder: '1', required: true, min: 1, max: 20 },
      { label: 'Maletas / bultos', name: 'maletas', type: 'number', placeholder: '0', min: 0, max: 20 },
    ],
  },
  {
    heading: 'Información adicional',
    fields: [
      { label: 'Número de vuelo (si aplica)', name: 'vuelo', type: 'text', placeholder: 'Ej. AA1234' },
      { label: 'Empresa / razón social', name: 'empresa', type: 'text', placeholder: 'Nombre de su empresa' },
      { label: 'Notas especiales', name: 'notas', type: 'text', placeholder: 'Paradas, preferencias, instrucciones…' },
    ],
  },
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

/**
 * Maps every public request schema path to the form field that renders it.
 * The payload uses English keys while the form is indexed by Spanish field
 * names, so without this map a schema rejection produces errors nobody can see.
 */
const SCHEMA_FIELD_ERRORS: Record<string, { field: string; message: string }> = {
  passengerName:  { field: 'nombre',    message: 'Indique su nombre completo (entre 2 y 100 caracteres).' },
  passengerPhone: { field: 'telefono',  message: 'Indique un teléfono válido de 7 a 20 caracteres.' },
  passengerEmail: { field: 'email',     message: 'Indique un correo electrónico válido.' },
  pickup:         { field: 'origen',    message: 'Indique el punto de recogida (mínimo 3 caracteres).' },
  dropoff:        { field: 'destino',   message: 'Indique el destino (mínimo 3 caracteres).' },
  scheduledAt:    { field: 'fecha',     message: 'Indique una fecha y hora válidas para el servicio.' },
  passengers:     { field: 'pasajeros', message: 'Indique un número de pasajeros entre 1 y 20.' },
  luggage:        { field: 'maletas',   message: 'Indique un número de maletas entre 0 y 20.' },
  notes:          { field: 'notas',     message: 'Las notas no pueden exceder 1,000 caracteres.' },
  flightNumber:   { field: 'vuelo',     message: 'El número de vuelo no puede exceder 30 caracteres.' },
  company:        { field: 'empresa',   message: 'La empresa no puede exceder 200 caracteres.' },
}

const GENERIC_VALIDATION_ERROR =
  'No pudimos validar su solicitud. Revise los datos capturados e intente de nuevo.'

/** Fecha local de hoy en formato `YYYY-MM-DD`, para el atributo `min` del campo de fecha. */
function todayLocalISO(): string {
  return businessDateKey()
}

type Status = 'idle' | 'loading' | 'success' | 'error'

export default function Reservar() {
  const { t, locale } = useI18n()
  const todayIso = todayLocalISO()
  const [form, setForm] = useState<Record<string, string>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [status, setStatus] = useState<Status>('idle')
  const [serverError, setServerError] = useState('')
  const [honeypot, setHoneypot] = useState('')
  const [requestFolio, setRequestFolio] = useState('')
  const submissionId = useRef(crypto.randomUUID())

  function handleChange(name: string, value: string) {
    setForm(f => ({ ...f, [name]: value }))
    setErrors(e => { const next = { ...e }; delete next[name]; return next })
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setErrors({})
    setServerError('')

    if (honeypot) { setRequestFolio(''); setStatus('success'); return }

    const newErrors: Record<string, string> = {}
    if (!form.nombre?.trim()) newErrors.nombre = 'El nombre es obligatorio.'
    if (!form.telefono?.trim()) newErrors.telefono = 'El teléfono es obligatorio.'
    if (!form.email?.trim()) newErrors.email = 'El correo electrónico es obligatorio.'
    if (!form.origen?.trim()) newErrors.origen = 'Indique el punto de recogida.'
    if (!form.destino?.trim()) newErrors.destino = 'Indique el destino.'
    if (!form.fecha) newErrors.fecha = 'Seleccione una fecha.'
    if (!form.hora) newErrors.hora = 'Seleccione una hora.'
    if (!form.pasajeros || Number(form.pasajeros) < 1) newErrors.pasajeros = 'Mínimo 1 pasajero.'

    let scheduled: Date | null = null
    if (!newErrors.fecha && !newErrors.hora) {
      try {
        scheduled = businessDateTimeToInstant(form.fecha, form.hora)
      } catch {
        newErrors.fecha = 'La fecha y hora capturadas no son válidas.'
      }
      if (scheduled && scheduled.getTime() <= Date.now()) {
        newErrors.fecha = 'Seleccione una fecha y hora futuras.'
      }
    }

    if (Object.keys(newErrors).length > 0) { setErrors(newErrors); return }

    const scheduledAt = scheduled!.toISOString()
    const raw = {
      submissionId: submissionId.current,
      passengerName: form.nombre.trim(),
      passengerPhone: form.telefono.trim(),
      passengerEmail: form.email.trim(),
      pickup: form.origen.trim(),
      dropoff: form.destino.trim(),
      scheduledAt,
      passengers: Number(form.pasajeros) || 1,
      luggage: Number(form.maletas) || 0,
      flightNumber: form.vuelo?.trim() || undefined,
      company: form.empresa?.trim() || undefined,
      notes: form.notas?.trim() || undefined,
      locale,
    }

    const parsed = publicReservationRequestSchema.safeParse(raw)
    if (!parsed.success) {
      const fieldErrs: Record<string, string> = {}
      let hasUnmapped = false
      for (const issue of parsed.error.issues) {
        const mapped = SCHEMA_FIELD_ERRORS[String(issue.path[0] ?? '')]
        if (mapped) fieldErrs[mapped.field] = mapped.message
        else hasUnmapped = true
      }
      setErrors(fieldErrs)
      // Nunca dejar un envío mudo: si ningún error pudo asociarse a un campo
      // visible, se informa en el banner general del formulario.
      if (hasUnmapped || Object.keys(fieldErrs).length === 0) {
        setServerError(GENERIC_VALIDATION_ERROR)
      }
      return
    }

    setStatus('loading')
    try {
      const res = await fetch('/api/public/reservation-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({})) as { error?: string; message?: string }
        throw new Error(body.error ?? body.message ?? `Error ${res.status}`)
      }
      const body = await res.json() as { request: { folio: string } }
      setRequestFolio(body.request.folio)
      setStatus('success')
      setForm({})
      submissionId.current = crypto.randomUUID()
    } catch (err) {
      setStatus('error')
      setServerError(err instanceof Error ? err.message : 'Error desconocido')
    }
  }

  if (status === 'success') {
    return (
      <section id="reservar" className="bg-white">
        <div className="max-w-cdivoc-page mx-auto px-6 lg:px-8 py-cdivoc-section lg:py-cdivoc-section-lg flex flex-col items-center text-center">
          <div className="w-20 h-20 rounded-full bg-divoc-gold/15 flex items-center justify-center mb-8">
            <CheckCircle2 className="w-10 h-10 text-divoc-gold" />
          </div>
          <h2 className="text-cdivoc-display-xs text-content mb-4">{t('¡Solicitud recibida!')}</h2>
          <p className="text-cdivoc-body text-content-secondary max-w-md mb-10">
            {t('Nuestro equipo revisará su solicitud y le contactará en breve para confirmar su reservación. Revise su correo electrónico o teléfono.')}
          </p>
          {requestFolio && (
            <p className="mb-10 rounded-cdivoc-input bg-divoc-sand px-5 py-3 text-cdivoc-body-sm font-semibold text-content">
              {t('Folio de solicitud: {folio}', { folio: requestFolio })}
            </p>
          )}
          <button
            onClick={() => { setRequestFolio(''); setStatus('idle') }}
            className="px-8 py-3.5 rounded-cdivoc-btn bg-divoc-navy text-white font-semibold text-cdivoc-body-sm hover:bg-divoc-navy-2 transition"
          >
            {t('Realizar otra reservación')}
          </button>
        </div>
      </section>
    )
  }

  return (
    <section id="reservar" className="bg-white">
      <div className="max-w-cdivoc-page mx-auto px-6 lg:px-8 py-cdivoc-section lg:py-cdivoc-section-lg">

        <div className="max-w-2xl mb-16">
          <p className="text-cdivoc-caption font-semibold uppercase text-content-accent mb-5">{t('Reservaciones')}</p>
          <h2 className="text-cdivoc-display-xs md:text-cdivoc-display-sm text-content text-balance">
            {t('Reserve su')}{' '}
            <span className="text-content-accent">{t('servicio')}</span>
          </h2>
          <p className="mt-6 text-cdivoc-body text-content-secondary">
            {t('Complete el formulario y nuestro equipo le confirmará su reservación en menos de 30 minutos.')}
          </p>
        </div>

        <div className="max-w-3xl">
          <form onSubmit={handleSubmit} noValidate className="space-y-10">

            {FIELD_GROUPS.map(group => (
              <div key={group.heading}>
                <div className="flex items-center gap-4 mb-6">
                  <h3 className="text-cdivoc-caption font-semibold uppercase text-content-accent shrink-0">
                    {t(group.heading)}
                  </h3>
                  <span className="flex-1 h-px bg-line" />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  {group.fields.map(field => {
                    const isTextarea = field.name === 'notas'
                    const isWide = ['nombre', 'origen', 'destino', 'notas'].includes(field.name)
                    const err = errors[field.name]
                    const fieldId = `reserva-${field.name}`
                    const errorId = `${fieldId}-error`
                    const describedBy = err ? errorId : undefined
                    return (
                      <div key={field.name} className={isWide ? 'sm:col-span-2' : ''}>
                        <label htmlFor={fieldId} className="block text-cdivoc-body-sm font-medium text-content mb-2">
                          {t(field.label)}
                          {field.required && <span className="text-content-accent ml-1">*</span>}
                        </label>
                        {isTextarea ? (
                          <textarea
                            id={fieldId}
                            name={field.name}
                            value={form[field.name] ?? ''}
                            onChange={ev => handleChange(field.name, ev.target.value)}
                            placeholder={t(field.placeholder)}
                            rows={3}
                            aria-invalid={err ? true : undefined}
                            aria-describedby={describedBy}
                            className={`${INPUT_BASE} resize-none ${err ? INPUT_ERR : INPUT_OK}`}
                          />
                        ) : (field.name === 'origen' || field.name === 'destino') ? (
                          <LocationAutocomplete
                            id={fieldId}
                            value={form[field.name] ?? ''}
                            onChange={v => handleChange(field.name, v)}
                            placeholder={t(field.placeholder)}
                            invalid={Boolean(err)}
                            describedBy={describedBy}
                            className={`${INPUT_BASE} ${err ? INPUT_ERR : INPUT_OK}`}
                          />
                        ) : (
                          <input
                            id={fieldId}
                            type={field.type}
                            name={field.name}
                            value={form[field.name] ?? ''}
                            onChange={ev => handleChange(field.name, ev.target.value)}
                            placeholder={t(field.placeholder)}
                            min={field.name === 'fecha' ? todayIso : field.min}
                            max={field.max}
                            aria-invalid={err ? true : undefined}
                            aria-describedby={describedBy}
                            className={`${INPUT_BASE} ${err ? INPUT_ERR : INPUT_OK}`}
                          />
                        )}
                        {err && (
                          <p id={errorId} role="alert" className="mt-2 text-cdivoc-body-sm text-status-danger flex items-center gap-1.5">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            {t(err)}
                          </p>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            ))}

            {serverError && (
              <div role="alert" className="flex items-start gap-3 bg-status-danger-bg rounded-cdivoc-input px-5 py-4">
                <AlertCircle className="w-5 h-5 text-status-danger shrink-0 mt-0.5" />
                <p className="text-cdivoc-body-sm text-status-danger">{t(serverError)}</p>
              </div>
            )}

            <button
              type="submit"
              disabled={status === 'loading'}
              className="w-full py-4 rounded-cdivoc-btn bg-divoc-gold text-content font-semibold text-cdivoc-body-sm
                         hover:bg-divoc-gold-2 transition disabled:opacity-50 disabled:cursor-not-allowed
                         flex items-center justify-center gap-2"
            >
              {status === 'loading' ? (
                <><Loader2 className="w-5 h-5 animate-spin" />{t('Enviando solicitud…')}</>
              ) : (
                t('Solicitar Reservación')
              )}
            </button>

            {/* Honeypot */}
            <div aria-hidden="true" style={{ position: 'absolute', left: '-9999px', width: '1px', height: '1px', overflow: 'hidden' }}>
              <label htmlFor="website">No llenar</label>
              <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" value={honeypot} onChange={e => setHoneypot(e.target.value)} />
            </div>

            <p className="text-cdivoc-body-sm text-content-secondary">
              {t('Al enviar acepta nuestro aviso de privacidad. Sus datos son tratados de manera confidencial.')}
            </p>
          </form>
        </div>
      </div>
    </section>
  )
}
