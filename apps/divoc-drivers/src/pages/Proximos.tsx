import { useCallback, useEffect, useState } from 'react'
import { WifiOff } from 'lucide-react'
import { api } from '@/lib/api'
import TripCard from '@/components/TripCard'
import type { Trip } from '@/types'
import { useRealtimeRefresh } from '@divoc/realtime-client'
import { useDriverConnectionState } from '@/hooks/useDriverConnectionState'

function formatDay(iso: string) {
  const d = new Date(iso)
  const now = new Date()
  const tomorrow = new Date(now)
  tomorrow.setDate(tomorrow.getDate() + 1)

  if (d.toDateString() === now.toDateString()) return 'Hoy'
  if (d.toDateString() === tomorrow.toDateString()) return 'Mañana'
  return d.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'short' })
}

function isToday(iso: string) {
  const d = new Date(iso)
  const now = new Date()
  return d.toDateString() === now.toDateString()
}

export default function Proximos() {
  const connectionState = useDriverConnectionState()
  const [trips, setTrips] = useState<Trip[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const { trips: all } = await api.getMyTrips()
      setTrips(all.filter(t => !isToday(t.scheduledAt) && t.status !== 'cancelled'))
      setFailed(false)
    } catch {
      // A failed fetch must never render as "no upcoming trips".
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])
  useRealtimeRefresh(['reservations'], load, { connectionState })

  function handleConfirmed(id: string) {
    setTrips(current => current.map(t => t.id === id ? { ...t, driverConfirmedAt: new Date().toISOString() } : t))
  }

  // Group by day
  const grouped = trips.reduce<Record<string, Trip[]>>((acc, t) => {
    const day = formatDay(t.scheduledAt)
    if (!acc[day]) acc[day] = []
    acc[day].push(t)
    return acc
  }, {})

  return (
    <div className="px-4 py-6 space-y-6">
      <h1 className="text-white font-bold text-2xl">Próximos viajes</h1>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map(i => <div key={i} className="h-36 rounded-2xl bg-divoc-surface animate-pulse" />)}
        </div>
      ) : failed ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="w-16 h-16 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center justify-center mb-4">
            <WifiOff className="w-7 h-7 text-red-400" />
          </div>
          <p className="text-white font-medium text-lg">No pudimos cargar tus próximos viajes</p>
          <p className="text-dark-driver-content-secondary text-base mt-1 max-w-xs">
            Tu agenda puede no estar vacía. Revisa tu conexión e inténtalo otra vez.
          </p>
          <button
            type="button"
            onClick={() => void load()}
            className="mt-5 min-h-14 w-full max-w-xs rounded-xl bg-divoc-gold text-base font-semibold text-divoc-navy"
          >
            Reintentar
          </button>
        </div>
      ) : Object.keys(grouped).length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="w-16 h-16 rounded-2xl bg-divoc-surface flex items-center justify-center mb-4">
            <span className="text-3xl">📅</span>
          </div>
          <p className="text-white font-medium text-lg">Sin viajes próximos</p>
          <p className="text-dark-driver-content-secondary text-base mt-1">Los próximos 7 días están libres</p>
        </div>
      ) : (
        Object.entries(grouped).map(([day, dayTrips]) => (
          <section key={day}>
            <p className="text-base font-semibold uppercase tracking-widest text-dark-driver-content-secondary mb-3 capitalize">{day}</p>
            <div className="space-y-3">
              {dayTrips.map(t => <TripCard key={t.id} trip={t} onConfirmed={handleConfirmed} />)}
            </div>
          </section>
        ))
      )}
    </div>
  )
}
