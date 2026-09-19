import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import TripCard from '@/components/TripCard'
import ConnectionBadge from '@/components/ConnectionBadge'
import type { Trip } from '@/types'
import { CalendarDays, CarFront, ChevronRight, RefreshCw, WifiOff } from 'lucide-react'
import { useRealtimeRefresh } from '@divoc/realtime-client'
import { useDriverConnectionState } from '@/hooks/useDriverConnectionState'
import { businessDateKey, formatBusinessDate } from '@divoc/shared-types'

const TERMINAL = ['completed', 'cancelled', 'no_show', 'merged']

export default function Hoy() {
  const connectionState = useDriverConnectionState()
  const { user } = useAuth()
  const [trips, setTrips] = useState<Trip[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [failed, setFailed] = useState(false)

  async function load(silent = false) {
    if (!silent) setLoading(true)
    else setRefreshing(true)
    try {
      const { trips: all } = await api.getMyTrips()
      setTrips(all)
      setFailed(false)
    } catch { setFailed(true) }
    finally { setLoading(false); setRefreshing(false) }
  }
  useEffect(() => {
    void load()
    const refresh = () => { void load(true) }
    window.addEventListener('divoc:trips-changed', refresh)
    return () => window.removeEventListener('divoc:trips-changed', refresh)
  }, [])
  useRealtimeRefresh(['reservations'], () => load(true), { connectionState })

  const todayKey = businessDateKey()
  const todayTrips = trips.filter(trip => businessDateKey(trip.scheduledAt) === todayKey).sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt))
  const open = todayTrips.filter(trip => !TERMINAL.includes(trip.status) && !['completed', 'cancelled'].includes(trip.operationalStatus ?? ''))
  const featured = open.find(trip => trip.operationalStatus && trip.operationalStatus !== 'assigned') ?? open[0]
  const remaining = open.filter(trip => trip.id !== featured?.id)
  const done = todayTrips.filter(trip => !open.includes(trip))
  const upcoming = trips.filter(trip => businessDateKey(trip.scheduledAt) > todayKey && !TERMINAL.includes(trip.status))
  const today = formatBusinessDate(new Date(), 'es-MX', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

  return (
    <>
      <header className="driver-topbar">
        <img src="/divoc-wordmark.svg" alt="DIVOC" width={347} height={88} />
        <div className="flex items-center gap-3"><ConnectionBadge /><button type="button" onClick={() => void load(true)} disabled={refreshing || loading} aria-label="Actualizar viajes" className="driver-icon-button"><RefreshCw className={`h-6 w-6 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" /></button></div>
      </header>
      <div className="driver-page today-page">
        <section className="driver-greeting">
          <p className="capitalize">{today}</p>
          <h1>Hola, {user?.name.trim().split(/\s+/)[0]}</h1>
          {!loading && !(failed && !trips.length) && <p>{todayTrips.length} servicio{todayTrips.length !== 1 ? 's' : ''} programado{todayTrips.length !== 1 ? 's' : ''}</p>}
        </section>
        {failed && trips.length > 0 && <div className="driver-error" role="alert"><p className="flex gap-3"><WifiOff className="h-5 w-5 shrink-0" />No pudimos actualizar la lista. Puede estar desactualizada.</p><button type="button" onClick={() => void load(true)} className="driver-button driver-button-outline mt-3">Reintentar</button></div>}
        {loading ? <div className="driver-panel h-72 animate-pulse" role="status" aria-label="Cargando viajes" /> : failed && trips.length === 0 ? (
          <div className="driver-panel driver-empty" role="alert"><WifiOff className="h-9 w-9 text-blue-300" /><h2>No pudimos cargar tus viajes</h2><p>Esto no quiere decir que no tengas trabajo hoy. Revisa tu conexión e inténtalo otra vez.</p><button type="button" onClick={() => void load()} className="driver-button driver-button-gold">Reintentar</button></div>
        ) : (
          <div className="today-workspace">
            <div className="space-y-5">
              {featured ? <TripCard trip={featured} highlight /> : <div className="driver-panel driver-empty"><CarFront className="h-9 w-9 text-blue-300" /><h2>{todayTrips.length ? 'Tus servicios de hoy están cerrados' : 'Sin viajes por hoy'}</h2><p>{todayTrips.length ? 'Puedes consultar el detalle de cada servicio.' : 'Aquí aparecerán los servicios que te asignen.'}</p></div>}
            </div>
            <div className="space-y-5">
              {remaining.length > 0 && <section className="space-y-3"><h2 className="driver-section-title">Más servicios de hoy · {remaining.length}</h2>{remaining.map(trip => <TripCard key={trip.id} trip={trip} />)}</section>}
              <Link to="/proximos" className="driver-panel upcoming-summary">
                <span className="driver-icon"><CalendarDays aria-hidden="true" /></span>
                <div className="min-w-0 flex-1"><h2>Próximos servicios</h2><p>{upcoming.length ? 'Consulta tu agenda de los próximos días.' : 'No tienes más servicios programados.'}</p></div>
                <span className="upcoming-count">{upcoming.length}</span><ChevronRight className="h-4 w-4 shrink-0 text-blue-300" aria-hidden="true" />
              </Link>
              {done.length > 0 && <section className="space-y-3"><h2 className="driver-section-title">Servicios cerrados hoy · {done.length}</h2>{done.map(trip => <TripCard key={trip.id} trip={trip} />)}</section>}
            </div>
          </div>
        )}
      </div>
    </>
  )
}
