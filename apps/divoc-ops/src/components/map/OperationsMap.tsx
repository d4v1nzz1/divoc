import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { LocateFixed } from 'lucide-react'
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from 'react-leaflet'
import L from 'leaflet'
import {
  getLocationFreshness,
  parseCoordinates,
  type DriverLocation,
  type LocationFreshness,
} from '@/lib/operations'
import type { ReservationSummary } from '@/types'

type Coordinates = [number, number]

const JUAREZ_EL_PASO: Coordinates = [31.755, -106.485]
const DEFAULT_MAP_ZOOM = 11

// The 44 px canvas is the interaction target; the smaller inner circle is the
// visual marker. This keeps Leaflet markers operable without making the map noisy.
const makeCircleIcon = (color: string, size = 14, border = '#fff', hollow = false) =>
  L.divIcon({
    className: '',
    html: `<div style="width:44px;height:44px;display:flex;align-items:center;justify-content:center"><div style="width:${size}px;height:${size}px;border-radius:50%;background:${hollow ? '#fff' : color};border:${hollow ? 3 : 2.5}px solid ${border};box-shadow:0 1px 6px rgba(15,23,42,.45)"></div></div>`,
    iconSize: [44, 44],
    iconAnchor: [22, 22],
    popupAnchor: [0, -18],
  })

const ICON_PICKUP = makeCircleIcon('#059669', 14)
const ICON_DROPOFF = makeCircleIcon('#dc2626', 14)
const ICON_REFERENCE = makeCircleIcon('#64748b', 13, '#64748b', true)
const ICON_GPS_LIVE = makeCircleIcon('#059669', 16, '#fff')
const ICON_GPS_LIVE_SELECTED = makeCircleIcon('#059669', 21, '#0B1B2B')
const ICON_GPS_STALE = makeCircleIcon('#d97706', 16, '#fff')
const ICON_GPS_STALE_SELECTED = makeCircleIcon('#d97706', 21, '#0B1B2B')

type TileProvider = {
  id: string
  url: string
  attribution: string
  subdomains?: string
}

const TILE_PROVIDERS: TileProvider[] = [
  {
    id: 'osm',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  },
  {
    id: 'carto-light',
    url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
    subdomains: 'abcd',
  },
]

function MapResizeObserver() {
  const map = useMap()

  useEffect(() => {
    const container = map.getContainer()
    const invalidate = () => window.requestAnimationFrame(() => map.invalidateSize())

    invalidate()
    const timeout = window.setTimeout(invalidate, 250)
    const observer = new ResizeObserver(invalidate)
    observer.observe(container)

    return () => {
      window.clearTimeout(timeout)
      observer.disconnect()
    }
  }, [map])

  return null
}

function FitSelectedOperation({
  selectionId,
  points,
}: {
  selectionId: string | null
  points: Coordinates[]
}) {
  const map = useMap()
  const lastSelectionId = useRef<string | null>(null)

  // Deliberately keyed only by the selected operation. GPS updates change
  // `points`, but must not take control away from an operator panning the map.
  useEffect(() => {
    if (!selectionId) {
      lastSelectionId.current = null
      return
    }
    if (lastSelectionId.current === selectionId) return
    lastSelectionId.current = selectionId

    if (points.length === 1) {
      map.flyTo(points[0], 14, { duration: 0.6 })
      return
    }
    if (points.length > 1) {
      map.fitBounds(L.latLngBounds(points), {
        animate: true,
        duration: 0.6,
        maxZoom: 14,
        paddingTopLeft: [56, 56],
        paddingBottomRight: [56, 56],
      })
    }
  }, [selectionId, map])

  return null
}

function ReturnToBorderControl() {
  const map = useMap()

  return (
    <button
      type="button"
      onClick={() => map.flyTo(JUAREZ_EL_PASO, DEFAULT_MAP_ZOOM, { duration: 0.6 })}
      className="absolute right-3 top-3 z-[1000] inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-divoc-navy shadow-md transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
      aria-label="Volver a la vista de la frontera entre Ciudad Juárez y El Paso"
    >
      <LocateFixed className="h-4 w-4" aria-hidden="true" />
      <span className="hidden sm:inline">Volver a la frontera</span>
    </button>
  )
}

interface Props {
  reservations: ReservationSummary[]
  selectedId: string | null
  onSelect: (id: string) => void
  driverLocations: Record<string, DriverLocation>
  now: number
}

export default function OperationsMap({
  reservations,
  selectedId,
  onSelect,
  driverLocations,
  now,
}: Props) {
  const [tileProviderIndex, setTileProviderIndex] = useState(0)
  const [tilesUnavailable, setTilesUnavailable] = useState(false)
  const tileProvider = TILE_PROVIDERS[tileProviderIndex]

  const operations = useMemo(() => reservations.map(reservation => {
    const pickup = parseCoordinates(reservation.pickupLat, reservation.pickupLng)
    const dropoff = parseCoordinates(reservation.dropoffLat, reservation.dropoffLng)
    const location = reservation.driver?.id ? driverLocations[reservation.driver.id] : undefined
    const freshness = location ? getLocationFreshness(location, now) : null
    const gps = location && freshness !== 'expired'
      ? parseCoordinates(location.lat, location.lng)
      : null

    return { reservation, pickup, dropoff, location, freshness, gps }
  }), [driverLocations, now, reservations])

  const selected = operations.find(operation => operation.reservation.id === selectedId) ?? null
  const selectedPoints = useMemo(() => {
    if (!selected) return []
    return [selected.pickup, selected.dropoff, selected.gps].filter(
      (point): point is Coordinates => point !== null,
    )
  }, [selected])

  const gpsLabel = (freshness: LocationFreshness | null, reportedAt?: string) => {
    if (freshness === 'live') return 'GPS en vivo'
    if (freshness === 'stale') {
      const minutes = reportedAt
        ? Math.max(1, Math.floor((now - new Date(reportedAt).getTime()) / 60_000))
        : null
      return minutes ? `Última ubicación GPS · hace ${minutes} min` : 'Última ubicación GPS'
    }
    return 'Sin ubicación GPS reciente'
  }

  return (
    <div
      className="relative h-full w-full"
      role="region"
      aria-label="Mapa operativo de servicios en Ciudad Juárez y El Paso"
      aria-describedby="operations-map-description"
    >
      <p id="operations-map-description" className="sr-only">
        El mapa distingue ubicaciones GPS reales de puntos de referencia. La cola operativa contiene la alternativa textual completa.
      </p>

      <MapContainer
        center={JUAREZ_EL_PASO}
        zoom={DEFAULT_MAP_ZOOM}
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer
          key={tileProvider.id}
          attribution={tileProvider.attribution}
          url={tileProvider.url}
          subdomains={tileProvider.subdomains ?? 'abc'}
          eventHandlers={{
            tileerror: () => {
              if (tileProviderIndex < TILE_PROVIDERS.length - 1) {
                setTileProviderIndex(current => Math.min(current + 1, TILE_PROVIDERS.length - 1))
                return
              }
              setTilesUnavailable(true)
            },
            tileload: () => setTilesUnavailable(false),
          }}
        />

        <MapResizeObserver />
        <FitSelectedOperation
          selectionId={selected?.reservation.id ?? null}
          points={selectedPoints}
        />
        <ReturnToBorderControl />

        {operations.map(({ reservation, pickup, dropoff, location, freshness, gps }) => {
          const isSelected = reservation.id === selectedId
          const markerLabel = gpsLabel(freshness, location?.reportedAt)

          return (
            <Fragment key={reservation.id}>
              {isSelected && pickup && dropoff && (
                <Polyline
                  positions={[pickup, dropoff]}
                  pathOptions={{ color: '#9a7b28', weight: 3, dashArray: '7 5', opacity: 0.9 }}
                />
              )}

              {isSelected && pickup && (
                <Marker
                  position={pickup}
                  icon={ICON_PICKUP}
                  alt={`Origen de ${reservation.folio}`}
                  title={`Origen de ${reservation.folio}`}
                >
                  <Popup>
                    <span className="font-semibold text-emerald-700">Origen</span>
                    <br />{reservation.pickup}
                  </Popup>
                </Marker>
              )}

              {isSelected && dropoff && (
                <Marker
                  position={dropoff}
                  icon={ICON_DROPOFF}
                  alt={`Destino de ${reservation.folio}`}
                  title={`Destino de ${reservation.folio}`}
                >
                  <Popup>
                    <span className="font-semibold text-red-700">Destino</span>
                    <br />{reservation.dropoff}
                  </Popup>
                </Marker>
              )}

              {gps && (freshness === 'live' || freshness === 'stale') && (
                <Marker
                  position={gps}
                  icon={freshness === 'live'
                    ? (isSelected ? ICON_GPS_LIVE_SELECTED : ICON_GPS_LIVE)
                    : (isSelected ? ICON_GPS_STALE_SELECTED : ICON_GPS_STALE)}
                  alt={`${markerLabel} de ${reservation.folio}`}
                  title={`${markerLabel} de ${reservation.folio}`}
                  eventHandlers={{ click: () => onSelect(reservation.id) }}
                >
                  <Popup>
                    <p className="font-semibold text-divoc-navy">{reservation.folio}</p>
                    <p className="text-xs text-slate-600">{reservation.driver?.name ?? 'Sin chofer asignado'}</p>
                    {reservation.vehicle && (
                      <p className="text-xs text-slate-600">
                        {reservation.vehicle.brand} {reservation.vehicle.model} · {reservation.vehicle.plate}
                      </p>
                    )}
                    <p className={`mt-1 text-xs font-semibold ${freshness === 'live' ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {markerLabel}
                    </p>
                  </Popup>
                </Marker>
              )}

              {!isSelected && !gps && pickup && (
                <Marker
                  position={pickup}
                  icon={ICON_REFERENCE}
                  alt={`Referencia de origen de ${reservation.folio}; no es la ubicación del vehículo`}
                  title={`Referencia de origen de ${reservation.folio}`}
                  eventHandlers={{ click: () => onSelect(reservation.id) }}
                >
                  <Popup>
                    <p className="font-semibold text-divoc-navy">{reservation.folio}</p>
                    <p className="text-xs text-slate-600">{reservation.pickup}</p>
                    <p className="mt-1 text-xs font-semibold text-slate-600">
                      Referencia de origen · no es la ubicación del vehículo
                    </p>
                  </Popup>
                </Marker>
              )}
            </Fragment>
          )
        })}
      </MapContainer>

      {tilesUnavailable && (
        <div
          role="alert"
          className="absolute left-1/2 top-3 z-[1100] max-w-[calc(100%-7rem)] -translate-x-1/2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900 shadow-md"
        >
          El mapa base no está disponible. Consulte la cola operativa para continuar.
        </div>
      )}

      <div className="pointer-events-none absolute bottom-7 left-3 z-[1000] max-w-[min(30rem,calc(100%-1.5rem))] rounded-xl border border-slate-200 bg-white/95 px-3 py-2 text-xs text-slate-700 shadow-md backdrop-blur-sm">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" aria-hidden="true" />GPS en vivo
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-600" aria-hidden="true" />Última ubicación
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border-2 border-slate-500 bg-white" aria-hidden="true" />Referencia de origen
          </span>
        </div>
        <p className="mt-1 font-medium">Referencia origen–destino · no representa la ruta vial</p>
      </div>
    </div>
  )
}
