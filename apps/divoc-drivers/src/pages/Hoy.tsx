import { useEffect, useState } from 'react'
import { api } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import TripCard from '@/components/TripCard'
import type { Trip } from '@/types'
import { RefreshCw, WifiOff } from 'lucide-react'

function isToday(iso: string) {
  const d = new Date(iso)
  const now = new Date()
  return d.getFullYear() === now.getFullYear()
    && d.getMonth() === now.getMonth()
    && d.getDate() === now.getDate()
}

export default function Hoy() {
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
        <div>
          <p className="text-white/60 text-xs capitalize">{today}</p>
          <h1 className="text-white font-bold text-xl">Hola, {user?.name.split(' ')[0]}</h1>
        </div>
        <button
          type="button"
          onClick={() => load(true)}
          disabled={refreshing}
          aria-label="Actualizar viajes"
          className="h-11 w-11 flex items-center justify-center rounded-xl bg-divoc-surface border border-white/10 text-white/60 hover:text-white transition"
        >
          <RefreshCw className={`w-5 h-5 ${refreshing ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {failed && trips.length > 0 && (
        <div className="flex items-center gap-3 rounded-2xl border border-amber-400/30 bg-amber-400/10 px-4 py-3">
          <WifiOff className="w-5 h-5 shrink-0 text-amber-300" />
          <p className="text-amber-200 text-sm flex-1">No pudimos actualizar la lista. Puede estar desactualizada.</p>
          <button
            type="button"
            onClick={() => load(true)}
            className="min-h-11 rounded-lg border border-amber-400/40 px-4 text-base font-semibold text-amber-200"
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
          <p className="text-white font-medium">No pudimos cargar tus viajes</p>
          <p className="text-white/60 text-sm mt-1 max-w-xs">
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
          <p className="text-white font-medium">Sin viajes por hoy</p>
          <p className="text-white/60 text-sm mt-1">Disfruta tu día libre</p>
        </div>
      ) : (
        <>
          {active && (
            <section>
              <p className="text-xs font-semibold uppercase tracking-widest text-green-400 mb-3">
                Viaje en curso
              </p>
              <TripCard trip={active} highlight />
            </section>
          )}

          {pending.length > 0 && (
            <section>
              <p className="text-xs font-semibold uppercase tracking-widest text-white/60 mb-3">
                Pendientes · {pending.length}
              </p>
              <div className="space-y-3">
                {pending.map(t => <TripCard key={t.id} trip={t} />)}
              </div>
            </section>
          )}

          {done.length > 0 && (
            <section>
              <p className="text-xs font-semibold uppercase tracking-widest text-white/60 mb-3">
                Completados hoy · {done.length}
              </p>
              <div className="space-y-3 opacity-50">
                {done.map(t => <TripCard key={t.id} trip={t} />)}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  )
}
