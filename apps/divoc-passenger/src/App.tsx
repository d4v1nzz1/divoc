import { useEffect, useState } from 'react'
import { io as socketIO } from 'socket.io-client'
import type { PassengerTrip } from '@divoc/shared-types'
import { fetchTrip } from './lib/api'
import LoadingScreen from './components/LoadingScreen'
import TripStatus from './components/TripStatus'
import TripDetails from './components/TripDetails'
import RouteMap from './components/RouteMap'
import DriverCard from './components/DriverCard'
import ChangeRequestForm from './components/ChangeRequestForm'

type AppState = 'loading' | 'loaded' | 'invalid'

const ACTIVE_STATUSES = ['pending', 'confirmed', 'assigned', 'in_progress']
const DRIVER_STATUSES = ['assigned', 'in_progress']

function extractToken(): string | null {
  const match = window.location.pathname.match(/\/viaje\/([a-f0-9]{64})/)
  return match ? match[1] : null
}

export default function App() {
  const [state, setState] = useState<AppState>('loading')
  const [trip, setTrip] = useState<PassengerTrip | null>(null)
  const token = extractToken()

  useEffect(() => {
    if (!token) { setState('invalid'); return }
    fetchTrip(token)
      .then(t => { setTrip(t); setState('loaded') })
      .catch(() => setState('invalid'))
  }, [token])

  // Real-time status updates via /passenger namespace
  useEffect(() => {
    if (!token || state !== 'loaded') return
    const socket = socketIO('/passenger', {
      auth: { token },
      transports: ['websocket', 'polling'],
    })
    socket.on('trip:status_changed', (data: { status: PassengerTrip['status']; reason?: string }) => {
      setTrip(prev => prev
        ? {
            ...prev,
            status: data.status,
            ...(data.reason ? { cancellationReason: data.reason } : {}),
          }
        : prev
      )
    })
    return () => { socket.disconnect() }
  }, [token, state])

  if (state === 'loading') return <LoadingScreen />

  if (state === 'invalid' || !trip) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center gap-4 px-6 text-center bg-divoc-navy">
        <div className="font-serif text-2xl text-white">DIVOC</div>
        <div className="w-12 h-12 rounded-full bg-red-500/10 flex items-center justify-center">
          <span className="text-2xl">🔗</span>
        </div>
        <p className="text-white font-semibold">Enlace no válido o expirado</p>
        <p className="text-white/50 text-sm max-w-xs">
          Este enlace de seguimiento ya no está disponible. Contacte a su coordinador de servicios si necesita asistencia.
        </p>
      </div>
    )
  }

  const showDriver = DRIVER_STATUSES.includes(trip.status) && trip.driver && trip.vehicle
  const showChangeRequest = ACTIVE_STATUSES.includes(trip.status) && trip.status !== 'pending'

  return (
    <div className="min-h-dvh bg-divoc-sand">
      {/* Header */}
      <header className="bg-divoc-navy px-5 py-4 flex items-center justify-between">
        <span className="font-serif text-xl text-white">DIVOC</span>
        <span className="text-xs text-white/40 font-mono">{trip.folio}</span>
      </header>

      {/* Content */}
      <main className="max-w-lg mx-auto px-4 py-6 space-y-4 animate-fade-in-up">

        {/* Status badge */}
        <div className="flex justify-center">
          <TripStatus status={trip.status} />
        </div>

        {/* Route map */}
        <RouteMap trip={trip} />

        {/* Driver card — only when assigned or in progress */}
        {showDriver && (
          <DriverCard
            driver={trip.driver!}
            vehicle={trip.vehicle!}
          />
        )}

        {/* Trip details */}
        <TripDetails trip={trip} />

        {/* Change request — only for active non-pending trips */}
        {showChangeRequest && token && (
          <ChangeRequestForm token={token} />
        )}

        {/* Completed / Cancelled messages */}
        {trip.status === 'completed' && (
          <div className="bg-emerald-50 rounded-2xl p-5 text-center">
            <p className="font-serif text-divoc-navy text-lg mb-1">¡Gracias por viajar con nosotros!</p>
            <p className="text-sm text-slate-500">Esperamos verle pronto en su próximo servicio ejecutivo.</p>
          </div>
        )}

        {trip.status === 'no_show' && (
          <div className="bg-orange-50 rounded-2xl p-5 text-center">
            <p className="text-sm text-orange-700 font-medium">El servicio fue marcado como no presentado.</p>
            <p className="text-xs text-orange-500 mt-1">Contáctenos para reprogramar su traslado.</p>
          </div>
        )}

        {/* Footer */}
        <p className="text-center text-xs text-slate-400 pb-4">
          Servicio ejecutivo · DIVOC
        </p>
      </main>
    </div>
  )
}
