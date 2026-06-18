import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet'
import L from 'leaflet'
import type { PassengerTrip } from '@divoc/shared-types'

const makeIcon = (color: string) =>
  L.divIcon({
    className: '',
    html: `<div style="width:14px;height:14px;border-radius:50%;background:${color};border:2.5px solid #fff;box-shadow:0 1px 6px rgba(0,0,0,.4)"></div>`,
    iconSize: [14, 14],
    iconAnchor: [7, 7],
    popupAnchor: [0, -10],
  })

const ICON_PICKUP  = makeIcon('#10b981')
const ICON_DROPOFF = makeIcon('#ef4444')

const MTY: [number, number] = [25.6866, -100.3161]

const LANDMARKS: Array<{ keys: string[]; coords: [number, number] }> = [
  { keys: ['aeropuerto', 'airport'], coords: [25.7785, -100.1068] },
  { keys: ['cintermex'],             coords: [25.7190, -100.2987] },
  { keys: ['camino real'],           coords: [25.6752, -100.3189] },
  { keys: ['westin'],                coords: [25.6612, -100.3731] },
  { keys: ['centro'],                coords: [25.6692, -100.3098] },
]

function resolveCoords(address: string, lat: number | null, lng: number | null): [number, number] | null {
  if (lat !== null && lng !== null) return [lat, lng]
  const lower = address.toLowerCase()
  for (const lm of LANDMARKS) {
    if (lm.keys.some(k => lower.includes(k))) return lm.coords
  }
  return null
}

interface Props {
  trip: PassengerTrip
}

export default function RouteMap({ trip }: Props) {
  const pickupCoords  = resolveCoords(trip.pickup,  trip.pickupLat,  trip.pickupLng)
  const dropoffCoords = resolveCoords(trip.dropoff, trip.dropoffLat, trip.dropoffLng)

  if (!pickupCoords && !dropoffCoords) {
    return (
      <div className="bg-white rounded-2xl shadow-lux p-5">
        <p className="text-sm text-slate-400 text-center">Mapa no disponible para estas direcciones</p>
      </div>
    )
  }

  const center = pickupCoords ?? dropoffCoords ?? MTY

  return (
    <div className="bg-white rounded-2xl shadow-lux overflow-hidden">
      <div className="px-5 pt-4 pb-3">
        <div className="flex items-start gap-3">
          <div className="flex flex-col items-center gap-1 pt-1">
            <div className="w-3 h-3 rounded-full border-2 border-emerald-500" />
            <div className="w-px h-6 bg-slate-200" />
            <div className="w-3 h-3 rounded-full bg-red-500" />
          </div>
          <div className="flex-1 min-w-0 space-y-2">
            <div>
              <p className="text-xs text-slate-400">Origen</p>
              <p className="text-sm font-medium text-divoc-navy truncate">{trip.pickup}</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Destino</p>
              <p className="text-sm font-medium text-divoc-navy truncate">{trip.dropoff}</p>
            </div>
          </div>
        </div>
      </div>
      <MapContainer
        center={center}
        zoom={12}
        style={{ height: 220, width: '100%' }}
        zoomControl={false}
        attributionControl={false}
      >
        <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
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
    </div>
  )
}
