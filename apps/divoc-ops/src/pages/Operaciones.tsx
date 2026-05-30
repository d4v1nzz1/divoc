import { useEffect, useState, useCallback } from 'react'
import { Radio } from 'lucide-react'
import TopBar from '@/components/layout/TopBar'
import StatusBadge from '@/components/ui/StatusBadge'
import Spinner from '@/components/ui/Spinner'
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'
import type { ReservationSummary, Paginated } from '@/types'

export default function Operaciones() {
  const [result, setResult] = useState<Paginated<ReservationSummary> | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(() => {
    api.reservations.list({ status: 'in_progress', limit: 50 })
      .then(r => { setResult(r); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  useEffect(() => {
    load()
    const interval = setInterval(load, 15_000)
    return () => clearInterval(interval)
  }, [load])

  const active = result?.data ?? []

  return (
    <>
      <TopBar title="Operaciones" subtitle="Torre de control · Servicios en tiempo real" />
      <div className="p-8">

        {/* Live indicator */}
        <div className="flex items-center gap-2 mb-6">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-sm font-medium text-emerald-700">En vivo</span>
          <span className="text-xs text-slate-400 ml-1">· Actualización automática cada 15s</span>
        </div>

        {loading ? <Spinner className="mt-20" /> : (
          <>
            {active.length === 0 ? (
              <div className="flex flex-col items-center py-24 text-slate-300">
                <Radio className="w-14 h-14 mb-4" />
                <p className="font-display text-lg">Sin servicios en curso</p>
                <p className="text-sm mt-1">Los viajes activos aparecerán aquí en tiempo real</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {active.map(r => (
                  <div key={r.id} className="bg-white rounded-2xl shadow-lux p-5 border-l-4 border-emerald-400">
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <span className="font-mono text-xs text-slate-400">{r.folio}</span>
                      <StatusBadge status={r.status} />
                    </div>
                    <p className="font-semibold text-divoc-ink">{r.passengerName}</p>
                    <div className="mt-2 space-y-1 text-sm text-slate-500">
                      <p className="truncate">📍 {r.pickup}</p>
                      <p className="truncate">🏁 {r.dropoff}</p>
                    </div>
                    <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
                      <span>{r.driver?.name ?? 'Sin chofer'}</span>
                      <span>{r.vehicle?.plate ?? '—'}</span>
                      <span>{fmt.time(r.scheduledAt)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </>
  )
}
