import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { OPERATIONAL_STATUS_LABELS, computeSeverity, type SeverityLevel } from '@divoc/shared-types'
import {
  ArrowLeft,
  Car,
  CheckCircle2,
  FileText,
  Loader2,
  MapPin,
  Navigation,
  Phone,
  UserCheck,
  Users,
} from 'lucide-react'
import { api, getCurrentLocation, watchMyLocation } from '@/lib/api'
import type { OperationalStatus, Trip } from '@/types'

const SEVERITY_CLASSES: Record<SeverityLevel, string> = {
  verde: 'bg-green-500/10 text-green-300',
  amarillo: 'bg-amber-400/10 text-amber-300',
  naranja: 'bg-orange-400/10 text-orange-300',
  rojo: 'bg-red-500/10 text-red-300',
}
const SEVERITY_LABELS: Record<SeverityLevel, string> = {
  verde: 'A tiempo',
  amarillo: 'Atención',
  naranja: 'Posible retraso',
  rojo: 'Retraso crítico',
}

function InfoRow({ icon, label, value }: {
  icon: React.ReactNode
  label: string
  value: string
}) {
  return (
    <div className="flex items-start gap-3">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-divoc-surface">
        {icon}
      </div>
      <div>
        <p className="text-xs text-white/40">{label}</p>
        <p className="text-sm font-medium leading-snug text-white">{value}</p>
      </div>
    </div>
  )
}

function ActionButton({
  onClick,
  busy,
  children,
  variant = 'primary',
}: {
  onClick: () => void
  busy: boolean
  children: React.ReactNode
  variant?: 'primary' | 'success' | 'waiting'
}) {
  const styles = variant === 'success'
    ? 'bg-green-500 text-white'
    : variant === 'waiting'
      ? 'border border-amber-400/40 bg-amber-400/10 text-amber-300'
      : 'bg-divoc-gold text-divoc-navy'

  return (
    <button
      onClick={onClick}
      disabled={busy}
      className={`flex min-h-14 w-full items-center justify-center gap-2 rounded-xl text-base font-semibold
                  transition active:scale-[0.98] disabled:opacity-50 ${styles}`}
    >
      {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : children}
    </button>
  )
}

export default function TripDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [trip, setTrip] = useState<Trip | null>(null)
  const [loading, setLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState(false)
  const [contactLoading, setContactLoading] = useState(false)
  const [contacted, setContacted] = useState(false)

  useEffect(() => {
    if (!id) return
    api.getMyTrip(id)
      .then(({ trip: value }) => setTrip(value))
      .catch(() => navigate('/', { replace: true }))
      .finally(() => setLoading(false))
  }, [id, navigate])

  // Stream live GPS to the ops map only while actually en route with the trip —
  // off in terminal/waiting states to avoid draining battery for no reason.
  const operationalStatusForWatch = trip?.operationalStatus
  useEffect(() => {
    const active = operationalStatusForWatch
      ? ['en_route_pickup', 'passenger_on_board', 'in_transit'].includes(operationalStatusForWatch)
      : false
    if (!active) return
    const stop = watchMyLocation()
    return stop
  }, [operationalStatusForWatch])

  async function handleAction(status: OperationalStatus) {
    if (!trip) return
    setActionLoading(true)
    try {
      const location = await getCurrentLocation()
      const { trip: updated } = await api.updateTripStatus(trip.id, status, location)
      setTrip(updated)
    } finally {
      setActionLoading(false)
    }
  }

  async function handleContact() {
    if (!trip) return
    setContactLoading(true)
    try {
      const location = await getCurrentLocation()
      await api.recordPassengerContact(trip.id, location)
      setContacted(true)
    } catch {
      // Already recorded (409) or transient error — either way, don't block the driver.
      setContacted(true)
    } finally {
      setContactLoading(false)
    }
  }

  function openMaps(address: string) {
    window.open(`https://maps.google.com/?q=${encodeURIComponent(address)}`, '_blank')
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-divoc-gold border-t-transparent" />
      </div>
    )
  }
  if (!trip) return null

  const scheduledAt = new Date(trip.scheduledAt)
  const time = scheduledAt.toLocaleTimeString('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })
  const date = scheduledAt.toLocaleDateString('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
  const operationalStatus = trip.operationalStatus
  const severity = operationalStatus ? computeSeverity(operationalStatus, trip.scheduledAt, trip.startedAt) : null
  const canContact = !contacted && (operationalStatus === 'assigned' || operationalStatus === 'en_route_pickup')

  return (
    <div className="space-y-5 px-4 py-6 pb-28">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate(-1)}
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/8 bg-divoc-surface">
          <ArrowLeft className="h-5 w-5 text-white/60" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="font-mono text-xs text-white/40">{trip.folio}</p>
          <h1 className="truncate text-lg font-bold leading-tight text-white">{trip.passengerName}</h1>
        </div>
        {operationalStatus && (
          <span className="shrink-0 rounded-lg bg-divoc-gold/10 px-2.5 py-1 text-xs font-medium text-divoc-gold">
            {OPERATIONAL_STATUS_LABELS[operationalStatus]}
          </span>
        )}
        {severity && (
          <span className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium ${SEVERITY_CLASSES[severity]}`}>
            {SEVERITY_LABELS[severity]}
          </span>
        )}
      </div>

      {canContact && (
        <button
          onClick={handleContact}
          disabled={contactLoading}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-divoc-gold/30 bg-divoc-gold/10 px-4 py-3 text-sm font-semibold text-divoc-gold transition active:scale-[0.98] disabled:opacity-50"
        >
          {contactLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserCheck className="h-4 w-4" />}
          Registrar contacto con pasajero
        </button>
      )}

      <div className="rounded-2xl border border-white/8 bg-divoc-surface px-4 py-4">
        <p className="text-3xl font-bold tabular-nums text-divoc-gold">{time}</p>
        <p className="text-sm capitalize text-white/40">{date}</p>
      </div>

      <div className="space-y-4 rounded-2xl border border-white/8 bg-divoc-surface px-4 py-4">
        <p className="text-xs font-semibold uppercase tracking-widest text-white/30">Ruta</p>
        <button onClick={() => openMaps(trip.pickup)} className="group flex w-full items-start gap-3 text-left">
          <div className="mt-1 flex flex-col items-center gap-1">
            <div className="h-3 w-3 rounded-full bg-divoc-gold" />
            <div className="h-6 w-0.5 bg-white/10" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-white/40">Recogida</p>
            <p className="text-sm font-medium leading-snug text-white transition group-hover:text-divoc-gold">{trip.pickup}</p>
          </div>
          <Navigation className="mt-1 h-4 w-4 shrink-0 text-white/20 transition group-hover:text-divoc-gold" />
        </button>
        <button onClick={() => openMaps(trip.dropoff)} className="group flex w-full items-start gap-3 text-left">
          <div className="mt-1 h-3 w-3 rounded-full bg-white/30" />
          <div className="min-w-0 flex-1">
            <p className="text-xs text-white/40">Destino</p>
            <p className="text-sm font-medium leading-snug text-white transition group-hover:text-divoc-gold">{trip.dropoff}</p>
          </div>
          <Navigation className="mt-1 h-4 w-4 shrink-0 text-white/20 transition group-hover:text-divoc-gold" />
        </button>
      </div>

      <div className="space-y-4 rounded-2xl border border-white/8 bg-divoc-surface px-4 py-4">
        <p className="text-xs font-semibold uppercase tracking-widest text-white/30">Pasajero</p>
        <InfoRow icon={<Users className="h-4 w-4 text-white/50" />} label="Nombre" value={trip.passengerName} />
        {trip.passengerPhone && (
          <a href={`tel:${trip.passengerPhone}`} className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/8">
              <Phone className="h-4 w-4 text-divoc-gold" />
            </div>
            <div>
              <p className="text-xs text-white/40">Teléfono</p>
              <p className="text-sm font-medium text-divoc-gold">{trip.passengerPhone}</p>
            </div>
          </a>
        )}
        <InfoRow icon={<Users className="h-4 w-4 text-white/50" />} label="Pasajeros" value={`${trip.passengers} persona${trip.passengers !== 1 ? 's' : ''}`} />
        {trip.luggage > 0 && (
          <InfoRow icon={<MapPin className="h-4 w-4 text-white/50" />} label="Equipaje" value={`${trip.luggage} bulto${trip.luggage !== 1 ? 's' : ''}`} />
        )}
      </div>

      {trip.vehicle && (
        <div className="space-y-4 rounded-2xl border border-white/8 bg-divoc-surface px-4 py-4">
          <p className="text-xs font-semibold uppercase tracking-widest text-white/30">Vehículo asignado</p>
          <InfoRow icon={<Car className="h-4 w-4 text-white/50" />} label="Unidad"
            value={`${trip.vehicle.brand} ${trip.vehicle.model} ${trip.vehicle.year}${trip.vehicle.color ? ` · ${trip.vehicle.color}` : ''}`} />
          <InfoRow icon={<MapPin className="h-4 w-4 text-white/50" />} label="Placas" value={trip.vehicle.plate} />
        </div>
      )}

      {trip.notes && (
        <div className="space-y-2 rounded-2xl border border-white/8 bg-divoc-surface px-4 py-4">
          <p className="text-xs font-semibold uppercase tracking-widest text-white/30">Notas</p>
          <div className="flex items-start gap-2">
            <FileText className="mt-0.5 h-4 w-4 shrink-0 text-white/30" />
            <p className="text-sm leading-relaxed text-white/70">{trip.notes}</p>
          </div>
        </div>
      )}

      {operationalStatus === 'completed' && (
        <div className="flex items-center gap-3 rounded-2xl border border-green-500/30 bg-green-500/10 px-4 py-4">
          <CheckCircle2 className="h-6 w-6 shrink-0 text-green-400" />
          <div>
            <p className="font-semibold text-green-300">Servicio completado</p>
            <p className="text-sm text-green-300/60">Buen trabajo.</p>
          </div>
        </div>
      )}

      {operationalStatus && !['completed', 'cancelled'].includes(operationalStatus) && (
        <div className="fixed bottom-20 left-0 right-0 px-4 pb-2">
          <div className="mx-auto max-w-md space-y-2">
            {operationalStatus === 'assigned' && (
              <ActionButton busy={actionLoading} onClick={() => handleAction('en_route_pickup')}>
                En camino al punto
              </ActionButton>
            )}
            {operationalStatus === 'en_route_pickup' && (
              <ActionButton busy={actionLoading} onClick={() => handleAction('passenger_on_board')}>
                Pasajero a bordo
              </ActionButton>
            )}
            {operationalStatus === 'passenger_on_board' && (
              <ActionButton busy={actionLoading} variant="success" onClick={() => handleAction('in_transit')}>
                Iniciar tránsito
              </ActionButton>
            )}
            {operationalStatus === 'in_transit' && (
              <>
                <ActionButton busy={actionLoading} variant="waiting" onClick={() => handleAction('waiting')}>
                  Iniciar parada / Waiting Time
                </ActionButton>
                <ActionButton busy={actionLoading} variant="success" onClick={() => handleAction('finishing')}>
                  Finalizar recorrido
                </ActionButton>
              </>
            )}
            {operationalStatus === 'waiting' && (
              <ActionButton busy={actionLoading} onClick={() => handleAction('in_transit')}>
                Reanudar tránsito
              </ActionButton>
            )}
            {operationalStatus === 'finishing' && (
              <ActionButton busy={actionLoading} variant="success" onClick={() => handleAction('completed')}>
                Completar servicio
              </ActionButton>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
