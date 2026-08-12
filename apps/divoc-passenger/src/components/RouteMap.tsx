import { useEffect } from 'react'
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet'
import L from 'leaflet'
import { LocateFixed, MapPin, Navigation } from 'lucide-react'
import type { PassengerTrip } from '@divoc/shared-types'

const makeIcon = (color: string) =>
  L.divIcon({
    className: '',
    html: `<div style="width:14px;height:14px;border-radius:50%;background:${color};border:2.5px solid #fff;box-shadow:0 1px 10px rgba(0,0,0,.65)"></div>`,
    iconSize: [14, 14],
    iconAnchor: [7, 7],
    popupAnchor: [0, -10],
  })

const ICON_PICKUP = makeIcon('#10b981')
const ICON_DROPOFF = makeIcon('#C9A961')
const MTY: [number, number] = [25.6866, -100.3161]

const LANDMARKS: Array<{ keys: string[]; coords: [number, number] }> = [
  { keys: ['aeropuerto', 'airport'], coords: [25.7785, -100.1068] },
  { keys: ['cintermex'], coords: [25.7190, -100.2987] },
  { keys: ['camino real'], coords: [25.6752, -100.3189] },
  { keys: ['westin'], coords: [25.6612, -100.3731] },
  { keys: ['centro'], coords: [25.6692, -100.3098] },
]

function resolveCoords(address: string, lat: number | null, lng: number | null): [number, number] | null {
  if (lat !== null && lng !== null) return [lat, lng]
  const lower = address.toLowerCase()
  for (const landmark of LANDMARKS) {
    if (landmark.keys.some(key => lower.includes(key))) return landmark.coords
  }
  return null
}

interface Props {
  trip: PassengerTrip
}

function MapViewport({ points }: { points: [number, number][] }) {
  const map = useMap()
  const coordinates = points.map(point => point.join(',')).join('|')

  useEffect(() => {
    if (points.length > 1) {
      map.fitBounds(L.latLngBounds(points), { padding: [48, 48], maxZoom: 14 })
    } else if (points.length === 1) {
      map.setView(points[0], 14)
    }
  }, [map, coordinates])

  return null
}

export default function RouteMap({ trip }: Props) {
  const pickupCoords = resolveCoords(trip.pickup, trip.pickupLat, trip.pickupLng)
  const dropoffCoords = resolveCoords(trip.dropoff, trip.dropoffLat, trip.dropoffLng)
  const points = [pickupCoords, dropoffCoords].filter((point): point is [number, number] => point !== null)

  if (!pickupCoords && !dropoffCoords) {
    return (
      <section className="glass-card overflow-hidden rounded-3xl">
        <RouteSummary trip={trip} />
        <div className="flex min-h-72 flex-col items-center justify-center gap-3 border-t border-white/10 px-6 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/5">
            <MapPin className="h-5 w-5 text-dark-passenger-content-secondary" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm font-semibold text-white">Mapa no disponible</p>
            <p className="mt-1 text-xs text-white/75">Las direcciones del servicio siguen disponibles arriba.</p>
          </div>
        </div>
      </section>
    )
  }

  const center = pickupCoords ?? dropoffCoords ?? MTY

  return (
    <section className="glass-card overflow-hidden rounded-3xl">
      <RouteSummary trip={trip} />
      <MapContainer
        center={center}
        zoom={12}
        className="h-[22rem] w-full border-t border-white/10 sm:h-[27rem] lg:h-[32rem]"
        zoomControl={false}
        attributionControl
      >
        <TileLayer
          attribution="&copy; OpenStreetMap contributors"
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapViewport points={points} />
        {pickupCoords && dropoffCoords && (
          <Polyline
            positions={[pickupCoords, dropoffCoords]}
            pathOptions={{ color: '#C9A961', weight: 2, opacity: 0.75, dashArray: '7 9' }}
          />
        )}
        {pickupCoords && (
          <Marker position={pickupCoords} icon={ICON_PICKUP}>
            <Popup>Origen: {trip.pickup}</Popup>
          </Marker>
        )}
        {dropoffCoords && (
          <Marker position={dropoffCoords} icon={ICON_DROPOFF}>
            <Popup>Destino: {trip.dropoff}</Popup>
          </Marker>
        )}
      </MapContainer>
      <p className="border-t border-white/10 px-5 py-3 text-xs leading-5 text-white/75 sm:px-6">
        El mapa muestra el trayecto programado entre su origen y su destino. No refleja la ubicación del vehículo en tiempo real.
      </p>
    </section>
  )
}

function RouteSummary({ trip }: Props) {
  return (
    <div className="p-5 sm:p-6">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-dark-passenger-content-secondary">Trayecto programado (referencia)</p>
          <h2 className="mt-1 text-lg font-semibold text-white">Origen y destino</h2>
        </div>
        <LocateFixed className="h-5 w-5 text-divoc-blue" aria-hidden="true" />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Address icon={Navigation} label="Origen" value={trip.pickup} color="text-emerald-300" />
        <Address icon={MapPin} label="Destino" value={trip.dropoff} color="text-divoc-gold" />
      </div>
    </div>
  )
}

function Address({
  icon: Icon,
  label,
  value,
  color,
}: {
  icon: typeof Navigation
  label: string
  value: string
  color: string
}) {
  return (
    <div className="soft-panel flex min-w-0 items-start gap-3 rounded-2xl p-4">
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${color}`} aria-hidden="true" />
      <div className="min-w-0">
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-dark-passenger-content-secondary">{label}</p>
        <p className="text-sm font-medium leading-5 text-white">{value}</p>
      </div>
    </div>
  )
}
