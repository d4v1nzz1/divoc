import { Suspense, lazy, useCallback, useEffect, useState } from 'react'
import { io as socketIO } from 'socket.io-client'
import { CloudOff, LockKeyhole, Radio, RotateCw, WifiOff } from 'lucide-react'
import type { PassengerTrip } from '@divoc/shared-types'
import { fetchTrip, isTokenRejected } from './lib/api'
import LoadingScreen from './components/LoadingScreen'
import TripStatus from './components/TripStatus'
import TripDetails from './components/TripDetails'
import DriverCard from './components/DriverCard'
import ChangeRequestForm from './components/ChangeRequestForm'

/**
 * Leaflet + react-leaflet is the single heaviest dependency in this bundle and
 * nothing above the fold needs it. Splitting it out lets the status block, the
 * trip details and the socket connection render on the first payload; the map
 * arrives on a second request (UX-193). The realtime wiring below is unaffected
 * — the socket lives in this component and never touches the map.
 */
const RouteMap = lazy(() => import('./components/RouteMap'))

/**
 * `invalid` is a dead end and must be reserved for a token the API actually
 * rejected. `error` covers every recoverable failure and always offers a retry.
 */
type AppState = 'loading' | 'loaded' | 'invalid' | 'error'
type ConnectionState = 'connecting' | 'connected' | 'offline'

const ACTIVE_STATUSES = ['pending', 'confirmed', 'assigned', 'in_progress']
const DRIVER_STATUSES = ['assigned', 'in_progress']

function extractToken(): string | null {
  const match = window.location.pathname.match(/\/viaje\/([a-f0-9]{64})/)
  return match ? match[1] : null
}

export default function App() {
  const [state, setState] = useState<AppState>('loading')
  const [trip, setTrip] = useState<PassengerTrip | null>(null)
  const [connection, setConnection] = useState<ConnectionState>('connecting')
  const [attempt, setAttempt] = useState(0)
  const token = extractToken()

  const retry = useCallback(() => setAttempt(current => current + 1), [])

  useEffect(() => {
    if (!token) {
      setState('invalid')
      return
    }
    let cancelled = false
    setState('loading')
    fetchTrip(token)
      .then(result => {
        if (cancelled) return
        setTrip(result)
        setState('loaded')
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setState(isTokenRejected(err) ? 'invalid' : 'error')
      })
    return () => {
      cancelled = true
    }
  }, [token, attempt])

  useEffect(() => {
    if (!token || state !== 'loaded') return
    const socket = socketIO('/passenger', {
      auth: { token },
      transports: ['websocket', 'polling'],
    })

    socket.on('connect', () => setConnection('connected'))
    socket.on('disconnect', () => setConnection('offline'))
    socket.on('connect_error', () => setConnection('offline'))
    socket.on('trip:status_changed', (data: { status: PassengerTrip['status']; reason?: string }) => {
      // Apply the transition immediately, then reload the trip so that data
      // which only arrives with the new status (driver, vehicle) shows up too.
      setTrip(previous => previous
        ? {
            ...previous,
            status: data.status,
            ...(data.reason ? { cancellationReason: data.reason } : {}),
          }
        : previous
      )
      fetchTrip(token)
        .then(setTrip)
        // Keep the optimistic update on a failed refresh; the screen stays usable.
        .catch(() => undefined)
    })

    return () => {
      socket.disconnect()
    }
  }, [token, state])

  if (state === 'loading') return <LoadingScreen />

  if (state === 'error') {
    return (
      <NoticeScreen
        icon={CloudOff}
        iconClass="text-amber-300"
        frameClass="border border-amber-400/15 bg-amber-400/5"
        title="No pudimos cargar su servicio"
        description="Revise su conexión a internet e inténtelo de nuevo. Su enlace sigue siendo válido."
      >
        <button
          type="button"
          onClick={retry}
          className="mt-6 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-divoc-gold px-4 py-3 text-sm font-semibold text-divoc-night transition hover:bg-divoc-gold-2"
        >
          <RotateCw className="h-4 w-4" aria-hidden="true" />
          Reintentar
        </button>
      </NoticeScreen>
    )
  }

  if (state === 'invalid' || !trip) {
    return (
      <NoticeScreen
        icon={LockKeyhole}
        iconClass="text-red-300"
        frameClass="border border-red-400/15 bg-red-400/5"
        title="Enlace no válido o expirado"
        description="Este enlace de seguimiento ya no está disponible. Contacte a su coordinador de servicios si necesita asistencia."
      />
    )
  }

  const showDriver = DRIVER_STATUSES.includes(trip.status) && trip.driver && trip.vehicle
  const showChangeRequest = ACTIVE_STATUSES.includes(trip.status) && trip.status !== 'pending'

  return (
    <div className="cockpit-bg min-h-dvh">
      <header className="relative z-[1000] border-b border-white/[0.07] bg-divoc-night/65 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <span className="font-serif text-xl tracking-[0.12em] text-white">DIVOC</span>
            <span className="hidden h-5 w-px bg-white/10 sm:block" />
            <span className="hidden text-xs text-dark-passenger-content-secondary sm:block">Servicio ejecutivo</span>
          </div>
          <div className="flex items-center gap-2">
            <ConnectionBadge state={connection} />
            <span className="rounded-full border border-white/10 bg-white/[0.035] px-3 py-1.5 font-mono text-[10px] tracking-wide text-white/75 sm:text-xs">
              {trip.folio}
            </span>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
        <div className={`trip-workspace animate-fade-in-up ${showDriver ? '' : 'without-driver'}`}>
          <div className="workspace-overview">
            <TripStatus status={trip.status} passengerName={trip.passengerName} />
          </div>

          <div className="workspace-route">
            <Suspense fallback={<MapPlaceholder />}>
              <RouteMap trip={trip} />
            </Suspense>
          </div>

          {showDriver && (
            <div className="workspace-driver">
              <DriverCard driver={trip.driver!} vehicle={trip.vehicle!} />
            </div>
          )}

          <div className="workspace-details">
            <TripDetails trip={trip} />
          </div>

          {showChangeRequest && token && (
            <div className="workspace-request">
              <ChangeRequestForm token={token} />
            </div>
          )}
        </div>

        <footer className="flex flex-col items-center justify-between gap-2 pb-3 pt-8 text-center text-[11px] text-dark-passenger-content-secondary sm:flex-row sm:text-left">
          <span>Servicio ejecutivo · DIVOC</span>
          <span>Este enlace contiene información privada de su traslado.</span>
        </footer>
      </main>
    </div>
  )
}

/**
 * Suspense fallback for the lazily loaded map. Reserves the map viewport's own
 * height at each breakpoint so the second payload does not shove the details
 * card down the page, and announces itself so the wait is not silent.
 */
function MapPlaceholder() {
  return (
    <section
      className="glass-card flex min-h-[22rem] items-center justify-center rounded-3xl sm:min-h-[27rem] lg:min-h-[32rem]"
      role="status"
      aria-busy="true"
    >
      <span className="text-sm text-dark-passenger-content-secondary">Cargando el mapa del trayecto…</span>
    </section>
  )
}

interface NoticeScreenProps {
  icon: typeof LockKeyhole
  iconClass: string
  frameClass: string
  title: string
  description: string
  children?: React.ReactNode
}

function NoticeScreen({ icon: Icon, iconClass, frameClass, title, description, children }: NoticeScreenProps) {
  return (
    <div className="cockpit-bg flex min-h-dvh items-center justify-center px-5 py-10">
      <main className="glass-card w-full max-w-md rounded-3xl p-7 text-center sm:p-9">
        <div className="font-serif text-2xl tracking-[0.12em] text-white">DIVOC</div>
        <div className={`mx-auto my-6 flex h-14 w-14 items-center justify-center rounded-2xl ${frameClass}`}>
          <Icon className={`h-6 w-6 ${iconClass}`} aria-hidden="true" />
        </div>
        <h1 className="text-base font-semibold text-white">{title}</h1>
        <p className="mx-auto mt-2 max-w-xs text-sm leading-6 text-white/75">{description}</p>
        {children}
      </main>
    </div>
  )
}

function ConnectionBadge({ state }: { state: ConnectionState }) {
  const connected = state === 'connected'
  const Icon = connected ? Radio : WifiOff
  const label = connected ? 'Estado en vivo' : state === 'connecting' ? 'Conectando' : 'Sin conexión'

  return (
    <div
      className={`hidden items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] sm:flex ${
        connected
          ? 'border-emerald-400/15 bg-emerald-400/[0.07] text-emerald-300'
          : 'border-white/10 bg-white/[0.035] text-dark-passenger-content-secondary'
      }`}
      title={connected
        ? 'Actualizaciones del estado del servicio en tiempo real'
        : 'Intentando conectar con las actualizaciones de estado'}
    >
      <Icon className={`h-3 w-3 ${connected ? 'animate-pulse-slow' : ''}`} aria-hidden="true" />
      {label}
    </div>
  )
}
