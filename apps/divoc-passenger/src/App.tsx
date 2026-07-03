import { useEffect, useState } from 'react'
import { io as socketIO } from 'socket.io-client'
import { LockKeyhole, Radio, WifiOff } from 'lucide-react'
import type { PassengerTrip } from '@divoc/shared-types'
import { fetchTrip } from './lib/api'
import LoadingScreen from './components/LoadingScreen'
import TripStatus from './components/TripStatus'
import TripDetails from './components/TripDetails'
import RouteMap from './components/RouteMap'
import DriverCard from './components/DriverCard'
import ChangeRequestForm from './components/ChangeRequestForm'

type AppState = 'loading' | 'loaded' | 'invalid'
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
  const token = extractToken()

  useEffect(() => {
    if (!token) {
      setState('invalid')
      return
    }
    fetchTrip(token)
      .then(result => {
        setTrip(result)
        setState('loaded')
      })
      .catch(() => setState('invalid'))
  }, [token])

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
      setTrip(previous => previous
        ? {
            ...previous,
            status: data.status,
            ...(data.reason ? { cancellationReason: data.reason } : {}),
          }
        : previous
      )
    })

    return () => {
      socket.disconnect()
    }
  }, [token, state])

  if (state === 'loading') return <LoadingScreen />

  if (state === 'invalid' || !trip) {
    return (
      <div className="cockpit-bg flex min-h-dvh items-center justify-center px-5 py-10">
        <div className="glass-card w-full max-w-md rounded-3xl p-7 text-center sm:p-9">
          <div className="font-serif text-2xl tracking-[0.12em] text-white">DIVOC</div>
          <div className="mx-auto my-6 flex h-14 w-14 items-center justify-center rounded-2xl border border-red-400/15 bg-red-400/5">
            <LockKeyhole className="h-6 w-6 text-red-300" aria-hidden="true" />
          </div>
          <p className="font-semibold text-white">Enlace no válido o expirado</p>
          <p className="mx-auto mt-2 max-w-xs text-sm leading-6 text-white/45">
            Este enlace de seguimiento ya no está disponible. Contacte a su coordinador de servicios si necesita asistencia.
          </p>
        </div>
      </div>
    )
  }

  const showDriver = DRIVER_STATUSES.includes(trip.status) && trip.driver && trip.vehicle
  const showChangeRequest = ACTIVE_STATUSES.includes(trip.status) && trip.status !== 'pending'

  return (
    <div className="cockpit-bg min-h-dvh">
      <header className="relative z-[1000] border-b border-white/[0.07] bg-divoc-ink/65 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <span className="font-serif text-xl tracking-[0.12em] text-white">DIVOC</span>
            <span className="hidden h-5 w-px bg-white/10 sm:block" />
            <span className="hidden text-xs text-white/35 sm:block">Servicio ejecutivo</span>
          </div>
          <div className="flex items-center gap-2">
            <ConnectionBadge state={connection} />
            <span className="rounded-full border border-white/10 bg-white/[0.035] px-3 py-1.5 font-mono text-[10px] tracking-wide text-white/45 sm:text-xs">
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
            <RouteMap trip={trip} />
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

        <footer className="flex flex-col items-center justify-between gap-2 pb-3 pt-8 text-center text-[11px] text-white/25 sm:flex-row sm:text-left">
          <span>Servicio ejecutivo · DIVOC</span>
          <span>Este enlace contiene información privada de su traslado.</span>
        </footer>
      </main>
    </div>
  )
}

function ConnectionBadge({ state }: { state: ConnectionState }) {
  const connected = state === 'connected'
  const Icon = connected ? Radio : WifiOff
  const label = connected ? 'En vivo' : state === 'connecting' ? 'Conectando' : 'Sin conexión'

  return (
    <div
      className={`hidden items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] sm:flex ${
        connected
          ? 'border-emerald-400/15 bg-emerald-400/[0.07] text-emerald-300'
          : 'border-white/10 bg-white/[0.035] text-white/35'
      }`}
      title={connected ? 'Actualizaciones del servicio activas' : 'Intentando conectar con actualizaciones en vivo'}
    >
      <Icon className={`h-3 w-3 ${connected ? 'animate-pulse-slow' : ''}`} aria-hidden="true" />
      {label}
    </div>
  )
}
