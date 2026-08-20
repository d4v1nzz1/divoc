import { useEffect, useState } from 'react'
import { api } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import TripCard from '@/components/TripCard'
import type { Trip } from '@/types'
import { RefreshCw, WifiOff } from 'lucide-react'
import { useRealtimeRefresh } from '@divoc/realtime-client'
import { useDriverConnectionState } from '@/hooks/useDriverConnectionState'

function isToday(iso: string) {
  const d = new Date(iso)
  const now = new Date()
  return d.getFullYear() === now.getFullYear()
    && d.getMonth() === now.getMonth()
    && d.getDate() === now.getDate()
}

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
      setTrips(all.filter(t => isToday(t.scheduledAt)))
      setFailed(false)
    } catch {
      // Never let a failed fetch fall through to the empty state: telling the
      // driver "sin viajes por hoy" when we simply could not ask is a lie.
      setFailed(true)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    void load()
    const refresh = () => { void load(true) }
    window.addEventListener('divoc:trips-changed', refresh)
    return () => window.removeEventListener('divoc:trips-changed', refresh)
  }, [])
  useRealtimeRefresh(['reservations'], () => load(true), { connectionState })

  const active = trips.find(t =>
    t.operationalStatus !== null
    && !['assigned', 'completed', 'cancelled'].includes(t.operationalStatus))
  const pending = trips.filter(t =>
    t.operationalStatus === 'assigned'
    || (!t.operationalStatus && t.status !== 'completed' && t.status !== 'cancelled'))
  const done = trips.filter(t => t.status === 'completed' || t.status === 'cancelled')

  const today = new Date().toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <div className="px-4 py-6 space-y-6">
      <div className="flex items-center justify-between">
        <div className="min-w-0">
          <p className="text-dark-driver-content-secondary text-base capitalize">{today}</p>
          <h1 className="text-white font-bold text-2xl">Hola, {user?.name.split(' ')[0]}</h1>
        </div>
        <button
          type="button"
          onClick={() => load(true)}
          disabled={refreshing}
          aria-label="Actualizar viajes"
          className="h-14 w-14 shrink-0 flex items-center justify-center rounded-xl bg-divoc-surface border border-dark-driver-line-control text-dark-driver-content hover:text-white transition"
        >
          <RefreshCw className={`w-6 h-6 ${refreshing ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {failed && trips.length > 0 && (
        // UX-207: icon, message and retry no longer share one line — at 56px and
        // text-base the button left the message about 90px of width. Stacked.
        <div className="space-y-3 rounded-2xl border border-amber-400/30 bg-amber-400/10 px-4 py-4">
          <div className="flex items-start gap-3">
            <WifiOff className="mt-0.5 w-6 h-6 shrink-0 text-amber-300" />
            <p className="text-amber-200 text-base flex-1">No pudimos actualizar la lista. Puede estar desactualizada.</p>
          </div>
          <button
            type="button"
            onClick={() => load(true)}
            className="min-h-14 w-full rounded-lg border border-amber-400/40 text-base font-semibold text-amber-200"
          >
            Reintentar
          </button>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2].map(i => (
            <div key={i} className="h-36 rounded-2xl bg-divoc-surface animate-pulse" />
          ))}
        </div>
      ) : failed && trips.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="w-16 h-16 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center justify-center mb-4">
            <WifiOff className="w-7 h-7 text-red-400" />
          </div>
          <p className="text-white font-medium text-lg">No pudimos cargar tus viajes</p>
          <p className="text-dark-driver-content-secondary text-base mt-1 max-w-xs">
            Esto no quiere decir que no tengas trabajo hoy. Revisa tu conexión e inténtalo otra vez.
          </p>
          <button
            type="button"
            onClick={() => load()}
            className="mt-5 min-h-14 w-full max-w-xs rounded-xl bg-divoc-gold text-base font-semibold text-divoc-navy"
          >
            Reintentar
          </button>
        </div>
      ) : trips.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="w-16 h-16 rounded-2xl bg-divoc-surface flex items-center justify-center mb-4">
            <span className="text-3xl">🚗</span>
          </div>
          <p className="text-white font-medium text-lg">Sin viajes por hoy</p>
          <p className="text-dark-driver-content-secondary text-base mt-1">Disfruta tu día libre</p>
        </div>
      ) : (
        <>
          {active && (
            <section>
              <p className="text-base font-semibold uppercase tracking-widest text-green-400 mb-3">
                Viaje en curso
              </p>
              <TripCard trip={active} highlight />
            </section>
          )}

          {pending.length > 0 && (
            <section>
              <p className="text-base font-semibold uppercase tracking-widest text-dark-driver-content-secondary mb-3">
                Pendientes · {pending.length}
              </p>
              <div className="space-y-3">
                {pending.map(t => <TripCard key={t.id} trip={t} />)}
              </div>
            </section>
          )}

          {done.length > 0 && (
            <section>
              <p className="text-base font-semibold uppercase tracking-widest text-dark-driver-content-secondary mb-3">
                Completados hoy · {done.length}
              </p>
              {/* The `opacity-50` wrapper that used to be here dropped the
                  secondary text of every completed card to 2.84:1 against the
                  page — a blanket AA failure, and unverifiable besides, since a
                  layer opacity re-composites whatever the token had already
                  settled. Recession now comes from the section heading and the
                  slate "Completado" badge, which cost no contrast. */}
              <div className="space-y-3">
                {done.map(t => <TripCard key={t.id} trip={t} />)}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  )
}
