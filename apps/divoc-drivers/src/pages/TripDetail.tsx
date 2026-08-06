import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  OPERATIONAL_STATUS_LABELS,
  computeSeverity,
  waitingTimeMarkThresholdMin,
  type SeverityLevel,
} from '@divoc/shared-types'
import {
  ArrowLeft,
  Car,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  MapPin,
  Navigation,
  Phone,
  UserCheck,
  Users,
  Bell,
  HandCoins,
  AlertTriangle,
  WifiOff,
} from 'lucide-react'
import { api, getCurrentLocation, isRetryableError, watchMyLocation } from '@/lib/api'
import { getDriverSocket } from '@/lib/socket'
import type { OperationalStatus, Trip } from '@/types'

function formatElapsed(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const m = Math.floor(totalSeconds / 60)
  const s = totalSeconds % 60
  return `${m}m ${String(s).padStart(2, '0')}s`
}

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
        <p className="text-xs text-white/60">{label}</p>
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
  // green-700 (#15803d), not green-500: white on green-500 is 2.28:1, below AA.
  const styles = variant === 'success'
    ? 'bg-green-700 text-white'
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
  const [confirmLoading, setConfirmLoading] = useState(false)
  const [elapsedMs, setElapsedMs] = useState(0)
  const [justRegistered, setJustRegistered] = useState(false)
  const [stopLoading, setStopLoading] = useState<string | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [failedAction, setFailedAction] = useState<OperationalStatus | null>(null)

  // A transient network failure must not look like "this trip doesn't exist":
  // only a definitive answer from the server (404/403/401) sends the driver back.
  const load = useCallback(async () => {
    if (!id) return
    setLoading(true)
    try {
      const { trip: value } = await api.getMyTrip(id)
      setTrip(value)
      setLoadFailed(false)
    } catch (error) {
      if (isRetryableError(error)) setLoadFailed(true)
      else navigate('/', { replace: true })
    } finally {
      setLoading(false)
    }
  }, [id, navigate])

  useEffect(() => { void load() }, [load])

  // Live-ticking WT clock — purely cosmetic (animates elapsed time from the
  // server-provided session start). The marks count itself is never guessed
  // client-side, only bumped by the socket event below or a refetch.
  const wtSessionStartedAt = trip?.waitingTimeSessionStartedAt
  useEffect(() => {
    if (!wtSessionStartedAt) { setElapsedMs(0); return }
    const start = new Date(wtSessionStartedAt).getTime()
    const tick = () => setElapsedMs(Date.now() - start)
    tick()
    const intervalId = setInterval(tick, 1000)
    return () => clearInterval(intervalId)
  }, [wtSessionStartedAt])

  // Server-authoritative: only the socket push (or a refetch) can advance
  // waitingTimeMarksCount — the client never invents a mark on its own.
  useEffect(() => {
    if (!trip?.id) return
    const socket = getDriverSocket()
    if (!socket) return

    const onMark = (data: { id: string; markNumber: number }) => {
      if (data.id !== trip.id) return
      setTrip(current => current ? { ...current, waitingTimeMarksCount: data.markNumber } : current)
      setJustRegistered(true)
      setTimeout(() => setJustRegistered(false), 4000)
    }
    socket.on('trip:waiting_time_registered', onMark)
    return () => { socket.off('trip:waiting_time_registered', onMark) }
  }, [trip?.id])

  // Stream live GPS to the ops map only while actually en route with the trip —
  // off in terminal/waiting states to avoid draining battery for no reason.
  const operationalStatusForWatch = trip?.operationalStatus
  useEffect(() => {
    const active = operationalStatusForWatch
      ? ['en_route_pickup', 'at_point', 'passenger_on_board', 'in_transit'].includes(operationalStatusForWatch)
      : false
    if (!active) return
    const stop = watchMyLocation()
    return stop
  }, [operationalStatusForWatch])

  async function handleAction(status: OperationalStatus) {
    if (!trip) return
    setActionLoading(true)
    setFailedAction(null)
    try {
      const location = await getCurrentLocation()
      const { trip: updated } = await api.updateTripStatus(trip.id, status, location)
      setTrip(updated)
    } catch {
      // The main action of the app used to fail silently: the spinner stopped,
      // nothing changed and the driver was left guessing. Keep the failure on
      // screen until it is resolved or dismissed.
      setFailedAction(status)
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

  async function handleStop(stopId: string, status: 'arrived' | 'completed') {
    if (!trip) return
    setStopLoading(stopId)
    try {
      const { trip: updated } = await api.updateTripStop(trip.id, stopId, status)
      setTrip(updated)
    } finally {
      setStopLoading(null)
    }
  }

  async function handleConfirm() {
    if (!trip) return
    setConfirmLoading(true)
    try {
      const { trip: updated } = await api.confirmTrip(trip.id)
      setTrip(updated)
      window.dispatchEvent(new Event('divoc:trips-changed'))
    } finally {
      setConfirmLoading(false)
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
  if (loadFailed && !trip) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-red-500/30 bg-red-500/10">
          <WifiOff className="h-7 w-7 text-red-400" />
        </div>
        <p className="font-medium text-white">No pudimos cargar el viaje</p>
        <p className="mt-1 max-w-xs text-sm text-white/60">
          El viaje sigue ahí. Revisa tu conexión e inténtalo otra vez.
        </p>
        <button
          type="button"
          onClick={() => void load()}
          className="mt-5 min-h-14 w-full max-w-xs rounded-xl bg-divoc-gold text-base font-semibold text-divoc-navy"
        >
          Reintentar
        </button>
        <button
          type="button"
          onClick={() => navigate('/', { replace: true })}
          className="mt-3 min-h-14 w-full max-w-xs rounded-xl border border-white/10 text-base font-medium text-white/60"
        >
          Volver a Hoy
        </button>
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
  const canContact = !contacted && (
    operationalStatus === 'assigned' || operationalStatus === 'en_route_pickup' || operationalStatus === 'at_point'
  )

  return (
    <div className="space-y-5 px-4 py-6 pb-28">
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => navigate(-1)} aria-label="Volver"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-divoc-surface">
          <ArrowLeft className="h-6 w-6 text-white/60" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="font-mono text-xs text-white/60">{trip.folio}</p>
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

      {!trip.driverConfirmedAt && (
        <button
          onClick={handleConfirm}
          disabled={confirmLoading}
          className="flex min-h-14 w-full items-center justify-center gap-2 rounded-xl border border-divoc-gold bg-divoc-gold px-4 text-base font-semibold text-divoc-navy transition active:scale-[0.98] disabled:opacity-50"
        >
          {confirmLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Bell className="h-5 w-5" />}
          Confirmar viaje
        </button>
      )}

      {canContact && (
        <button
          onClick={handleContact}
          disabled={contactLoading}
          className="flex min-h-14 w-full items-center justify-center gap-2 rounded-xl border border-divoc-gold/30 bg-divoc-gold/10 px-4 text-base font-semibold text-divoc-gold transition active:scale-[0.98] disabled:opacity-50"
        >
          {contactLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : <UserCheck className="h-5 w-5" />}
          Registrar contacto con pasajero
        </button>
      )}

      <div className="rounded-2xl border border-white/10 bg-divoc-surface px-4 py-4">
        <p className="text-3xl font-bold tabular-nums text-divoc-gold">{time}</p>
        <p className="text-sm capitalize text-white/60">{date}</p>
      </div>

      {trip.waitingTimeSessionType && (
        <div className={`space-y-1 rounded-2xl border px-4 py-4 transition-colors ${
          justRegistered ? 'border-amber-400 bg-amber-400/20' : 'border-amber-400/30 bg-amber-400/10'
        }`}>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-amber-300">
            <Clock className="h-3.5 w-3.5" />
            {trip.waitingTimeSessionType === 'pre_transit' ? 'Espera antes de iniciar' : 'Tiempo de espera'}
          </div>
          <p className="text-2xl font-bold tabular-nums text-amber-200">{formatElapsed(elapsedMs)}</p>
          <p className="text-xs text-amber-300/70">
            {trip.waitingTimeMarksCount > 0
              ? `${trip.waitingTimeMarksCount} marca${trip.waitingTimeMarksCount !== 1 ? 's' : ''} registrada${trip.waitingTimeMarksCount !== 1 ? 's' : ''} en bitácora`
              : `Primera marca en ${waitingTimeMarkThresholdMin(1)} min`}
          </p>
          {justRegistered && (
            <p className="text-xs font-semibold text-amber-200">Nueva marca de tiempo de espera registrada</p>
          )}
        </div>
      )}

      <div className="space-y-4 rounded-2xl border border-white/10 bg-divoc-surface px-4 py-4">
        <p className="text-xs font-semibold uppercase tracking-widest text-white/60">Ruta</p>
        {trip.stops.length > 2 ? trip.stops.map((stop, index) => {
          const previousCompleted = trip.stops.slice(0, index).every(item => item.status === 'completed')
          const canUpdateStop = trip.status === 'in_progress' && previousCompleted
          return (
          <div key={stop.id} className="flex w-full items-start gap-3">
            <div className="mt-1 flex flex-col items-center gap-1">
              <div className={`h-3 w-3 rounded-full ${
                stop.status === 'completed' ? 'bg-emerald-400'
                  : stop.status === 'arrived' ? 'bg-sky-400' : 'bg-divoc-gold'
              }`} />
              {index < trip.stops.length - 1 && <div className="h-8 w-0.5 bg-white/10" />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs text-white/60">
                Parada {index + 1} · {new Date(stop.plannedAt).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}
              </p>
              <p className="text-sm font-medium leading-snug text-white">{stop.address}</p>
              {stop.dropoffs.length > 0 && <p className="text-xs text-sky-300">Bajan: {stop.dropoffs.map(item => item.itineraryPassenger.name).join(', ')}</p>}
              {stop.pickups.length > 0 && <p className="text-xs text-emerald-300">Suben: {stop.pickups.map(item => item.itineraryPassenger.name).join(', ')}</p>}
              {canUpdateStop && stop.status !== 'completed' && (
                <button type="button"
                  disabled={stopLoading === stop.id}
                  onClick={() => handleStop(stop.id, stop.status === 'planned' ? 'arrived' : 'completed')}
                  className="mt-2 inline-flex min-h-11 items-center rounded-lg border border-divoc-gold/30 px-4 text-base font-semibold text-divoc-gold disabled:opacity-50">
                  {stopLoading === stop.id
                    ? 'Guardando…'
                    : stop.status === 'planned' ? 'Llegué a la parada' : 'Completar parada'}
                </button>
              )}
            </div>
            <button type="button" onClick={() => openMaps(stop.address)} aria-label={`Abrir mapa de parada ${index + 1}`}
              className="flex h-12 w-12 shrink-0 items-center justify-center text-white/60 transition hover:text-divoc-gold">
              <Navigation className="h-6 w-6" />
            </button>
          </div>
          )
        }) : (
        <>
        <button onClick={() => openMaps(trip.pickup)} className="group flex w-full items-start gap-3 text-left">
          <div className="mt-1 flex flex-col items-center gap-1">
            <div className="h-3 w-3 rounded-full bg-divoc-gold" />
            <div className="h-6 w-0.5 bg-white/10" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-white/60">Recogida</p>
            <p className="text-sm font-medium leading-snug text-white transition group-hover:text-divoc-gold">{trip.pickup}</p>
          </div>
          <Navigation className="mt-1 h-4 w-4 shrink-0 text-white/60 transition group-hover:text-divoc-gold" />
        </button>
        <button onClick={() => openMaps(trip.dropoff)} className="group flex w-full items-start gap-3 text-left">
          <div className="mt-1 h-3 w-3 rounded-full bg-white/30" />
          <div className="min-w-0 flex-1">
            <p className="text-xs text-white/60">Destino</p>
            <p className="text-sm font-medium leading-snug text-white transition group-hover:text-divoc-gold">{trip.dropoff}</p>
          </div>
          <Navigation className="mt-1 h-4 w-4 shrink-0 text-white/60 transition group-hover:text-divoc-gold" />
        </button>
        </>
        )}
      </div>

      <div className="space-y-4 rounded-2xl border border-white/10 bg-divoc-surface px-4 py-4">
        <p className="text-xs font-semibold uppercase tracking-widest text-white/60">Pasajero</p>
        <InfoRow icon={<Users className="h-4 w-4 text-white/50" />} label="Nombre" value={trip.passengerName} />
        {trip.passengerPhone && (
          <a href={`tel:${trip.passengerPhone}`} className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10">
              <Phone className="h-4 w-4 text-divoc-gold" />
            </div>
            <div>
              <p className="text-xs text-white/60">Teléfono</p>
              <p className="text-sm font-medium text-divoc-gold">{trip.passengerPhone}</p>
            </div>
          </a>
        )}
        <InfoRow icon={<Users className="h-4 w-4 text-white/50" />} label="Pasajeros" value={`${trip.passengers} persona${trip.passengers !== 1 ? 's' : ''}`} />
        {trip.luggage > 0 && (
          <InfoRow icon={<MapPin className="h-4 w-4 text-white/50" />} label="Equipaje" value={`${trip.luggage} bulto${trip.luggage !== 1 ? 's' : ''}`} />
        )}
        <InfoRow
          icon={<HandCoins className="h-4 w-4 text-white/50" />}
          label="Propina"
          value={trip.client?.tipAllowed === false ? 'Este cliente no permite propina' : 'Este cliente permite propina'}
        />
      </div>

      {trip.vehicle && (
        <div className="space-y-4 rounded-2xl border border-white/10 bg-divoc-surface px-4 py-4">
          <p className="text-xs font-semibold uppercase tracking-widest text-white/60">Vehículo asignado</p>
          <InfoRow icon={<Car className="h-4 w-4 text-white/50" />} label="Unidad"
            value={`${trip.vehicle.brand} ${trip.vehicle.model} ${trip.vehicle.year}${trip.vehicle.color ? ` · ${trip.vehicle.color}` : ''}`} />
          <InfoRow icon={<MapPin className="h-4 w-4 text-white/50" />} label="Placas" value={trip.vehicle.plate} />
        </div>
      )}

      {trip.notes && (
        <div className="space-y-2 rounded-2xl border border-white/10 bg-divoc-surface px-4 py-4">
          <p className="text-xs font-semibold uppercase tracking-widest text-white/60">Notas</p>
          <div className="flex items-start gap-2">
            <FileText className="mt-0.5 h-4 w-4 shrink-0 text-white/60" />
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
            {failedAction && (
              <div role="alert" className="rounded-xl border border-red-500/40 bg-red-500/15 px-4 py-3 backdrop-blur">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-300" />
                  <p className="flex-1 text-sm text-red-200">
                    No se pudo registrar «{OPERATIONAL_STATUS_LABELS[failedAction]}». El estado sigue como estaba.
                  </p>
                </div>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => void handleAction(failedAction)}
                    className="min-h-11 flex-1 rounded-lg bg-red-500 text-base font-semibold text-white disabled:opacity-50"
                  >
                    Reintentar
                  </button>
                  <button
                    type="button"
                    onClick={() => setFailedAction(null)}
                    className="min-h-11 rounded-lg border border-red-500/40 px-4 text-base font-medium text-red-200"
                  >
                    Cerrar
                  </button>
                </div>
              </div>
            )}
            {operationalStatus === 'assigned' && (
              <ActionButton busy={actionLoading} onClick={() => handleAction('en_route_pickup')}>
                En camino al punto
              </ActionButton>
            )}
            {operationalStatus === 'en_route_pickup' && (
              <ActionButton busy={actionLoading} onClick={() => handleAction('at_point')}>
                En Punto
              </ActionButton>
            )}
            {operationalStatus === 'at_point' && (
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
              trip.paymentType === 'direct' && !trip.service ? (
                <ActionButton busy={false} variant="waiting" onClick={() => navigate(`/viaje/${trip.id}/cobro`)}>
                  Registrar Cobro
                </ActionButton>
              ) : (
                <ActionButton busy={actionLoading} variant="success" onClick={() => handleAction('completed')}>
                  Completar servicio
                </ActionButton>
              )
            )}
          </div>
        </div>
      )}
    </div>
  )
}
