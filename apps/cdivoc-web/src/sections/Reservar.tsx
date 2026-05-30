import { useState, type FormEvent } from 'react'
import { publicBookingSchema } from '@divoc/shared-types'
import { CheckCircle2, AlertCircle, Loader2 } from 'lucide-react'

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
      { label: 'Teléfono', name: 'telefono', type: 'tel', placeholder: 'Ej. (656) 100 2030' },
      { label: 'Correo electrónico', name: 'email', type: 'email', placeholder: 'correo@empresa.com' },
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
      { label: 'Hora de recogida', name: 'hora', type: 'time', placeholder: '', required: true },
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

type Status = 'idle' | 'loading' | 'success' | 'error'

export default function Reservar() {
  const [form, setForm] = useState<Record<string, string>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [status, setStatus] = useState<Status>('idle')
  const [serverError, setServerError] = useState('')
  const [honeypot, setHoneypot] = useState('')

  function handleChange(name: string, value: string) {
    setForm(f => ({ ...f, [name]: value }))
    setErrors(e => { const next = { ...e }; delete next[name]; return next })
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setErrors({})
    setServerError('')

    // Honeypot — bots fill hidden fields, humans don't
    if (honeypot) {
      setStatus('success')
      return
    }

    const newErrors: Record<string, string> = {}
    if (!form.nombre?.trim()) newErrors.nombre = 'El nombre es obligatorio.'
    if (!form.origen?.trim()) newErrors.origen = 'Indique el punto de recogida.'
    if (!form.destino?.trim()) newErrors.destino = 'Indique el destino.'
    if (!form.fecha) newErrors.fecha = 'Seleccione una fecha.'
    if (!form.hora) newErrors.hora = 'Seleccione una hora.'
    if (!form.pasajeros || Number(form.pasajeros) < 1) newErrors.pasajeros = 'Mínimo 1 pasajero.'

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors)
      return
    }

    const scheduledAt = new Date(`${form.fecha}T${form.hora}:00`).toISOString()

    const noteParts = [
      form.vuelo ? `Vuelo: ${form.vuelo}` : '',
      form.empresa ? `Empresa: ${form.empresa}` : '',
      form.notas?.trim() ?? '',
    ].filter(Boolean)

    const raw = {
      passengerName: form.nombre.trim(),
      passengerPhone: form.telefono?.trim() || undefined,
      passengerEmail: form.email?.trim() || undefined,
      pickup: form.origen.trim(),
      dropoff: form.destino.trim(),
      scheduledAt,
      passengers: Number(form.pasajeros) || 1,
      luggage: Number(form.maletas) || 0,
      notes: noteParts.length > 0 ? noteParts.join(' · ') : undefined,
    }

    const parsed = publicBookingSchema.safeParse(raw)
    if (!parsed.success) {
      const fieldErrs: Record<string, string> = {}
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form')
        fieldErrs[key] = issue.message
      }
      setErrors(fieldErrs)
      return
    }

    setStatus('loading')
    try {
      const res = await fetch('/api/public/reservations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({})) as { message?: string }
        throw new Error(body.message ?? `Error ${res.status}`)
      }
      setStatus('success')
      setForm({})
    } catch (err) {
      setStatus('error')
      setServerError(err instanceof Error ? err.message : 'Error desconocido')
    }
  }

  if (status === 'success') {
    return (
      <section id="reservar" className="bg-divoc-navy-2">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 py-24 flex flex-col items-center text-center">
          <div className="w-20 h-20 rounded-full bg-divoc-gold/10 flex items-center justify-center mb-6">
            <CheckCircle2 className="w-10 h-10 text-divoc-gold" />
          </div>
          <h2 className="font-display text-3xl font-bold text-white mb-4">¡Solicitud recibida!</h2>
          <p className="text-white/60 max-w-md leading-relaxed mb-8">
            Nuestro equipo revisará su solicitud y le contactará en breve para confirmar su reservación.
            Revise su correo electrónico o teléfono.
          </p>
          <button
            onClick={() => setStatus('idle')}
            className="px-8 py-3 rounded-xl bg-gradient-to-r from-divoc-gold to-divoc-gold-2 text-divoc-navy font-semibold text-sm hover:opacity-90 transition"
          >
            Realizar otra reservación
          </button>
        </div>
      </section>
    )
  }

  return (
    <section id="reservar" className="bg-divoc-navy-2">
      <div className="max-w-7xl mx-auto px-6 lg:px-8 py-24">

        <div className="text-center max-w-2xl mx-auto mb-16">
          <p className="text-divoc-gold text-sm font-medium uppercase tracking-widest mb-4">Reservaciones</p>
          <h2 className="font-display text-4xl md:text-5xl font-bold text-white leading-tight">
            Reserve su{' '}
            <span className="gold-gradient-text">servicio</span>
          </h2>
          <p className="mt-5 text-white/50 leading-relaxed">
            Complete el formulario y nuestro equipo le confirmará su reservación en menos de 30 minutos.
          </p>
        </div>

        <div className="max-w-3xl mx-auto">
          <form onSubmit={handleSubmit} noValidate className="space-y-10">

            {FIELD_GROUPS.map(group => (
              <div key={group.heading}>
                <h3 className="text-xs font-semibold uppercase tracking-widest text-white/30 mb-5">
                  {group.heading}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  {group.fields.map(field => {
                    const isTextarea = field.name === 'notas'
                    const err = errors[field.name]
                    return (
                      <div key={field.name} className={field.name === 'nombre' || field.name === 'origen' || field.name === 'destino' || field.name === 'notas' ? 'sm:col-span-2' : ''}>
                        <label className="block text-sm text-white/60 mb-2">
                          {field.label}
                          {field.required && <span className="text-divoc-gold ml-1">*</span>}
                        </label>
                        {isTextarea ? (
                          <textarea
                            name={field.name}
                            value={form[field.name] ?? ''}
                            onChange={ev => handleChange(field.name, ev.target.value)}
                            placeholder={field.placeholder}
                            rows={3}
                            className={`w-full bg-divoc-navy border rounded-xl px-4 py-3 text-white placeholder-white/25 text-sm
                                        focus:outline-none focus:ring-2 focus:ring-divoc-gold/50 transition resize-none
                                        ${err ? 'border-red-500/60' : 'border-white/10 hover:border-white/20'}`}
                          />
                        ) : (
                          <input
                            type={field.type}
                            name={field.name}
                            value={form[field.name] ?? ''}
                            onChange={ev => handleChange(field.name, ev.target.value)}
                            placeholder={field.placeholder}
                            min={field.min}
                            max={field.max}
                            className={`w-full bg-divoc-navy border rounded-xl px-4 py-3 text-white placeholder-white/25 text-sm
                                        focus:outline-none focus:ring-2 focus:ring-divoc-gold/50 transition
                                        [color-scheme:dark]
                                        ${err ? 'border-red-500/60' : 'border-white/10 hover:border-white/20'}`}
                          />
                        )}
                        {err && (
                          <p className="mt-1.5 text-xs text-red-400 flex items-center gap-1">
                            <AlertCircle className="w-3 h-3 shrink-0" />
                            {err}
                          </p>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            ))}

            {serverError && (
              <div className="flex items-start gap-3 bg-red-500/10 border border-red-500/30 rounded-xl px-5 py-4">
                <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                <p className="text-sm text-red-300">{serverError}</p>
              </div>
            )}

            <button
              type="submit"
              disabled={status === 'loading'}
              className="w-full py-4 rounded-2xl bg-gradient-to-r from-divoc-gold to-divoc-gold-2
                         text-divoc-navy font-semibold text-base hover:opacity-90 transition shadow-gold
                         disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {status === 'loading' ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Enviando solicitud…
                </>
              ) : (
                'Solicitar Reservación'
              )}
            </button>

            {/* Honeypot — invisible for humans, bots fill it */}
            <div aria-hidden="true" style={{ position: 'absolute', left: '-9999px', width: '1px', height: '1px', overflow: 'hidden' }}>
              <label htmlFor="website">No llenar</label>
              <input
                id="website"
                name="website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={honeypot}
                onChange={e => setHoneypot(e.target.value)}
              />
            </div>

            <p className="text-center text-xs text-white/25">
              Al enviar acepta nuestro aviso de privacidad. Sus datos son tratados de manera confidencial.
            </p>
          </form>
        </div>
      </div>
    </section>
  )
}
