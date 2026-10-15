import { useMemo, useState } from 'react'
import { AlertTriangle, Car, Check, Clock3, MapPin, RefreshCw, Search, UserRound } from 'lucide-react'
import { fmt } from '@/lib/format'
import { OPERATIONAL_STATUS_CLASSES, OPERATIONAL_STATUS_LABELS } from '@/lib/operational'
import { getLocationFreshness, parseCoordinates, type DriverLocation } from '@/lib/operations'
import type { ReservationSummary } from '@/types'

type QueueFilter = 'all' | 'assigned' | 'in_progress' | 'gps' | 'no_gps' | 'incomplete'

const FILTERS: Array<{ value: QueueFilter; label: string }> = [
  { value: 'all', label: 'Todos' },
  { value: 'assigned', label: 'Asignados' },
  { value: 'in_progress', label: 'En curso' },
  { value: 'gps', label: 'Con GPS' },
  { value: 'no_gps', label: 'Sin GPS' },
  { value: 'incomplete', label: 'Ubicación incompleta' },
]

interface Props {
  reservations: ReservationSummary[]
  selectedId: string | null
  onSelect: (id: string) => void
  driverLocations: Record<string, DriverLocation>
  now: number
  loading: boolean
  refreshing: boolean
  error: string
  onRetry: () => void
}

function locationFor(reservation: ReservationSummary, locations: Record<string, DriverLocation>) {
  return reservation.driver?.id ? locations[reservation.driver.id] : undefined
}

export default function OperationsQueue({
  reservations, selectedId, onSelect, driverLocations, now,
  loading, refreshing, error, onRetry,
}: Props) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<QueueFilter>('all')

  const filtered = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('es-MX')
    return reservations.filter(reservation => {
      const location = locationFor(reservation, driverLocations)
      const hasGps = !!location && getLocationFreshness(location, now) !== 'expired'
      const hasPickup = !!parseCoordinates(reservation.pickupLat, reservation.pickupLng)
      const hasDropoff = !!parseCoordinates(reservation.dropoffLat, reservation.dropoffLng)
      const matchesFilter = filter === 'all'
        || (filter === 'assigned' && reservation.status === 'assigned')
        || (filter === 'in_progress' && reservation.status === 'in_progress')
        || (filter === 'gps' && hasGps)
        || (filter === 'no_gps' && !hasGps)
        || (filter === 'incomplete' && (!hasPickup || !hasDropoff))

      if (!matchesFilter) return false
      if (!normalizedQuery) return true
      return [reservation.folio, reservation.passengerName, reservation.driver?.name, reservation.vehicle?.plate]
        .some(value => value?.toLocaleLowerCase('es-MX').includes(normalizedQuery))
    })
  }, [driverLocations, filter, now, query, reservations])

  return (
    <section aria-label="Cola operativa" className="flex h-full min-h-0 w-full flex-col bg-white">
      <div className="shrink-0 space-y-3 border-b border-slate-200 p-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 id="operations-queue-title" className="text-sm font-bold text-divoc-ink">Cola operativa</h2>
            <p className="text-xs text-slate-500">{filtered.length} de {reservations.length} servicios</p>
          </div>
          {refreshing && <span role="status" className="text-xs font-semibold text-slate-500">Actualizando…</span>}
        </div>

        <label className="relative block">
          <span className="sr-only">Buscar en operaciones</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-600" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="Folio, pasajero, chofer o placa"
            className="min-h-11 w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm outline-none transition placeholder:text-slate-600 focus:border-divoc-navy focus:ring-2 focus:ring-divoc-navy/20"
          />
        </label>

        <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Filtros de la cola">
          {FILTERS.map(item => (
            <button
              key={item.value}
              type="button"
              aria-pressed={filter === item.value}
              onClick={() => setFilter(item.value)}
              className={`min-h-11 shrink-0 rounded-lg border px-3 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-divoc-navy ${
                filter === item.value ? 'border-divoc-navy bg-divoc-navy text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div role="alert" className="m-3 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">No se pudo actualizar la cola.</p>
            <p className="mt-0.5 break-words">{error}</p>
          </div>
          <button type="button" onClick={onRetry} className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-lg border border-amber-400 px-2 font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-800">
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Reintentar
          </button>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {loading && reservations.length === 0 ? (
          <div role="status" className="space-y-2 p-1">
            <span className="sr-only">Cargando operaciones</span>
            {[0, 1, 2, 3].map(item => <div key={item} className="h-36 animate-pulse rounded-xl border border-slate-200 bg-slate-100" />)}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex h-full min-h-48 flex-col items-center justify-center px-6 text-center">
            <MapPin className="h-8 w-8 text-slate-600" aria-hidden="true" />
            <p className="mt-3 text-sm font-semibold text-divoc-ink">{reservations.length === 0 ? 'No hay operaciones asignadas o en curso' : 'No hay coincidencias'}</p>
            <p className="mt-1 text-xs text-slate-500">{reservations.length === 0 ? 'La cola se actualizará cuando cambie la operación.' : 'Ajuste la búsqueda o los filtros.'}</p>
          </div>
        ) : (
          <ol className="space-y-2">
            {filtered.map(reservation => {
              const location = locationFor(reservation, driverLocations)
              const freshness = location ? getLocationFreshness(location, now) : 'expired'
              const hasPickup = !!parseCoordinates(reservation.pickupLat, reservation.pickupLng)
              const hasDropoff = !!parseCoordinates(reservation.dropoffLat, reservation.dropoffLng)
              const isSelected = selectedId === reservation.id
              const gpsLabel = freshness === 'live' ? 'GPS en vivo' : freshness === 'stale' ? 'Última ubicación disponible' : 'Sin GPS reciente'

              return (
                <li key={reservation.id}>
                  <button
                    type="button"
                    aria-current={isSelected ? 'true' : undefined}
                    onClick={() => onSelect(reservation.id)}
                    className={`min-h-11 w-full rounded-xl border p-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-divoc-navy focus-visible:ring-offset-2 ${isSelected ? 'border-divoc-gold bg-amber-50/60 shadow-sm' : 'border-slate-200 bg-white hover:bg-slate-50'}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="font-mono text-xs font-bold text-divoc-ink">{reservation.folio}</span>
                        {reservation.operationalStatus && <span className={`truncate rounded-full px-2 py-0.5 text-ops-caption font-semibold ${OPERATIONAL_STATUS_CLASSES[reservation.operationalStatus]}`}>{OPERATIONAL_STATUS_LABELS[reservation.operationalStatus]}</span>}
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold tabular-nums text-slate-600"><Clock3 className="h-3.5 w-3.5" aria-hidden="true" />{fmt.time(reservation.scheduledAt)}</span>
                    </div>
                    <p className="mt-2 flex items-center gap-1.5 truncate text-sm font-semibold text-divoc-ink"><UserRound className="h-3.5 w-3.5 shrink-0 text-slate-600" aria-hidden="true" />{reservation.passengerName}</p>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600">{reservation.pickup} <span aria-hidden="true">→</span> {reservation.dropoff}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-ops-caption text-slate-500">
                      <span className="inline-flex items-center gap-1"><Car className="h-3.5 w-3.5" aria-hidden="true" />{reservation.driver?.name ?? 'Sin chofer'}{reservation.vehicle ? ` · ${reservation.vehicle.plate}` : ''}</span>
                      <span className={`font-semibold ${freshness === 'live' ? 'text-emerald-700' : freshness === 'stale' ? 'text-amber-700' : 'text-slate-500'}`}>{gpsLabel}</span>
                      {(!hasPickup || !hasDropoff) && <span className="font-semibold text-amber-700">Ubicación incompleta</span>}
                      {isSelected && (
                        <span className="inline-flex items-center gap-1 font-bold text-divoc-navy">
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />Seleccionado
                        </span>
                      )}
                    </div>
                  </button>
                </li>
              )
            })}
          </ol>
        )}
      </div>
    </section>
  )
}
