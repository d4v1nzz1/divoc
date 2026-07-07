import { Fragment, useMemo, useEffect, useState } from 'react'
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet'
import L from 'leaflet'
import type { ReservationSummary } from '@/types'

// Leaflet's default icon resolution breaks in Vite — override with inline SVG divIcons
const makeCircleIcon = (color: string, size = 14, border = '#fff') =>
  L.divIcon({
    className: '',
    html: `<div style="width:${size}px;height:${size}px;border-radius:50%;background:${color};border:2.5px solid ${border};box-shadow:0 1px 6px rgba(0,0,0,.5);transition:transform .15s"></div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -(size / 2 + 4)],
  })

const ICON_PICKUP    = makeCircleIcon('#10b981', 14)
const ICON_DROPOFF   = makeCircleIcon('#ef4444', 14)
const ICON_SELECTED  = makeCircleIcon('#C9A961', 22, '#0B1B2B')
const ICON_INACTIVE  = makeCircleIcon('#94a3b8', 14)

const MTY: [number, number] = [25.6866, -100.3161]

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

const LOCATIONS: Array<{ keys: string[]; coords: [number, number] }> = [
  { keys: ['aeropuerto', 'airport', 'terminal a', 'terminal b'], coords: [25.7785, -100.1068] },
  { keys: ['torre koi'],                                          coords: [25.6570, -100.3786] },
  { keys: ['torre acero'],                                        coords: [25.6527, -100.3697] },
  { keys: ['cintermex'],                                          coords: [25.7190, -100.2987] },
  { keys: ['camino real'],                                        coords: [25.6752, -100.3189] },
  { keys: ['westin'],                                             coords: [25.6612, -100.3731] },
  { keys: ['safi royal', 'safi'],                                 coords: [25.6523, -100.4048] },
  { keys: ['stiva', 'apodaca'],                                   coords: [25.7853, -100.0432] },
  { keys: ['fiesta san agustín', 'san agustín'],                  coords: [25.6580, -100.3730] },
  { keys: ['constitución 1200'],                                  coords: [25.6699, -100.3133] },
  { keys: ['fiesta americana'],                                   coords: [25.6680, -100.3100] },
  { keys: ['fundidora'],                                          coords: [25.6785, -100.2785] },
  { keys: ['novotel'],                                            coords: [25.6675, -100.3090] },
  { keys: ['galerías'],                                           coords: [25.7204, -100.3119] },
  { keys: ['krystal'],                                            coords: [25.6765, -100.3127] },
  { keys: ['torre líderes', 'torre lideres'],                     coords: [25.7530, -100.3520] },
  { keys: ['parque industrial stiva'],                            coords: [25.7853, -100.0432] },
  { keys: ['hotel camino real'],                                  coords: [25.6752, -100.3189] },
]

// Fallback only for reservations created before geocoding was wired up (no
// pickupLat/Lng saved) — approximates from known landmarks or, failing that,
// a deterministic offset near Monterrey so the pin is at least stable.
function guessCoords(address: string): [number, number] {
  const lower = address.toLowerCase()
  for (const loc of LOCATIONS) {
    if (loc.keys.some(k => lower.includes(k))) return loc.coords
  }
  let h = 0
  for (let i = 0; i < address.length; i++) h = (h * 31 + address.charCodeAt(i)) & 0xfffffff
  return [MTY[0] + ((h % 100) - 50) * 0.001, MTY[1] + (((h >> 4) % 100) - 50) * 0.001]
}

function resolveCoords(address: string, lat: string | null, lng: string | null): [number, number] {
  if (lat && lng) {
    const parsedLat = parseFloat(lat)
    const parsedLng = parseFloat(lng)
    if (!Number.isNaN(parsedLat) && !Number.isNaN(parsedLng)) return [parsedLat, parsedLng]
  }
  return guessCoords(address)
}

function midpoint(a: [number, number], b: [number, number]): [number, number] {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
}

// Smooth pan to selected vehicle without re-mounting the whole map
function MapFlyTo({ position }: { position: [number, number] | null }) {
  const map = useMap()
  useEffect(() => {
    if (position) map.flyTo(position, 13, { duration: 0.7 })
  }, [position, map])
  return null
}

function MapResizeObserver() {
  const map = useMap()

  useEffect(() => {
    const container = map.getContainer()
    const invalidate = () => {
      window.requestAnimationFrame(() => map.invalidateSize())
    }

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

interface Props {
  reservations: ReservationSummary[]
  selectedId: string | null
  onSelect: (id: string) => void
  driverLocations: Record<string, [number, number]>
}

export default function OperationsMap({ reservations, selectedId, onSelect, driverLocations }: Props) {
  const [tileProviderIndex, setTileProviderIndex] = useState(0)
  const tileProvider = TILE_PROVIDERS[tileProviderIndex]

  const positions = useMemo(() => {
    return reservations.map(r => {
      const pickup  = resolveCoords(r.pickup, r.pickupLat, r.pickupLng)
      const dropoff = resolveCoords(r.dropoff, r.dropoffLat, r.dropoffLng)
      const live = r.driver?.id ? driverLocations[r.driver.id] : undefined
      return { r, pickup, dropoff, vehicle: live ?? midpoint(pickup, dropoff), isLive: !!live }
    })
  }, [reservations, driverLocations])

  const selected = positions.find(p => p.r.id === selectedId) ?? null

  return (
    <MapContainer
      center={MTY}
      zoom={12}
      style={{ height: '100%', width: '100%' }}
    >
      <TileLayer
        key={tileProvider.id}
        attribution={tileProvider.attribution}
        url={tileProvider.url}
        subdomains={tileProvider.subdomains ?? 'abc'}
        eventHandlers={{
          tileerror: () => {
            setTileProviderIndex(current =>
              Math.min(current + 1, TILE_PROVIDERS.length - 1),
            )
          },
        }}
      />

      <MapResizeObserver />
      <MapFlyTo position={selected?.vehicle ?? null} />

      {positions.map(({ r, pickup, dropoff, vehicle, isLive }) => {
        const isSelected = r.id === selectedId
        return (
          <Fragment key={r.id}>
            {/* Route line — only for selected trip */}
            {isSelected && (
              <Polyline
                positions={[pickup, dropoff]}
                pathOptions={{ color: '#C9A961', weight: 2.5, dashArray: '6 4', opacity: 0.8 }}
              />
            )}

            {/* Pickup + Dropoff markers — only for selected trip */}
            {isSelected && (
              <>
                <Marker position={pickup} icon={ICON_PICKUP}>
                  <Popup>
                    <span className="font-semibold text-emerald-700">Origen</span>
                    <br />{r.pickup}
                  </Popup>
                </Marker>
                <Marker position={dropoff} icon={ICON_DROPOFF}>
                  <Popup>
                    <span className="font-semibold text-red-600">Destino</span>
                    <br />{r.dropoff}
                  </Popup>
                </Marker>
              </>
            )}

            {/* Vehicle marker — all trips, gold if selected, grey otherwise */}
            <Marker
              position={vehicle}
              icon={isSelected ? ICON_SELECTED : ICON_INACTIVE}
              eventHandlers={{ click: () => onSelect(r.id) }}
            >
              <Popup>
                <p className="font-semibold" style={{ color: '#C9A961' }}>{r.folio}</p>
                <p className="text-xs text-slate-600">{r.driver?.name ?? 'Sin chofer asignado'}</p>
                {r.vehicle && (
                  <p className="text-xs text-slate-500">{r.vehicle.brand} {r.vehicle.model} · {r.vehicle.plate}</p>
                )}
                <p className="text-xs text-slate-400 mt-1 truncate max-w-[180px]">{r.pickup} → {r.dropoff}</p>
                <p className={`text-[10px] mt-1 font-medium ${isLive ? 'text-emerald-600' : 'text-slate-400'}`}>
                  {isLive ? '● GPS en vivo' : '○ Posición aproximada'}
                </p>
              </Popup>
            </Marker>
          </Fragment>
        )
      })}

      {reservations.length === 0 && (
        <Marker position={MTY} icon={makeCircleIcon('#cbd5e1', 10)}>
          <Popup>Sin servicios activos</Popup>
        </Marker>
      )}
    </MapContainer>
  )
}
