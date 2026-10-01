import { Outlet, useLocation } from 'react-router-dom'
import ConnectionBadge from './ConnectionBadge'
import BottomNav from './BottomNav'
import TripAssignedBanner from './TripAssignedBanner'
import { useUnconfirmedTripsCount } from '@/hooks/useUnconfirmedTripsCount'
import { useCallback, useEffect, useState } from 'react'
import { invalidateServerTopics, useRealtimeRefresh } from '@divoc/realtime-client'
import { useDriverConnectionState } from '@/hooks/useDriverConnectionState'
import { useAuth } from '@/contexts/AuthContext'
import { api } from '@/lib/api'

export default function AppLayout() {
  // Keep the session socket alive while onboarding so completion updates arrive.
  return <><TripAssignedBanner /><DriverGate /></>
}

function DriverGate() {
  const { user, logout } = useAuth()
  const connectionState = useDriverConnectionState()
  const [status, setStatus] = useState<'loading' | 'pending' | 'complete' | 'error'>('loading')
  const load = useCallback(async () => {
    try {
      await invalidateServerTopics(['drivers'])
      const { profile } = await api.getMyProfile()
      setStatus(profile ? 'complete' : 'pending')
    } catch { setStatus('error') }
  }, [])
  useEffect(() => { void load() }, [load])
  useEffect(() => {
    if (connectionState === 'connected') void load()
  }, [connectionState, load])
  useRealtimeRefresh(['drivers'], load, { connectionState, fallbackPollMs: 30_000 })

  if (status === 'complete') return <OperationalLayout />
  return <div className="driver-shell min-h-dvh px-4 py-8">
    <div className="mx-auto max-w-md space-y-5">
      <img src="/divoc-wordmark.svg" alt="DIVOC" width={180} />
      <section className="rounded-2xl border border-dark-driver-line bg-divoc-surface p-6" aria-live="polite">
        <p className="text-lg font-semibold text-white">{user?.name}</p>
        <p className="mt-1 break-all text-dark-driver-content-secondary">{user?.email}</p>
        <h1 className="mt-6 text-xl font-bold text-divoc-gold">{status === 'pending' ? 'Expediente pendiente de completar' : status === 'error' ? 'No pudimos cargar tu expediente' : 'Cargando expediente…'}</h1>
        <p className="mt-3 text-dark-driver-content-secondary">{status === 'pending' ? 'Tu cuenta está activa. El equipo de DIVOC debe completar tu expediente en Choferes antes de que puedas recibir y realizar servicios.' : status === 'error' ? 'Revisa tu conexión e inténtalo otra vez.' : 'Estamos consultando tu información.'}</p>
        {status !== 'loading' && <button onClick={() => { setStatus('loading'); void load() }} className="mt-5 min-h-14 w-full rounded-xl bg-divoc-gold px-4 font-semibold text-divoc-navy">{status === 'pending' ? 'Consultar estado' : 'Reintentar'}</button>}
      </section>
      <button onClick={() => void logout()} className="min-h-14 w-full rounded-xl border border-dark-driver-line-control text-white">Cerrar sesión</button>
    </div>
  </div>
}

function OperationalLayout() {
  const { pathname } = useLocation()
  const wide = pathname === '/' || /^\/viaje\/[^/]+$/.test(pathname)
  const pendingCount = useUnconfirmedTripsCount()

  return (
    <div className="driver-shell min-h-dvh">
      {!wide && <header className="driver-topbar"><img src="/divoc-wordmark.svg" alt="DIVOC" width={347} height={88} /><ConnectionBadge /></header>}
      {/* The main content clears the tab bar and the device safe area. */}
      <main className={`driver-main mx-auto ${wide ? 'driver-main-wide' : 'max-w-md'}`}>
        <Outlet />
      </main>
      <BottomNav pendingCount={pendingCount} />
    </div>
  )
}
