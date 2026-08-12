import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import TopBar from '@/components/layout/TopBar'
import { ItineraryBuilder, type SegmentWithEstimate, type TariffRateLike } from '@divoc/ui'
import {
  RATE_VEHICLE_CLASS_LABELS,
  PAYMENT_TYPES, PAYMENT_TYPE_LABELS,
  type PaymentType,
} from '@divoc/shared-types'
import { InlineError } from '@/components/ui/ErrorState'
import { api } from '@/lib/api'
import type { PassengerSummary, ClientSummary } from '@/types'

const CHANNELS = ['web','whatsapp','phone','email','in_person'] as const
// UX-086: the UI is in Spanish; never surface raw API identifiers to the operator.
const CHANNEL_LABELS: Record<string, string> = {
  web: 'Sitio web',
  whatsapp: 'WhatsApp',
  phone: 'Teléfono',
  email: 'Correo electrónico',
  in_person: 'Presencial',
}

interface ManifestPassengerDraft {
  key: string
  passengerId?: string
  name: string
  phone?: string
  email?: string
}

function manifestKey(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `passenger-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export default function NuevaReservacion() {
  const navigate = useNavigate()

  const [passengerName, setPassengerName] = useState('')
  const [passengerPhone, setPassengerPhone] = useState('')
  const [passengerEmail, setPassengerEmail] = useState('')
  const [passengerId, setPassengerId] = useState('')
  const [clientId, setClientId] = useState('')
  const [clientName, setClientName] = useState('')
  const [channel, setChannel] = useState('phone')
  const [paymentType, setPaymentType] = useState<PaymentType>('cxc')
  const [internalNotes, setInternalNotes] = useState('')
  const [manifest, setManifest] = useState<ManifestPassengerDraft[]>([])

  const [passengerSuggestions, setPassengerSuggestions] = useState<PassengerSummary[]>([])
  const [showPassengerSuggestions, setShowPassengerSuggestions] = useState(false)
  const [passengerActiveIndex, setPassengerActiveIndex] = useState(-1)
  const [clientSuggestions, setClientSuggestions] = useState<ClientSummary[]>([])
  const [showClientSuggestions, setShowClientSuggestions] = useState(false)
  const [clientActiveIndex, setClientActiveIndex] = useState(-1)

  const [tariff, setTariff] = useState<{ rateGroupId: string | null; rates: TariffRateLike[] }>({
    rateGroupId: null, rates: [],
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // Errors render next to the block that raised them, not at the bottom of the page.
  const [passengerError, setPassengerError] = useState('')
  const [passengerLookupError, setPassengerLookupError] = useState('')
  const [clientLookupError, setClientLookupError] = useState('')
  const passengerNameRef = useRef<HTMLInputElement>(null)

  function reportPassengerError(message: string) {
    setPassengerError(message)
    passengerNameRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    passengerNameRef.current?.focus({ preventScroll: true })
  }

  // Passenger autocomplete — select an existing passenger or keep typing to create a one-off
  useEffect(() => {
    if (passengerId || passengerName.trim().length < 2) {
      setPassengerSuggestions([])
      return
    }
    const timer = setTimeout(() => {
      api.passengers.list({ search: passengerName.trim(), limit: 5 })
        .then(r => { setPassengerSuggestions(r.data); setShowPassengerSuggestions(true); setPassengerActiveIndex(-1); setPassengerLookupError('') })
        .catch((e: Error) => {
          // Without this notice a failed lookup looks exactly like "no matches",
          // and the operator ends up creating a duplicate passenger.
          setPassengerSuggestions([])
          setPassengerLookupError(`No se pudo consultar el directorio de pasajeros: ${e.message}`)
        })
    }, 300)
    return () => clearTimeout(timer)
  }, [passengerName, passengerId])

  function selectPassenger(p: PassengerSummary) {
    setPassengerId(p.id)
    setPassengerName(p.name)
    if (p.phone) setPassengerPhone(p.phone)
    if (p.email) setPassengerEmail(p.email)
    setShowPassengerSuggestions(false)
    setPassengerActiveIndex(-1)
    if (p.clientId && p.client) applyClient(p.clientId, p.client.name)
  }

  function addPassengerToManifest() {
    const name = passengerName.trim()
    if (name.length < 2) {
      reportPassengerError('Capture el nombre del pasajero antes de agregarlo al servicio.')
      return
    }
    if (manifest.some(item => passengerId ? item.passengerId === passengerId : item.name.toLocaleLowerCase('es-MX') === name.toLocaleLowerCase('es-MX'))) {
      reportPassengerError('Este pasajero ya forma parte del servicio.')
      return
    }
    setManifest(current => [...current, {
      key: manifestKey(),
      passengerId: passengerId || undefined,
      name,
      phone: passengerPhone.trim() || undefined,
      email: passengerEmail.trim() || undefined,
    }])
    setPassengerId('')
    setPassengerName('')
    setPassengerPhone('')
    setPassengerEmail('')
    setPassengerError('')
    setError('')
  }

  function handlePassengerKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!showPassengerSuggestions || passengerSuggestions.length === 0) return
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault()
        setPassengerActiveIndex(i => Math.min(i + 1, passengerSuggestions.length - 1))
        break
      case 'ArrowUp':
        e.preventDefault()
        setPassengerActiveIndex(i => Math.max(i - 1, 0))
        break
      case 'Enter': {
        const active = passengerSuggestions[passengerActiveIndex]
        if (passengerActiveIndex >= 0 && active) {
          e.preventDefault()
          selectPassenger(active)
        }
        break
      }
      case 'Escape':
        e.preventDefault()
        setShowPassengerSuggestions(false)
        setPassengerActiveIndex(-1)
        break
    }
  }

  // Client autocomplete — selecting a client loads its tariff group for the fare estimate
  useEffect(() => {
    if (clientId || clientName.trim().length < 2) {
      setClientSuggestions([])
      return
    }
    const timer = setTimeout(() => {
      api.clients.list({ search: clientName.trim(), limit: 5 })
        .then(r => { setClientSuggestions(r.data); setShowClientSuggestions(true); setClientActiveIndex(-1); setClientLookupError('') })
        .catch((e: Error) => {
          setClientSuggestions([])
          setClientLookupError(`No se pudo consultar el catálogo de clientes: ${e.message}`)
        })
    }, 300)
    return () => clearTimeout(timer)
  }, [clientName, clientId])

  async function applyClient(id: string, name: string) {
    setClientId(id)
    setClientName(name)
    setShowClientSuggestions(false)
    setClientActiveIndex(-1)
    try {
      const { client } = await api.clients.get(id)
      if (client.rateGroupId) {
        const { group } = await api.rateGroups.get(client.rateGroupId)
        setTariff({ rateGroupId: group.id, rates: group.rates })
        return
      }
    } catch {
      // Tariff lookup is informational only — a failure just means no fare estimate.
    }
    setTariff({ rateGroupId: null, rates: [] })
  }

  async function selectClient(c: ClientSummary) {
    await applyClient(c.id, c.commercialName ?? c.name)
  }

  function handleClientKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!showClientSuggestions || clientSuggestions.length === 0) return
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault()
        setClientActiveIndex(i => Math.min(i + 1, clientSuggestions.length - 1))
        break
      case 'ArrowUp':
        e.preventDefault()
        setClientActiveIndex(i => Math.max(i - 1, 0))
        break
      case 'Enter': {
        const active = clientSuggestions[clientActiveIndex]
        if (clientActiveIndex >= 0 && active) {
          e.preventDefault()
          selectClient(active)
        }
        break
      }
      case 'Escape':
        e.preventDefault()
        setShowClientSuggestions(false)
        setClientActiveIndex(-1)
        break
    }
  }

  async function handleConfirm(segments: SegmentWithEstimate[]) {
    if (manifest.length === 0) {
      reportPassengerError('Agregue al menos un pasajero al servicio.')
      return
    }
    const manifestKeys = new Set(manifest.map(passenger => passenger.key))
    if (segments.some(segment => segment.passengerKeys.length === 0
      || segment.passengerKeys.some(key => !manifestKeys.has(key)))) {
      setError('Todos los tramos deben tener al menos un pasajero vigente asignado.')
      return
    }
    setBusy(true); setError(''); setPassengerError('')
    try {
      const reservations = segments.map(seg => {
        const primary = manifest.find(passenger => passenger.key === seg.passengerKeys[0])!
        const vehicleNote = seg.vehicleClass ? `Vehículo solicitado: ${RATE_VEHICLE_CLASS_LABELS[seg.vehicleClass]}` : ''
        const notesParts = [internalNotes.trim(), vehicleNote].filter(Boolean)
        return {
          passengerId: primary.passengerId,
          passengerName: primary.name,
          passengerPhone: primary.phone,
          passengerEmail: primary.email,
          pickup: seg.pickup,
          pickupLat: seg.pickupLat ?? undefined,
          pickupLng: seg.pickupLng ?? undefined,
          pickupCountryCode: seg.pickupCountryCode ?? undefined,
          pickupPlaceId: seg.pickupPlaceId ?? undefined,
          pickupVerificationToken: seg.pickupVerificationToken ?? undefined,
          dropoff: seg.dropoff,
          dropoffLat: seg.dropoffLat ?? undefined,
          dropoffLng: seg.dropoffLng ?? undefined,
          dropoffCountryCode: seg.dropoffCountryCode ?? undefined,
          dropoffPlaceId: seg.dropoffPlaceId ?? undefined,
          dropoffVerificationToken: seg.dropoffVerificationToken ?? undefined,
          scheduledAt: new Date(`${seg.date}T${seg.time}:00`).toISOString(),
          passengers: seg.passengerKeys.length,
          passengerKeys: seg.passengerKeys,
          luggage: seg.luggage,
          notes: seg.notes || undefined,
          internalNotes: notesParts.length > 0 ? notesParts.join(' · ') : undefined,
          channel,
          clientId: clientId || undefined,
          category: seg.category || undefined,
          requestedVehicleClass: seg.vehicleClass || undefined,
          dispositionHours: seg.dispositionHours || undefined,
          waitingHours: seg.waitingHours || undefined,
          paymentType,
          budgetAmount: seg.estimatedAmount ?? undefined,
        }
      })
      await api.reservations.createBulk({ passengers: manifest, reservations })
      navigate('/reservaciones')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const inputClass = 'w-full text-sm border border-line-control rounded-xl px-3 py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 text-divoc-ink placeholder-content-secondary'
  const labelClass = 'block text-xs font-medium text-slate-500 mb-1'
  const today = new Date().toISOString().slice(0, 10)

  return (
    <>
      <TopBar title="Nueva Reservación" subtitle="Construir itinerario" />
      <div className="p-8">
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-3">Pasajero y cliente</p>
            {passengerError && (
              <div role="alert" className="mb-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
                {passengerError}
              </div>
            )}
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2 relative">
                <label className={labelClass} htmlFor="passenger-name">Nombre del pasajero *</label>
                <input
                  id="passenger-name"
                  ref={passengerNameRef}
                  className={inputClass}
                  value={passengerName}
                  onChange={e => { setPassengerName(e.target.value); if (passengerId) setPassengerId('') }}
                  onFocus={() => passengerSuggestions.length > 0 && setShowPassengerSuggestions(true)}
                  onBlur={() => setTimeout(() => setShowPassengerSuggestions(false), 150)}
                  onKeyDown={handlePassengerKeyDown}
                  role="combobox"
                  aria-expanded={showPassengerSuggestions}
                  aria-autocomplete="list"
                  placeholder="Nombre completo — escribe para buscar pasajeros existentes"
                />
                {passengerLookupError && <InlineError className="mt-1" message={passengerLookupError} />}
                {passengerId && (
                  <span className="absolute right-3 top-8 text-[11px] font-medium text-emerald-600">Pasajero vinculado</span>
                )}
                {showPassengerSuggestions && passengerSuggestions.length > 0 && (
                  <div className="absolute z-10 mt-1 w-full bg-white border border-slate-200 rounded-xl shadow-lux overflow-hidden">
                    {passengerSuggestions.map((p, idx) => (
                      <button key={p.id} type="button" onClick={() => selectPassenger(p)}
                        className={`w-full text-left px-3 py-2 text-sm transition flex items-center justify-between gap-2 ${
                          idx === passengerActiveIndex ? 'bg-divoc-gold/10' : 'hover:bg-slate-50'
                        }`}>
                        <span className="text-divoc-ink">{p.name}</span>
                        <span className="text-xs text-content-secondary">{p.phone ?? p.email ?? ''}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <label className={labelClass} htmlFor="passenger-phone">Teléfono</label>
                <input id="passenger-phone" className={inputClass} value={passengerPhone} onChange={e => setPassengerPhone(e.target.value)} placeholder="(656) 000 0000" />
              </div>
              <div>
                <label className={labelClass} htmlFor="passenger-email">Correo</label>
                <input id="passenger-email" type="email" className={inputClass} value={passengerEmail} onChange={e => setPassengerEmail(e.target.value)} placeholder="correo@empresa.com" />
              </div>
              <div className="col-span-2 flex justify-end">
                <button type="button" onClick={addPassengerToManifest}
                  className="rounded-xl bg-divoc-navy px-4 py-2 text-sm font-semibold text-white">
                  Agregar pasajero al servicio
                </button>
              </div>
              <div className="col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Padrón del servicio · {manifest.length} pasajero{manifest.length === 1 ? '' : 's'}
                </p>
                {manifest.length === 0 ? (
                  <p className="text-sm text-slate-500">Agregue los pasajeros antes de construir los tramos.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {manifest.map(passenger => (
                      <span key={passenger.key} className="flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-sm text-divoc-ink shadow-sm">
                        {passenger.name}
                        <button type="button" aria-label={`Quitar a ${passenger.name}`}
                          onClick={() => setManifest(current => current.filter(item => item.key !== passenger.key))}
                          className="text-content-secondary hover:text-red-500">×</button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <div className="relative">
                <label className={labelClass} htmlFor="client-name">Empresa / cliente</label>
                <input
                  id="client-name"
                  className={inputClass}
                  value={clientName}
                  onChange={e => { setClientName(e.target.value); if (clientId) { setClientId(''); setTariff({ rateGroupId: null, rates: [] }) } }}
                  onFocus={() => clientSuggestions.length > 0 && setShowClientSuggestions(true)}
                  onBlur={() => setTimeout(() => setShowClientSuggestions(false), 150)}
                  onKeyDown={handleClientKeyDown}
                  role="combobox"
                  aria-expanded={showClientSuggestions}
                  aria-autocomplete="list"
                  placeholder="Escribe para buscar clientes corporativos"
                />
                {clientLookupError && <InlineError className="mt-1" message={clientLookupError} />}
                {clientId && (
                  <span className="absolute right-3 top-8 text-[11px] font-medium text-emerald-600">
                    {tariff.rateGroupId ? 'Con tarifario' : 'Sin tarifario'}
                  </span>
                )}
                {showClientSuggestions && clientSuggestions.length > 0 && (
                  <div className="absolute z-10 mt-1 w-full bg-white border border-slate-200 rounded-xl shadow-lux overflow-hidden">
                    {clientSuggestions.map((c, idx) => (
                      <button key={c.id} type="button" onClick={() => selectClient(c)}
                        className={`w-full text-left px-3 py-2 text-sm transition flex items-center justify-between gap-2 ${
                          idx === clientActiveIndex ? 'bg-divoc-gold/10' : 'hover:bg-slate-50'
                        }`}>
                        <span className="text-divoc-ink">{c.commercialName ?? c.name}</span>
                        <span className="text-xs text-content-secondary">{c.rfc}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <label className={labelClass} htmlFor="reservation-channel">Canal</label>
                <select id="reservation-channel" className={inputClass} value={channel} onChange={e => setChannel(e.target.value)}>
                  {CHANNELS.map(c => <option key={c} value={c}>{CHANNEL_LABELS[c] ?? c}</option>)}
                </select>
              </div>
              <div className="col-span-2">
                <p className={labelClass} id="payment-type-label">Forma de pago</p>
                <div role="group" aria-labelledby="payment-type-label" className="flex flex-wrap gap-2">
                  {PAYMENT_TYPES.map(pt => (
                    <button key={pt} type="button" onClick={() => setPaymentType(pt)}
                      aria-pressed={paymentType === pt}
                      className={`px-3 py-1.5 rounded-lg text-sm border transition focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-1 ${
                        paymentType === pt ? 'bg-divoc-navy text-white border-divoc-navy' : 'border-slate-200 text-divoc-ink hover:border-divoc-gold'
                      }`}>
                      {PAYMENT_TYPE_LABELS[pt]}
                    </button>
                  ))}
                </div>
              </div>
              <div className="col-span-2">
                <label className={labelClass} htmlFor="internal-notes">Notas internas (aplican a todos los tramos, no visibles al cliente)</label>
                <textarea id="internal-notes" rows={2} className={`${inputClass} resize-none`} value={internalNotes} onChange={e => setInternalNotes(e.target.value)} placeholder="Observaciones internas…" />
              </div>
            </div>
          </div>

          <ItineraryBuilder
            onConfirm={handleConfirm}
            onCancel={() => navigate('/reservaciones')}
            tariff={tariff}
            minDate={today}
            busy={busy}
            errorMessage={error}
            passengers={manifest.map(passenger => ({ key: passenger.key, name: passenger.name }))}
          />
        </div>
      </div>
    </>
  )
}
