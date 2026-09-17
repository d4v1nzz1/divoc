import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  OPERATIONAL_STATUS_LABELS,
  computeSeverity,
  waitingTimeMarkThresholdMin,
  formatBusinessDate,
  formatBusinessTime,
  type OperationalStatusChangedEvent,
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
import { DRIVER_OPERATIONAL_STATUS_CHANGED_EVENT, getDriverSocket } from '@/lib/socket'
import type { OperationalStatus, Trip } from '@/types'
import { useRealtimeRefresh } from '@divoc/realtime-client'
import { useDriverConnectionState } from '@/hooks/useDriverConnectionState'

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
type StopUpdate = 'arrived' | 'completed'

const STOP_UPDATE_LABELS: Record<StopUpdate, string> = {
  arrived: 'Llegué a la parada',
  completed: 'Completar parada',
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
    <div className="flex min-h-14 items-center gap-3">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-divoc-carbon">
        {icon}
      </div>
      <div>
        <p className="text-base text-dark-driver-content-secondary">{label}</p>
        <p className="text-base font-medium leading-snug text-white">{value}</p>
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
      {busy ? <Loader2 className="h-6 w-6 animate-spin" /> : children}
    </button>
  )
}

export default function TripDetail() {
  const connectionState = useDriverConnectionState()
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
  const [failedAction, setFailedAction] = useState<{ status: OperationalStatus; reason?: string } | null>(null)
  const [failedStop, setFailedStop] = useState<{ id: string; status: StopUpdate } | null>(null)
  const [confirmFailed, setConfirmFailed] = useState(false)
  const [showWaitingForm, setShowWaitingForm] = useState(false)
  const [waitingConcept, setWaitingConcept] = useState('')
  const [waitingConceptError, setWaitingConceptError] = useState<string | null>(null)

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
  const externalUpdate = useRealtimeRefresh(
    ['reservations'],
    load,
    { connectionState, entityId: id, dirty: showWaitingForm || waitingConcept.length > 0 },
  )

  useEffect(() => {
    if (!id) return
    const onOperationalStatusChanged = (raw: Event) => {
      const data = (raw as CustomEvent<OperationalStatusChangedEvent>).detail
      if (!data || data.id !== id || showWaitingForm || waitingConcept.length > 0) return
      setTrip(current => current ? {
        ...current,
        status: data.administrativeStatus,
        operationalStatus: data.to,
        ...(data.to !== 'waiting' ? {
          waitingTimeSessionType: null,
          waitingTimeSessionStartedAt: null,
          waitingTimeMarksCount: 0,
        } : {}),
      } : current)
    }
    window.addEventListener(DRIVER_OPERATIONAL_STATUS_CHANGED_EVENT, onOperationalStatusChanged)
    return () => window.removeEventListener(DRIVER_OPERATIONAL_STATUS_CHANGED_EVENT, onOperationalStatusChanged)
  }, [id, showWaitingForm, waitingConcept.length])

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

  async function handleAction(status: OperationalStatus, reason?: string) {
    if (!trip) return
    setActionLoading(true)
    setFailedAction(null)
    try {
      const location = await getCurrentLocation()
      const { trip: updated } = await api.updateTripStatus(trip.id, status, location, reason)
      setTrip(updated)
      if (status === 'waiting') {
        setShowWaitingForm(false)
        setWaitingConcept('')
        setWaitingConceptError(null)
      }
    } catch {
      // The main action of the app used to fail silently: the spinner stopped,
      // nothing changed and the driver was left guessing. Keep the failure on
      // screen until it is resolved or dismissed.
      setFailedAction({ status, reason })
    } finally {
      setActionLoading(false)
    }
  }

  function startWaitingTime() {
    const concept = waitingConcept.trim()
    if (concept.length < 3) {
      setWaitingConceptError('Escribe un concepto de al menos 3 caracteres.')
      return
    }
    if (concept.length > 500) {
      setWaitingConceptError('El concepto no puede exceder 500 caracteres.')
      return
    }
    setWaitingConceptError(null)
    void handleAction('waiting', concept)
  }

  function cancelWaitingTime() {
    setShowWaitingForm(false)
    setWaitingConcept('')
    setWaitingConceptError(null)
    setFailedAction(null)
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

  // UX-237: a failed stop update used to leave the button back at its idle
  // label with the stop still marked as planned — indistinguishable from "I
  // never pressed it". A stop update carries no money, so retrying is safe.
  async function handleStop(stopId: string, status: StopUpdate) {
    if (!trip) return
    setStopLoading(stopId)
    setFailedStop(null)
    try {
      const { trip: updated } = await api.updateTripStop(trip.id, stopId, status)
      setTrip(updated)
    } catch {
      setFailedStop({ id: stopId, status })
    } finally {
      setStopLoading(null)
    }
  }

  // UX-237: same silent failure as the stop update. Confirming is an
  // acknowledgement, not a charge, so a retry cannot double-register anything.
  async function handleConfirm() {
    if (!trip) return
    setConfirmLoading(true)
    setConfirmFailed(false)
    try {
      const { trip: updated } = await api.confirmTrip(trip.id)
      setTrip(updated)
      window.dispatchEvent(new Event('divoc:trips-changed'))
    } catch {
      setConfirmFailed(true)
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
        <p className="text-lg font-medium text-white">No pudimos cargar el viaje</p>
        <p className="mt-1 max-w-xs text-base text-dark-driver-content-secondary">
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
          className="mt-3 min-h-14 w-full max-w-xs rounded-xl border border-dark-driver-line-control text-base font-medium text-dark-driver-content-secondary"
        >
          Volver a Hoy
        </button>
      </div>
    )
  }
  if (!trip) return null

  const scheduledAt = new Date(trip.scheduledAt)
  const time = formatBusinessTime(scheduledAt)
  const date = formatBusinessDate(scheduledAt, 'es-MX', {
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
    <div className="space-y-5 px-4 py-6 pb-40">
      {externalUpdate.updateAvailable && (
        <div role="status" className="flex items-center justify-between gap-3 rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-sm text-amber-200">
          <span>Hay una versión más reciente del viaje.</span>
          <button type="button" onClick={externalUpdate.reload} className="font-semibold underline">Recargar</button>
        </div>
      )}
      {/* UX-207: the back button is 56×56 now. Two status chips could not share
          that line at text-base on a 360px screen, so they moved to their own
          row below the title rather than the button being kept at 44px. */}
      <div className="space-y-3">
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => navigate(-1)} aria-label="Volver"
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-dark-driver-line-control bg-divoc-surface">
            <ArrowLeft className="h-6 w-6 text-dark-driver-content" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="font-mono text-base text-dark-driver-content-secondary">{trip.folio}</p>
            <h1 className="truncate text-xl font-bold leading-tight text-white">{trip.passengerName}</h1>
          </div>
        </div>
        {(operationalStatus || severity) && (
          <div className="flex flex-wrap gap-2">
            {operationalStatus && (
              <span className="rounded-lg bg-divoc-gold/10 px-2.5 py-1 text-base font-medium text-divoc-gold">
                {OPERATIONAL_STATUS_LABELS[operationalStatus]}
              </span>
            )}
            {severity && (
              <span className={`rounded-lg px-2.5 py-1 text-base font-medium ${SEVERITY_CLASSES[severity]}`}>
                {SEVERITY_LABELS[severity]}
              </span>
            )}
          </div>
        )}
      </div>

      {!trip.driverConfirmedAt && (
        <div className="space-y-2">
          <button
            onClick={handleConfirm}
            disabled={confirmLoading}
            className="flex min-h-14 w-full items-center justify-center gap-2 rounded-xl border border-divoc-gold bg-divoc-gold px-4 text-base font-semibold text-divoc-navy transition active:scale-[0.98] disabled:opacity-50"
          >
            {confirmLoading ? <Loader2 className="h-6 w-6 animate-spin" /> : <Bell className="h-6 w-6" />}
            Confirmar viaje
          </button>
          {confirmFailed && (
            <div role="alert" className="rounded-xl border border-red-500/40 bg-red-500/15 px-4 py-3">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-red-300" />
                <p className="flex-1 text-base text-red-200">
                  No se pudo registrar «Confirmar viaje». El viaje sigue sin confirmar.
                </p>
              </div>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  disabled={confirmLoading}
                  onClick={() => void handleConfirm()}
                  className="min-h-14 flex-1 rounded-lg bg-red-500 text-base font-semibold text-white disabled:opacity-50"
                >
                  Reintentar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmFailed(false)}
                  className="min-h-14 rounded-lg border border-red-500/40 px-4 text-base font-medium text-red-200"
                >
                  Cerrar
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {canContact && (
        <button
          onClick={handleContact}
          disabled={contactLoading}
          className="flex min-h-14 w-full items-center justify-center gap-2 rounded-xl border border-divoc-gold/30 bg-divoc-gold/10 px-4 text-base font-semibold text-divoc-gold transition active:scale-[0.98] disabled:opacity-50"
        >
          {contactLoading ? <Loader2 className="h-6 w-6 animate-spin" /> : <UserCheck className="h-6 w-6" />}
          Registrar contacto con pasajero
        </button>
      )}

      <div className="rounded-2xl border border-dark-driver-line bg-divoc-surface px-4 py-4">
        <p className="text-3xl font-bold tabular-nums text-divoc-gold">{time}</p>
        <p className="text-base capitalize text-dark-driver-content-secondary">{date}</p>
      </div>

      {trip.waitingTimeSessionType && (
        <div className={`space-y-1 rounded-2xl border px-4 py-4 transition-colors ${
          justRegistered ? 'border-amber-400 bg-amber-400/20' : 'border-amber-400/30 bg-amber-400/10'
        }`}>
          <div className="flex items-center gap-2 text-base font-semibold uppercase tracking-widest text-amber-300">
            <Clock className="h-5 w-5 shrink-0" />
            {trip.waitingTimeSessionType === 'pre_transit' ? 'Espera antes de iniciar' : 'Tiempo de espera'}
          </div>
          <p className="text-2xl font-bold tabular-nums text-amber-200">{formatElapsed(elapsedMs)}</p>
          {/* amber-300 at full opacity, not /70: waiting-time marks are billable
              minutes. The /70 composite read 6.22:1 on the idle tint and less on
              the `justRegistered` one — i.e. its real ratio moved with the state.
              Opaque amber-300 is 11.29:1 and does not move. */}
          <p className="text-base text-amber-300">
            {trip.waitingTimeMarksCount > 0
              ? `${trip.waitingTimeMarksCount} marca${trip.waitingTimeMarksCount !== 1 ? 's' : ''} registrada${trip.waitingTimeMarksCount !== 1 ? 's' : ''} en bitácora`
              : `Primera marca en ${waitingTimeMarkThresholdMin(1)} min`}
          </p>
          {justRegistered && (
            <p className="text-base font-semibold text-amber-200">Nueva marca de tiempo de espera registrada</p>
          )}
        </div>
      )}

      <div className="space-y-4 rounded-2xl border border-dark-driver-line bg-divoc-surface px-4 py-4">
        <p className="text-base font-semibold uppercase tracking-widest text-dark-driver-content-secondary">Ruta</p>
        {trip.stops.length > 2 ? trip.stops.map((stop, index) => {
          const previousCompleted = trip.stops.slice(0, index).every(item => item.status === 'completed')
          const canUpdateStop = trip.status === 'in_progress' && previousCompleted
          const nextStopStatus: StopUpdate = stop.status === 'planned' ? 'arrived' : 'completed'
          const stopFailed = failedStop?.id === stop.id
          return (
          <div key={stop.id} className="space-y-2">
            <div className="flex w-full items-stretch gap-3">
              <div className="flex flex-col items-center gap-1 pt-1">
                <div className={`h-3 w-3 shrink-0 rounded-full ${
                  stop.status === 'completed' ? 'bg-emerald-400'
                    : stop.status === 'arrived' ? 'bg-sky-400' : 'bg-divoc-gold'
                }`} />
                {index < trip.stops.length - 1 && <div className="min-h-8 w-0.5 flex-1 bg-dark-driver-line" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-base text-dark-driver-content-secondary">
                  Parada {index + 1} · {formatBusinessTime(stop.plannedAt, 'es-MX', { hour12: false })}
                </p>
                <p className="text-lg font-medium leading-snug text-white">{stop.address}</p>
                {stop.dropoffs.length > 0 && <p className="text-base text-sky-300">Bajan: {stop.dropoffs.map(item => item.itineraryPassenger.name).join(', ')}</p>}
                {stop.pickups.length > 0 && <p className="text-base text-emerald-300">Suben: {stop.pickups.map(item => item.itineraryPassenger.name).join(', ')}</p>}
              </div>
              <button type="button" onClick={() => openMaps(stop.address)} aria-label={`Abrir mapa de parada ${index + 1}`}
                className="flex h-14 w-14 shrink-0 items-center justify-center self-start rounded-xl border border-dark-driver-line-control text-dark-driver-content transition hover:text-divoc-gold">
                <Navigation className="h-6 w-6" />
              </button>
            </div>
            {/* UX-207: the stop action used to be an inline 44px chip wedged
                under the address, sharing its line-width with the map button.
                It is a primary action taken while parked with a passenger
                boarding, so it gets its own full-width 56px line. */}
            {canUpdateStop && stop.status !== 'completed' && (
              <div className="space-y-2 pl-6">
                <button type="button"
                  disabled={stopLoading === stop.id}
                  onClick={() => void handleStop(stop.id, nextStopStatus)}
                  className="flex min-h-14 w-full items-center justify-center rounded-xl border border-divoc-gold/30 bg-divoc-gold/10 px-4 text-base font-semibold text-divoc-gold disabled:opacity-50">
                  {stopLoading === stop.id ? 'Guardando…' : STOP_UPDATE_LABELS[nextStopStatus]}
                </button>
                {stopFailed && failedStop && (
                  <div role="alert" className="rounded-xl border border-red-500/40 bg-red-500/15 px-4 py-3">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-red-300" />
                      <p className="flex-1 text-base text-red-200">
                        No se pudo registrar «{STOP_UPDATE_LABELS[failedStop.status]}» en la parada {index + 1}. Sigue como estaba.
                      </p>
                    </div>
                    <div className="mt-2 flex gap-2">
                      <button
                        type="button"
                        disabled={stopLoading === stop.id}
                        onClick={() => void handleStop(failedStop.id, failedStop.status)}
                        className="min-h-14 flex-1 rounded-lg bg-red-500 text-base font-semibold text-white disabled:opacity-50"
                      >
                        Reintentar
                      </button>
                      <button
                        type="button"
                        onClick={() => setFailedStop(null)}
                        className="min-h-14 rounded-lg border border-red-500/40 px-4 text-base font-medium text-red-200"
                      >
                        Cerrar
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
          )
        }) : (
        <>
        <button onClick={() => openMaps(trip.pickup)}
          className="group flex min-h-14 w-full items-center gap-3 text-left">
          <div className="flex flex-col items-center gap-1 self-stretch pt-2">
            <div className="h-3 w-3 shrink-0 rounded-full bg-divoc-gold" />
            <div className="min-h-6 w-0.5 flex-1 bg-dark-driver-line" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-base text-dark-driver-content-secondary">Recogida</p>
            <p className="text-lg font-medium leading-snug text-white transition group-hover:text-divoc-gold">{trip.pickup}</p>
          </div>
          <Navigation className="h-6 w-6 shrink-0 self-start text-dark-driver-content transition group-hover:text-divoc-gold" />
        </button>
        <button onClick={() => openMaps(trip.dropoff)}
          className="group flex min-h-14 w-full items-center gap-3 text-left">
          <div className="flex w-3 justify-center self-stretch pt-2">
            <div className="h-3 w-3 shrink-0 rounded-full bg-dark-driver-content-secondary" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-base text-dark-driver-content-secondary">Destino</p>
            <p className="text-lg font-medium leading-snug text-white transition group-hover:text-divoc-gold">{trip.dropoff}</p>
          </div>
          <Navigation className="h-6 w-6 shrink-0 self-start text-dark-driver-content transition group-hover:text-divoc-gold" />
        </button>
        </>
        )}
      </div>

      <div className="space-y-4 rounded-2xl border border-dark-driver-line bg-divoc-surface px-4 py-4">
        <p className="text-base font-semibold uppercase tracking-widest text-dark-driver-content-secondary">Pasajero</p>
        <InfoRow icon={<Users className="h-6 w-6 text-dark-driver-content-secondary" />} label="Nombre" value={trip.passengerName} />
        {trip.passengerPhone && (
          // A phone link is a tap target: 56px, not the 40px the text alone gave it.
          <a href={`tel:${trip.passengerPhone}`} className="flex min-h-14 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-dark-driver-line-control">
              <Phone className="h-6 w-6 text-divoc-gold" />
            </div>
            <div>
              <p className="text-base text-dark-driver-content-secondary">Teléfono</p>
              <p className="text-lg font-medium text-divoc-gold">{trip.passengerPhone}</p>
            </div>
          </a>
        )}
        <InfoRow icon={<Users className="h-6 w-6 text-dark-driver-content-secondary" />} label="Pasajeros" value={`${trip.passengers} persona${trip.passengers !== 1 ? 's' : ''}`} />
        {trip.luggage > 0 && (
          <InfoRow icon={<MapPin className="h-6 w-6 text-dark-driver-content-secondary" />} label="Equipaje" value={`${trip.luggage} bulto${trip.luggage !== 1 ? 's' : ''}`} />
        )}
        <InfoRow
          icon={<HandCoins className="h-6 w-6 text-dark-driver-content-secondary" />}
          label="Propina"
          value={trip.client?.tipAllowed === false ? 'Este cliente no permite propina' : 'Este cliente permite propina'}
        />
      </div>

      {trip.vehicle && (
        <div className="space-y-4 rounded-2xl border border-dark-driver-line bg-divoc-surface px-4 py-4">
          <p className="text-base font-semibold uppercase tracking-widest text-dark-driver-content-secondary">Vehículo asignado</p>
          <InfoRow icon={<Car className="h-6 w-6 text-dark-driver-content-secondary" />} label="Unidad"
            value={`${trip.vehicle.brand} ${trip.vehicle.model} ${trip.vehicle.year}${trip.vehicle.color ? ` · ${trip.vehicle.color}` : ''}`} />
          <InfoRow icon={<MapPin className="h-6 w-6 text-dark-driver-content-secondary" />} label="Placas" value={trip.vehicle.plate} />
        </div>
      )}

      {trip.notes && (
        <div className="space-y-2 rounded-2xl border border-dark-driver-line bg-divoc-surface px-4 py-4">
          <p className="text-base font-semibold uppercase tracking-widest text-dark-driver-content-secondary">Notas</p>
          <div className="flex items-start gap-2">
            <FileText className="mt-0.5 h-6 w-6 shrink-0 text-dark-driver-content-secondary" />
            <p className="text-base leading-relaxed text-dark-driver-content">{trip.notes}</p>
          </div>
        </div>
      )}

      {operationalStatus === 'completed' && trip.paymentType === 'direct' && !trip.service && trip.directCollectionDeferred === false && (
        <ActionButton busy={false} variant="waiting" onClick={() => navigate(`/viaje/${trip.id}/cobro`)}>Registrar Cobro</ActionButton>
      )}
      {operationalStatus === 'completed' && trip.paymentType === 'direct' && !trip.service && trip.directCollectionDeferred && (
        <ActionButton busy={false} variant="waiting" onClick={() => navigate(`/viaje/${trip.id}/cobro?cierre=anticipado`)}>
          Finalizar servicio y cobrar
        </ActionButton>
      )}
      {operationalStatus === 'completed' && (
        <div className="flex items-center gap-3 rounded-2xl border border-green-500/30 bg-green-500/10 px-4 py-4">
          <CheckCircle2 className="h-6 w-6 shrink-0 text-green-400" />
          <div>
            <p className="text-lg font-semibold text-green-300">Servicio completado</p>
            <p className="text-base text-green-300">Buen trabajo.</p>
          </div>
        </div>
      )}

      {operationalStatus && !['completed', 'cancelled'].includes(operationalStatus) && (
        // bottom-24 (96px), not bottom-20: the tab bar grew to 77px when its
        // labels moved to text-base and its icons to h-6 (UX-207/UX-221).
        <div className="fixed bottom-24 left-0 right-0 px-4 pb-2">
          <div className="mx-auto max-w-md space-y-2">
            {failedAction && (
              <div role="alert" className="rounded-xl border border-red-500/40 bg-red-500/15 px-4 py-3 backdrop-blur">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-red-300" />
                  <p className="flex-1 text-base text-red-200">
                    No se pudo registrar «{OPERATIONAL_STATUS_LABELS[failedAction.status]}». El estado sigue como estaba.
                  </p>
                </div>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => void handleAction(failedAction.status, failedAction.reason)}
                    className="min-h-14 flex-1 rounded-lg bg-red-500 text-base font-semibold text-white disabled:opacity-50"
                  >
                    Reintentar
                  </button>
                  <button
                    type="button"
                    onClick={() => setFailedAction(null)}
                    className="min-h-14 rounded-lg border border-red-500/40 px-4 text-base font-medium text-red-200"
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
              showWaitingForm ? (
                <form
                  className="space-y-3 rounded-2xl border border-amber-400/40 bg-divoc-surface p-4 shadow-xl"
                  onSubmit={event => { event.preventDefault(); startWaitingTime() }}
                >
                  <div>
                    <label htmlFor="waiting-time-concept" className="block text-base font-semibold text-amber-300">
                      Concepto del Waiting Time
                    </label>
                    <input
                      id="waiting-time-concept"
                      type="text"
                      value={waitingConcept}
                      onChange={event => {
                        setWaitingConcept(event.target.value)
                        if (waitingConceptError) setWaitingConceptError(null)
                      }}
                      placeholder="Ej. Parada en OXXO"
                      minLength={3}
                      maxLength={500}
                      required
                      autoFocus
                      aria-describedby={waitingConceptError ? 'waiting-time-concept-error' : undefined}
                      aria-invalid={Boolean(waitingConceptError)}
                      className="mt-2 min-h-14 w-full rounded-xl border border-dark-driver-line-control bg-divoc-carbon px-4 text-base text-white placeholder:text-dark-driver-content-secondary focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400/30"
                    />
                    {waitingConceptError && (
                      <p id="waiting-time-concept-error" role="alert" className="mt-2 text-sm text-red-300">
                        {waitingConceptError}
                      </p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={cancelWaitingTime}
                      className="min-h-14 flex-1 rounded-xl border border-dark-driver-line-control px-4 text-base font-semibold text-white disabled:opacity-50"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={actionLoading}
                      className="flex min-h-14 flex-1 items-center justify-center gap-2 rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 text-base font-semibold text-amber-300 disabled:opacity-50"
                    >
                      {actionLoading ? <Loader2 className="h-6 w-6 animate-spin" /> : 'Iniciar Waiting Time'}
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <ActionButton busy={actionLoading} variant="waiting" onClick={() => { setFailedAction(null); setShowWaitingForm(true) }}>
                    Iniciar parada / Waiting Time
                  </ActionButton>
                  <ActionButton busy={actionLoading} variant="success" onClick={() => handleAction('finishing')}>
                    Finalizar recorrido
                  </ActionButton>
                </>
              )
            )}
            {operationalStatus === 'waiting' && (
              <ActionButton busy={actionLoading} onClick={() => handleAction('in_transit')}>
                Reanudar tránsito
              </ActionButton>
            )}
            {operationalStatus === 'finishing' && (
              trip.paymentType === 'direct' && !trip.service && !trip.directCollectionDeferred ? (
                <ActionButton busy={false} variant="waiting" onClick={() => navigate(`/viaje/${trip.id}/cobro`)}>
                  Registrar Cobro
                </ActionButton>
              ) : (
                <ActionButton busy={actionLoading} variant="success" onClick={() => handleAction('completed')}>
                  {trip.directCollectionDeferred ? 'Completar tramo y continuar' : 'Completar servicio'}
                </ActionButton>
              )
            )}
            {operationalStatus === 'finishing' && trip.paymentType === 'direct' && !trip.service && trip.directCollectionDeferred && (
              <ActionButton busy={actionLoading} variant="waiting" onClick={() => navigate(`/viaje/${trip.id}/cobro?cierre=anticipado`)}>
                Finalizar servicio y cobrar
              </ActionButton>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
