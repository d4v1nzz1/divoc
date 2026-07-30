import { type FormEvent, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '@/lib/api'
import { CheckCircle2, Loader2, AlertCircle } from 'lucide-react'
import type { PassengerSummary } from '@/types'

export default function SolicitarServicio() {
  const navigate = useNavigate()
  const [form, setForm] = useState({
    passengerName: '', passengerPhone: '', passengerEmail: '',
    pickup: '', dropoff: '', date: '', time: '',
    passengers: '1', luggage: '0', notes: '',
  })
  const [passengerId, setPassengerId] = useState('')
  const [savedPassengers, setSavedPassengers] = useState<PassengerSummary[]>([])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)
  const [folio, setFolio] = useState('')

  useEffect(() => {
    api.getMyPassengers({ active: 'true', limit: 100 })
      .then(result => setSavedPassengers(result.data))
      .catch(() => {})
  }, [])

  function choosePassenger(id: string) {
    setPassengerId(id)
    const passenger = savedPassengers.find(item => item.id === id)
    if (passenger) {
      setForm(current => ({
        ...current,
        passengerName: passenger.name,
        passengerPhone: passenger.phone ?? '',
        passengerEmail: passenger.email ?? '',
      }))
    }
  }

  function set(k: string, v: string) {
    setForm(f => ({ ...f, [k]: v }))
    setErrors(e => { const n = { ...e }; delete n[k]; return n })
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const errs: Record<string, string> = {}
    if (!form.passengerName.trim()) errs.passengerName = 'Requerido'
    if (!form.pickup.trim()) errs.pickup = 'Requerido'
    if (!form.dropoff.trim()) errs.dropoff = 'Requerido'
    if (!form.date) errs.date = 'Requerido'
    if (!form.time) errs.time = 'Requerido'
    if (Object.keys(errs).length > 0) { setErrors(errs); return }

    setLoading(true)
    try {
      const result = await api.createBooking({
        passengerId: passengerId || undefined,
        passengerName: form.passengerName.trim(),
        passengerPhone: form.passengerPhone.trim() || undefined,
        passengerEmail: form.passengerEmail.trim() || undefined,
        pickup: form.pickup.trim(),
        dropoff: form.dropoff.trim(),
        scheduledAt: new Date(`${form.date}T${form.time}:00`).toISOString(),
        passengers: Number(form.passengers),
        luggage: Number(form.luggage),
        notes: form.notes.trim() || undefined,
      })
      setFolio(result.reservation.folio)
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'Error al enviar' })
    } finally {
      setLoading(false)
    }
  }

  if (folio) return (
    <div className="max-w-md mx-auto py-16 text-center">
      <div className="w-16 h-16 rounded-2xl bg-green-50 flex items-center justify-center mx-auto mb-5">
        <CheckCircle2 className="w-8 h-8 text-green-500" />
      </div>
      <h2 className="text-xl font-bold text-divoc-navy">¡Solicitud enviada!</h2>
      <p className="text-gray-500 text-sm mt-2 leading-relaxed">
        Su solicitud fue recibida con el folio <span className="font-mono font-semibold text-divoc-navy">{folio}</span>.
        Nuestro equipo la confirmará a la brevedad.
      </p>
      <div className="flex gap-3 mt-6 justify-center">
        <button onClick={() => setFolio('')} className="px-5 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 transition">
          Nueva solicitud
        </button>
        <button onClick={() => navigate('/servicios')} className="px-5 py-2.5 rounded-xl bg-divoc-navy text-white text-sm hover:bg-divoc-navy-2 transition">
          Ver mis servicios
        </button>
      </div>
    </div>
  )

  const Field = ({ id, label, required, error, children }: { id: string; label: string; required?: boolean; error?: string; children: React.ReactNode }) => (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-gray-700 mb-1.5">
        {label}{required && <span className="text-divoc-gold ml-1">*</span>}
      </label>
      {children}
      {error && <p className="text-xs text-red-500 mt-1 flex items-center gap-1"><AlertCircle className="w-3 h-3" />{error}</p>}
    </div>
  )

  const inputCls = (err?: string) =>
    `w-full border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-divoc-gold/40 focus:border-divoc-gold transition
     ${err ? 'border-red-300' : 'border-gray-200'}`

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-divoc-navy">Solicitar servicio</h1>
        <p className="text-gray-500 text-sm mt-1">Complete el formulario y confirmaremos su servicio a la brevedad</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 space-y-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-gray-400 mb-4">Datos del pasajero</p>
          <div className="mb-4">
            <Field id="savedPassenger" label="Pasajero del directorio">
              <select id="savedPassenger" value={passengerId} onChange={e => choosePassenger(e.target.value)} className={inputCls()}>
                <option value="">Capturar pasajero manualmente</option>
                {savedPassengers.map(passenger => <option key={passenger.id} value={passenger.id}>{passenger.name}</option>)}
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field id="passengerName" label="Nombre del pasajero" required error={errors.passengerName}>
              <input id="passengerName" type="text" value={form.passengerName} onChange={e => { setPassengerId(''); set('passengerName', e.target.value) }} className={inputCls(errors.passengerName)} />
            </Field>
            <Field id="passengerPhone" label="Teléfono">
              <input id="passengerPhone" type="tel" value={form.passengerPhone} onChange={e => set('passengerPhone', e.target.value)} className={inputCls()} />
            </Field>
            <Field id="passengerEmail" label="Correo del pasajero" error={errors.passengerEmail}>
              <input id="passengerEmail" type="email" value={form.passengerEmail} onChange={e => set('passengerEmail', e.target.value)} className={inputCls(errors.passengerEmail)} />
            </Field>
          </div>
        </div>

        <div className="border-t border-gray-50 pt-5">
          <p className="text-xs font-semibold uppercase tracking-widest text-gray-400 mb-4">Origen y destino</p>
          <div className="space-y-4">
            <Field id="pickup" label="Punto de recogida" required error={errors.pickup}>
              <input id="pickup" type="text" value={form.pickup} onChange={e => set('pickup', e.target.value)} placeholder="Hotel, aeropuerto, domicilio…" className={inputCls(errors.pickup)} />
            </Field>
            <Field id="dropoff" label="Destino" required error={errors.dropoff}>
              <input id="dropoff" type="text" value={form.dropoff} onChange={e => set('dropoff', e.target.value)} placeholder="Hotel, oficina, puente fronterizo…" className={inputCls(errors.dropoff)} />
            </Field>
          </div>
        </div>

        <div className="border-t border-gray-50 pt-5">
          <p className="text-xs font-semibold uppercase tracking-widest text-gray-400 mb-4">Fecha y detalles</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="col-span-2 sm:col-span-1">
              <Field id="date" label="Fecha" required error={errors.date}>
                <input id="date" type="date" value={form.date} onChange={e => set('date', e.target.value)} className={inputCls(errors.date)} />
              </Field>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <Field id="time" label="Hora" required error={errors.time}>
                <input id="time" type="time" value={form.time} onChange={e => set('time', e.target.value)} className={inputCls(errors.time)} />
              </Field>
            </div>
            <Field id="passengers" label="Pasajeros">
              <input id="passengers" type="number" min={1} max={20} value={form.passengers} onChange={e => set('passengers', e.target.value)} className={inputCls()} />
            </Field>
            <Field id="luggage" label="Maletas">
              <input id="luggage" type="number" min={0} max={20} value={form.luggage} onChange={e => set('luggage', e.target.value)} className={inputCls()} />
            </Field>
          </div>
          <div className="mt-4">
            <Field id="notes" label="Notas adicionales">
              <textarea id="notes" rows={3} value={form.notes} onChange={e => set('notes', e.target.value)} placeholder="Instrucciones especiales, número de vuelo, preferencias…" className={`${inputCls()} resize-none`} />
            </Field>
          </div>
        </div>

        {errors.form && (
          <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
            <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
            <p className="text-sm text-red-600">{errors.form}</p>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3 rounded-xl bg-divoc-navy text-white font-semibold text-sm hover:bg-divoc-navy-2 transition disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {loading ? <><Loader2 className="w-4 h-4 animate-spin" />Enviando…</> : 'Enviar solicitud'}
        </button>
      </form>
    </div>
  )
}
