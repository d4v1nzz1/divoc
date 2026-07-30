import { useEffect, useState, useCallback } from 'react'
import { ChevronDown } from 'lucide-react'
import StatusBadge from '@/components/ui/StatusBadge'
import Spinner from '@/components/ui/Spinner'
import OperationsMap from '@/components/map/OperationsMap'
import TripDetailPanel from '@/components/map/TripDetailPanel'
import { api } from '@/lib/api'
import { OPERATIONAL_STATUS_CLASSES, OPERATIONAL_STATUS_LABELS } from '@/lib/operational'
import type { ReservationSummary, Paginated } from '@/types'
import { useOpsSocket } from '@/contexts/RealtimeContext'

export default function Operaciones() {
  const socket = useOpsSocket()
  const [result, setResult]         = useState<Paginated<ReservationSummary> | null>(null)
  const [loading, setLoading]       = useState(true)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [live, setLive]             = useState(false)
  const [driverLocations, setDriverLocations] = useState<Record<string, [number, number]>>({})

  const load = useCallback(() => {
    api.reservations.list({ status: 'in_progress', limit: 50 })
      .then(r => {
        setResult(r)
        setLoading(false)
        setSelectedId(prev => {
          const ids = r.data.map(x => x.id)
          if (prev && ids.includes(prev)) return prev
          return r.data[0]?.id ?? null
        })
      })
      .catch(() => setLoading(false))
  }, [])

  useEffect(() => {
    load()
    const interval = setInterval(load, 15_000)
    return () => clearInterval(interval)
  }, [load])

  useEffect(() => {
    if (!socket) return
    setLive(socket.connected)
    socket.on('connect',    () => setLive(true))
    socket.on('disconnect', () => setLive(false))
    socket.on('reservation:status_changed', load)
    socket.on('reservation:operational_status_changed', load)
    socket.on('reservation:created',        load)
    socket.on('driver:location', (payload: { driverId: string; lat: number; lng: number }) => {
      setDriverLocations(prev => ({ ...prev, [payload.driverId]: [payload.lat, payload.lng] }))
    })
    return () => {
      socket.off('connect')
      socket.off('disconnect')
      socket.off('reservation:status_changed', load)
      socket.off('reservation:operational_status_changed', load)
      socket.off('reservation:created', load)
      socket.off('driver:location')
    }
  }, [load, socket])

  const active   = result?.data ?? []
  const selected = active.find(r => r.id === selectedId) ?? null

  return (
    <div className="flex flex-col flex-1 overflow-hidden">

      {/* ── Mapa — ocupa todo el ancho, crece con flex-1 ── */}
      <div className="flex-1 relative min-h-0">
        <OperationsMap
          reservations={active}
          selectedId={selectedId}
          onSelect={setSelectedId}
          driverLocations={driverLocations}
        />
        <div className="absolute bottom-4 right-4 z-[1000] bg-white/90 backdrop-blur-sm rounded-xl px-3 py-2 shadow-lux text-xs text-slate-500 flex items-center gap-2">
          <span className={`w-2 h-2 rounded-full ${Object.keys(driverLocations).length > 0 ? 'bg-emerald-400' : 'bg-slate-300'}`} />
          {Object.keys(driverLocations).length > 0
            ? 'Posición GPS en vivo del chofer'
            : 'Posición aproximada (origen/destino) · GPS en vivo cuando el chofer comparta ubicación'}
        </div>
      </div>

      {/* ── Barra de control horizontal (rosa → navy) ── */}
      <div className="bg-divoc-navy px-4 py-2.5 flex items-center gap-4 shrink-0 border-t border-divoc-navy-3">
        <p className="text-xs font-semibold uppercase tracking-widest text-divoc-gold shrink-0">
          Operaciones en curso
        </p>

        {loading ? (
          <Spinner className="!w-4 !h-4 border-divoc-gold" />
        ) : active.length === 0 ? (
          <p className="text-xs text-slate-400">Sin servicios activos</p>
        ) : (
          <div className="relative w-72">
            <select
              value={selectedId ?? ''}
              onChange={e => setSelectedId(e.target.value)}
              className="w-full appearance-none bg-white/10 text-white text-sm rounded-lg px-3 py-1.5 pr-8 border border-white/20 focus:outline-none focus:ring-2 focus:ring-divoc-gold cursor-pointer"
            >
              {active.map(r => (
                <option key={r.id} value={r.id} className="bg-divoc-navy text-white">
                  {r.folio} — {r.passengerName}
                </option>
              ))}
            </select>
            <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/60 pointer-events-none" />
          </div>
        )}

        {selected && (
          <>
            <span className="font-mono text-xs text-white/40 ml-1">{selected.folio}</span>
            <StatusBadge status={selected.status} />
            {selected.operationalStatus && (
              <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${OPERATIONAL_STATUS_CLASSES[selected.operationalStatus]}`}>
                {OPERATIONAL_STATUS_LABELS[selected.operationalStatus]}
              </span>
            )}
          </>
        )}

        <div className="ml-auto flex items-center gap-1.5">
          <span className={`w-2 h-2 rounded-full ${live ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'}`} />
          <span className={`text-xs font-medium ${live ? 'text-emerald-400' : 'text-slate-400'}`}>
            {live ? 'En vivo' : 'Polling'}
          </span>
          <span className="text-xs text-slate-500 ml-1">· cada 15s</span>
        </div>
      </div>

      {/* ── Panel de detalle con tabs — ancho completo ── */}
      {selected && <TripDetailPanel reservation={selected} />}

    </div>
  )
}
