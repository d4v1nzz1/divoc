import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, Car, ChevronLeft, ChevronRight, Clock3, RefreshCw, Search, X } from 'lucide-react'
import { addBusinessDateDays, businessDateKey, BUSINESS_TIME_ZONE, ganttAvailability, ganttConflicts, ganttOverlap, type GanttTrip, type GanttVehicle } from '@divoc/shared-types'
import { invalidateServerTopics } from '@divoc/realtime-client'
import { api } from '@/lib/api'
import { OPERATIONAL_STATUS_CLASSES, OPERATIONAL_STATUS_LABELS } from '@/lib/operational'
import type { OperationalStatus } from '@/types'
import TripDetailPanel from '@/components/map/TripDetailPanel'
import { useOpsConnectionState } from '@/contexts/RealtimeContext'

const hour = (value: number | string) => new Intl.DateTimeFormat('es-MX', { timeZone: BUSINESS_TIME_ZONE, hour: '2-digit', minute: '2-digit', hour12: true }).format(new Date(value))
const statuses: Record<string, string> = { pending: 'Pendiente', confirmed: 'Confirmado', assigned: 'Asignado', in_progress: 'En curso', completed: 'Completado', no_show: 'No se presentó' }
const control = 'min-h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-divoc-navy'

function VehiclePhoto({ vehicle }: { vehicle?: GanttVehicle }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    let active = true, objectUrl = ''
    setUrl('')
    if (vehicle?.photoId) void api.vehiclePhotos.content(vehicle.photoId).then(blob => {
      if (!active) return
      objectUrl = URL.createObjectURL(blob); setUrl(objectUrl)
    }).catch(() => {})
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [vehicle?.photoId])
  return url ? <img src={url} alt="" className="h-10 w-16 shrink-0 rounded-md object-contain" /> : <Car className="h-8 w-10 shrink-0 text-slate-600" aria-hidden="true" />
}

function tripColor(trip: GanttTrip): string {
  return OPERATIONAL_STATUS_CLASSES[trip.operationalStatus as OperationalStatus]
    ?? (trip.status === 'completed' ? 'bg-slate-100 text-slate-600' : trip.status === 'pending' ? 'bg-amber-100 text-amber-900' : 'bg-sky-100 text-sky-900')
}

function TripInspector({ id, refreshToken, onClose, onUpdated }: { id: string; refreshToken?: string; onClose: () => void; onUpdated: () => void }) {
  const detail = useQuery({ queryKey: ['reservations', 'gantt-detail', id], queryFn: () => api.reservations.get(id) })
  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [onClose])
  return <aside aria-label="Detalle del servicio" className="absolute inset-y-0 right-0 z-50 flex w-full flex-col border-l border-slate-200 bg-white shadow-2xl sm:w-[27.5rem]">
    {detail.data ? <TripDetailPanel key={id} reservation={detail.data.reservation} refreshToken={refreshToken ?? null} onClose={onClose} onUpdated={onUpdated} />
      : <div className="p-5"><button className={`${control} float-right`} aria-label="Cerrar detalle" onClick={onClose}><X className="h-4 w-4" /></button>
        <p role={detail.error ? 'alert' : 'status'}>{detail.error ? 'No se pudo cargar el servicio.' : 'Cargando servicio…'}</p>
        {detail.error && <button className={`${control} mt-4`} onClick={() => void detail.refetch()}>Reintentar</button>}</div>}
  </aside>
}

export default function OperationsGantt() {
  const connection = useOpsConnectionState()
  const [date, setDate] = useState(() => businessDateKey())
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const [scale, setScale] = useState(30)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [now, setNow] = useState(Date.now())
  const scrollRef = useRef<HTMLDivElement>(null)
  const board = useQuery({ queryKey: ['dashboard', 'gantt', date], queryFn: () => api.dashboard.operationsGantt(date), refetchInterval: 60_000 })
  const data = board.data
  const refresh = () => { void invalidateServerTopics(['dashboard', 'reservations']).then(() => board.refetch()) }
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 15_000); return () => clearInterval(timer) }, [])
  const start = data ? Date.parse(data.from) : 0
  const end = data ? Date.parse(data.toExclusive) : 0
  const pixelsPerHour = scale === 15 ? 280 : scale === 30 ? 180 : 110
  const width = (end - start) / 3600_000 * pixelsPerHour
  const position = (value: number) => (value - start) / 3600_000 * pixelsPerHour
  const initialScroll = useRef('')
  useEffect(() => {
    if (!data || initialScroll.current === `${date}:${scale}`) return
    initialScroll.current = `${date}:${scale}`
    const initial = data.trips.filter(t => Date.parse(t.startAt) >= start).reduce((min, t) => Math.min(min, Date.parse(t.startAt)), start + 5 * 3600_000)
    const lookBehind = window.innerWidth < 640 ? 0 : 3600_000
    const target = date === businessDateKey(now) ? Math.max(start, now - lookBehind) : initial
    if (scrollRef.current) scrollRef.current.scrollLeft = Math.max(0, (target - start) / 3600_000 * pixelsPerHour)
  }, [data, date, scale, start, pixelsPerHour, now])
  const conflicts = useMemo(() => {
    if (!data) return new Set<string>()
    const result = ganttConflicts(data.trips)
    for (const t of data.trips) {
      if (['completed', 'no_show'].includes(t.status)) continue
      if (data.blocks.some(b => ((b.driverId && b.driverId === t.driverId) || (b.vehicleId && b.vehicleId === t.vehicleId))
        && ganttOverlap(Date.parse(t.startAt), Date.parse(t.endAt), Date.parse(b.startAt), b.endAt ? Date.parse(b.endAt) : Infinity))) result.add(t.id)
    }
    return result
  }, [data])
  const rows = useMemo(() => {
    if (!data) return []
    const search = query.trim().toLocaleLowerCase('es-MX')
    const result: Array<{ key: string; driverId: string | null; vehicleId: string | null; name: string; trips: GanttTrip[] }> = []
    const drivers = [...data.drivers.filter(d => d.status !== 'inactive' || data.trips.some(t => t.driverId === d.id)), { id: '', name: 'Sin asignar', status: 'available', licenseExpiry: null }]
    for (const driver of drivers) {
      const assigned = data.trips.filter(t => (t.driverId ?? '') === driver.id)
      const vehicleIds = [...new Set(assigned.map(t => t.vehicleId))]
      if (!vehicleIds.length && driver.id) vehicleIds.push(null)
      for (const vehicleId of vehicleIds) {
        const vehicle = data.vehicles.find(v => v.id === vehicleId)
        const group = assigned.filter(t => t.vehicleId === vehicleId)
        const matchesResource = [driver.name, vehicle?.plate, vehicle?.brand, vehicle?.model].some(v => v?.toLocaleLowerCase('es-MX').includes(search))
        const trips = group.filter(t => (status === 'all' || t.status === status || (status === 'conflict' && conflicts.has(t.id)))
          && (!search || matchesResource || [t.folio, t.passengerName, t.pickup, t.dropoff, t.clientName].some(v => v?.toLocaleLowerCase('es-MX').includes(search))))
        if (!trips.length && (status !== 'all' || (search && !matchesResource) || !driver.id || group.length)) continue
        result.push({ key: `${driver.id}:${vehicleId}`, driverId: driver.id || null, vehicleId, name: driver.name, trips })
      }
    }
    return result
  }, [data, query, status, conflicts])
  const visibleTrips = rows.reduce((sum, row) => sum + row.trips.length, 0)

  return <section aria-label="Gantt de operaciones" className="relative flex min-h-0 flex-1 flex-col bg-white [--identity:150px] sm:[--identity:340px]">
    <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-3">
      <div className="mr-2 w-full lg:w-auto"><h2 className="text-sm font-bold text-divoc-ink">Agenda de operaciones</h2><p className="text-xs text-slate-500">{visibleTrips} servicios · Hora de Ciudad Juárez</p></div>
      <div className="flex items-center gap-2">
      <button className={control} aria-label="Día anterior" onClick={() => { setSelectedId(null); setDate(addBusinessDateDays(date, -1)) }}><ChevronLeft className="h-4 w-4" /></button>
      <input aria-label="Fecha del Gantt" type="date" value={date} onChange={e => { if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) { setSelectedId(null); setDate(e.target.value) } }} className={`${control} w-32 sm:w-36`} />
      <button className={control} aria-label="Día siguiente" onClick={() => { setSelectedId(null); setDate(addBusinessDateDays(date, 1)) }}><ChevronRight className="h-4 w-4" /></button>
      <button className={control} onClick={() => { setSelectedId(null); setDate(businessDateKey()); if (scrollRef.current) scrollRef.current.scrollLeft = Math.max(0, position(now - 3600_000)) }}>Hoy</button>
      </div>
      <label className="relative min-w-44 flex-1 basis-full md:basis-auto"><Search className="absolute left-3 top-3 h-4 w-4 text-slate-600" /><input aria-label="Buscar en Gantt" type="search" placeholder="Chofer, unidad, folio o pasajero" value={query} onChange={e => setQuery(e.target.value)} className={`${control} w-full pl-9`} /></label>
      <select aria-label="Estado del servicio" value={status} onChange={e => setStatus(e.target.value)} className={`${control} min-w-0 w-[138px] sm:w-auto`}><option value="all">Todos los estados</option>{Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}<option value="conflict">Con empalmes</option></select>
      <select aria-label="Escala del Gantt" className={`${control} w-20 sm:w-auto`} value={scale} onChange={e => setScale(Number(e.target.value))}>{[15, 30, 60].map(n => <option value={n} key={n}>{n} min</option>)}</select>
      <button className={control} aria-label="Actualizar Gantt" disabled={board.isFetching} onClick={refresh}><RefreshCw className={`h-4 w-4 ${board.isFetching ? 'animate-spin' : ''}`} /></button>
    </div>
    <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-b border-slate-200 px-4 py-2 text-ops-caption text-slate-600">
      {[['bg-violet-100', 'Asignado'], ['bg-blue-100', 'En camino'], ['bg-emerald-100', 'En traslado'], ['bg-amber-100', 'Espera / pendiente'], ['bg-slate-200', 'Completado']].map(([color, label]) => <span key={label} className="flex items-center gap-1"><span className={`h-2.5 w-2.5 rounded-sm ${color}`} />{label}</span>)}
      <span className="flex items-center gap-1"><AlertTriangle className="h-3 w-3 text-rose-600" />Empalme</span><span>≈ Duración estimada</span>
      <span className="ml-auto" role="status">{connection === 'connected' ? 'En vivo' : 'Actualización periódica'} · {board.isFetching ? 'Actualizando…' : data ? `Actualizado ${hour(data.generatedAt)}` : 'Cargando…'}</span>
    </div>
    {board.isError && <div role="alert" className="flex items-center gap-3 bg-amber-50 px-4 py-3 text-sm text-amber-900">No se pudo actualizar la agenda. {data ? 'Se conserva la última información.' : ''}<button onClick={refresh} className="font-bold underline">Reintentar</button></div>}
    {board.isLoading ? <div role="status" className="p-8 text-sm text-slate-500">Cargando agenda…</div> : data && <div ref={scrollRef} className="min-h-0 flex-1 overflow-auto" tabIndex={0} aria-label="Cronograma desplazable">
      <div className="min-h-full" style={{ width: `calc(${width + 160}px + var(--identity))` }}>
        <div className="sticky top-0 z-30 flex h-12 bg-divoc-navy text-ops-caption font-bold uppercase text-white">
          <div className="sticky left-0 z-40 flex w-[var(--identity)] shrink-0 bg-divoc-navy"><div className="flex w-[80px] items-center border-r border-white/15 px-2 sm:w-[150px] sm:px-3">Chofer</div><div className="flex flex-1 items-center px-2 sm:px-3">Unidad</div></div>
          <div className="relative shrink-0" style={{ width }}>{Array.from({ length: Math.ceil((end - start) / 3600_000) }, (_, i) => <div key={i} className="absolute inset-y-0 flex items-center border-l border-white/20 px-2" style={{ left: i * pixelsPerHour, width: pixelsPerHour }}>{hour(start + i * 3600_000)}</div>)}</div>
          <div className="right-0 z-40 flex w-40 shrink-0 items-center justify-center border-l border-white/15 bg-divoc-navy text-center sm:sticky">Próximo disponible</div>
        </div>
        {rows.map(row => {
          const vehicle = data.vehicles.find(v => v.id === row.vehicleId)
          const availability = ganttAvailability(data, row.driverId, row.vehicleId, now)
          const laneEnds: number[] = []
          const placements = row.trips.map(trip => {
            const left = Math.max(start, Date.parse(trip.startAt)), right = Math.min(end, Date.parse(trip.endAt))
            let lane = laneEnds.findIndex(laneEnd => laneEnd <= left)
            if (lane < 0) lane = laneEnds.length
            laneEnds[lane] = right
            return { trip, left, right, lane }
          })
          const height = Math.max(92, laneEnds.length * 78 + 12)
          const blocks = data.blocks.filter(b => (b.driverId && b.driverId === row.driverId) || (b.vehicleId && b.vehicleId === row.vehicleId))
          return <div key={row.key} className="group flex border-b border-slate-200" style={{ height }}>
            <div className="sticky left-0 z-20 flex w-[var(--identity)] shrink-0 bg-white shadow-[2px_0_4px_#0f172a0a]">
              <div className="flex w-[80px] shrink-0 flex-col justify-center border-r border-slate-100 px-2 sm:w-[150px] sm:px-3"><span className="border-l-[3px] border-[#00849e] pl-2 text-ops-caption font-bold uppercase text-divoc-ink sm:text-xs">{row.name}</span><span className="mt-1 pl-3 text-ops-caption text-slate-600">{row.trips.length} servicios</span></div>
              <div className="flex min-w-0 flex-1 items-center gap-2 px-2"><span className="hidden sm:block"><VehiclePhoto vehicle={vehicle} /></span><div className="min-w-0"><p className="truncate text-ops-caption font-bold text-slate-700">{vehicle ? `${vehicle.brand} ${vehicle.model}` : 'Sin unidad'}</p><p className="text-ops-caption text-slate-500">{vehicle?.plate}</p></div></div>
            </div>
            <div className="relative shrink-0 bg-slate-50/70" style={{ width, backgroundImage: 'linear-gradient(to right, #dce5ed 1px, transparent 1px)', backgroundSize: `${pixelsPerHour * scale / 60}px 100%` }}>
              {blocks.map(block => <div key={block.id} title={block.label} className="absolute inset-y-0 border-x border-slate-400/40 bg-slate-300/40" style={{ left: position(Math.max(start, Date.parse(block.startAt))), width: Math.max(1, position(Math.min(end, block.endAt ? Date.parse(block.endAt) : end)) - position(Math.max(start, Date.parse(block.startAt)))), backgroundImage: 'repeating-linear-gradient(135deg,transparent,transparent 6px,#94a3b833 6px,#94a3b833 8px)' }}><span className="block truncate px-1 text-ops-caption text-slate-600">{block.label}</span></div>)}
              {placements.map(({ trip, left, right, lane }) => {
                const overdue = trip.status === 'in_progress' && Date.parse(trip.endAt) <= now && date === businessDateKey(now)
                const offscreen = right <= left
                const label = `${trip.folio} · ${hour(trip.startAt)} – ${hour(trip.endAt)} · ${trip.pickup} → ${trip.dropoff} · ${trip.passengerName} · ${trip.estimated ? 'Duración estimada' : 'Duración programada'}${conflicts.has(trip.id) ? ' · Empalme' : ''}`
                return <button key={trip.id} type="button" title={label} aria-label={label} onClick={() => setSelectedId(trip.id)} className={`absolute z-10 overflow-hidden rounded-md border-l-[3px] border-current px-2 py-1 text-left shadow-sm transition hover:brightness-95 focus-visible:z-20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-divoc-navy ${tripColor(trip)} ${conflicts.has(trip.id) ? 'ring-2 ring-inset ring-rose-500' : ''} ${selectedId === trip.id ? 'outline outline-2 outline-divoc-navy' : ''}`}
                  style={{ left: offscreen ? 4 : position(left), width: offscreen ? 165 : Math.max(2, position(right) - position(left) - 3), top: lane * 78 + 8, height: 66 }}>
                  <div className="flex items-center gap-1 text-ops-caption font-extrabold"><Clock3 className="h-3 w-3 shrink-0" /><span className="truncate">{hour(trip.startAt)} {trip.estimated ? '≈' : ''}</span>{conflicts.has(trip.id) && <AlertTriangle className="h-3 w-3 shrink-0 text-rose-700" />}</div>
                  <p className="truncate text-ops-caption font-semibold">{trip.pickup} → {trip.dropoff}</p>
                  <p className="truncate text-ops-caption">{trip.passengerName} · {Math.round((Date.parse(trip.endAt) - Date.parse(trip.startAt)) / 60_000)} min</p>
                  <p className="truncate text-ops-caption font-semibold">{trip.manuallyRegularizedAt ? 'Realizado – regularización manual' : overdue ? 'Pendiente de finalizar' : OPERATIONAL_STATUS_LABELS[trip.operationalStatus as OperationalStatus] ?? statuses[trip.status]}</p>
                </button>
              })}
              {now >= start && now < end && <div aria-label="Hora actual" className="pointer-events-none absolute inset-y-0 z-20 w-px bg-rose-500" style={{ left: position(now) }} />}
            </div>
            <div className="right-0 z-20 flex w-40 shrink-0 items-center justify-center border-l border-slate-200 bg-white px-2 sm:sticky">
              <div className={`w-full rounded-lg p-2 text-center ${availability.kind === 'available' ? 'bg-emerald-50 text-emerald-900' : 'bg-amber-50 text-amber-900'}`}>
                <p className="text-xs font-bold">{availability.kind === 'available' ? `${availability.estimated ? '≈ ' : ''}${hour(availability.from!)}` : availability.reason}</p>
                {availability.kind === 'available' && <p className="mt-1 text-ops-caption">{availability.until === end ? 'Hasta fin del día' : `Hasta ${hour(availability.until!)}`}</p>}
                <p className="mt-1 text-ops-caption">{date !== businessDateKey(now) ? 'Programada' : row.vehicleId ? 'Chofer + unidad' : 'Solo chofer'}</p>
              </div>
            </div>
          </div>
        })}
      </div>
      {!rows.length && <p className="sticky left-0 w-[min(100%,30rem)] p-8 text-center text-sm text-slate-500">No hay coincidencias. Ajusta la fecha o los filtros.</p>}
    </div>}
    {selectedId && <TripInspector id={selectedId} refreshToken={data?.generatedAt} onClose={() => setSelectedId(null)} onUpdated={refresh} />}
  </section>
}
