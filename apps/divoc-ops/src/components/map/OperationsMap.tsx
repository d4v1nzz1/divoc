import { useEffect, useMemo, useState } from 'react'
import { GoogleRouteMap, type GoogleRouteMarker } from '@divoc/ui'
import type { MapsRuntimeConfig, RouteCoordinate, RouteView } from '@divoc/shared-types'
import { AlertTriangle, Loader2, Route } from 'lucide-react'
import { api } from '@/lib/api'
import {
  getLocationFreshness,
  parseCoordinates,
  type DriverLocation,
} from '@/lib/operations'
import type { ReservationSummary } from '@/types'

interface Props {
  reservations: ReservationSummary[]
  selectedId: string | null
  onSelect: (id: string) => void
  driverLocations: Record<string, DriverLocation>
  now: number
}

function asPoint(value: [number, number] | null): RouteCoordinate | null {
  return value ? { lat: value[0], lng: value[1] } : null
}

function phaseLabel(phase: RouteView['phase']): string {
  if (phase === 'to_pickup') return 'Vehículo → origen'
  if (phase === 'to_dropoff') return 'Vehículo → destino'
  return 'Origen → destino'
}

function routeSummary(route: RouteView): string {
  const distance = route.distanceMeters >= 1_000
    ? `${(route.distanceMeters / 1_000).toFixed(1)} km`
    : `${route.distanceMeters} m`
  const minutes = Math.max(1, Math.round(route.durationSeconds / 60))
  return `${phaseLabel(route.phase)} · ${distance} · ${minutes} min aprox.`
}

export default function OperationsMap({
  reservations,
  selectedId,
  onSelect,
  driverLocations,
  now,
}: Props) {
  const [config, setConfig] = useState<MapsRuntimeConfig | null>(null)
  const [route, setRoute] = useState<RouteView | null>(null)
  const [routeLoading, setRouteLoading] = useState(false)
  const [mapError, setMapError] = useState('')
  const [routeError, setRouteError] = useState('')
  const selected = reservations.find(reservation => reservation.id === selectedId) ?? null
  const selectedDriverLocation = selected?.driver?.id
    ? driverLocations[selected.driver.id]
    : undefined
  const routeRefreshBucket = selectedDriverLocation
    ? Math.floor(Date.parse(selectedDriverLocation.reportedAt) / 60_000)
    : 0

  useEffect(() => {
    let active = true
    api.maps.config()
      .then(value => {
        if (!active) return
        setConfig(value)
        if (!value.available) setMapError('La llave web de Google Maps no está configurada.')
      })
      .catch(() => {
        if (active) setMapError('No se pudo cargar la configuración del mapa.')
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!selectedId) {
      setRoute(null)
      return
    }
    let active = true
    setRouteLoading(true)
    api.maps.reservationRoute(selectedId)
      .then(value => {
        if (!active) return
        setRoute(value)
        setRouteError('')
      })
      .catch((error: unknown) => {
        if (!active) return
        setRoute(null)
        setRouteError(error instanceof Error ? error.message : 'No se pudo calcular la ruta vial.')
      })
      .finally(() => {
        if (active) setRouteLoading(false)
      })
    return () => { active = false }
  }, [routeRefreshBucket, selectedId])

  const markers = useMemo<GoogleRouteMarker[]>(() => {
    const result: GoogleRouteMarker[] = []
    for (const reservation of reservations) {
      const driverId = reservation.driver?.id
      if (!driverId) continue
      const location = driverLocations[driverId]
      if (!location || getLocationFreshness(location, now) === 'expired') continue
      const position = asPoint(parseCoordinates(location.lat, location.lng))
      if (!position) continue
      result.push({
        id: `driver-${driverId}`,
        position,
        title: `${reservation.folio} · ${reservation.driver?.name ?? 'Chofer'}`,
        kind: 'driver',
        onClick: () => onSelect(reservation.id),
      })
    }

    if (selected) {
      const pickup = asPoint(parseCoordinates(selected.pickupLat, selected.pickupLng))
      const dropoff = asPoint(parseCoordinates(selected.dropoffLat, selected.dropoffLng))
      if (pickup) result.push({
        id: `pickup-${selected.id}`,
        position: pickup,
        title: `Origen · ${selected.pickup}`,
        kind: 'pickup',
      })
      if (dropoff) result.push({
        id: `dropoff-${selected.id}`,
        position: dropoff,
        title: `Destino · ${selected.dropoff}`,
        kind: 'dropoff',
      })
    }
    return result
  }, [driverLocations, now, onSelect, reservations, selected])

  const trail = useMemo(() => {
    if (!route) return []
    const points = [...route.trail]
    if (selectedDriverLocation && getLocationFreshness(selectedDriverLocation, now) !== 'expired') {
      const current = asPoint(parseCoordinates(selectedDriverLocation.lat, selectedDriverLocation.lng))
      if (current) points.push(current)
    }
    return points
  }, [now, route, selectedDriverLocation])

  return (
    <div
      className="relative h-full min-h-[22rem] w-full bg-slate-200"
      aria-describedby="operations-map-description"
    >
      <p id="operations-map-description" className="sr-only">
        Mapa de Google con la ruta vial planeada, la traza recorrida y ubicaciones GPS recientes.
      </p>

      {config?.available && (
        <GoogleRouteMap
          apiKey={config.browserKey}
          mapId={config.mapId}
          routePath={route?.path ?? []}
          trail={trail}
          markers={markers}
          viewportKey={selectedId ?? 'operations-overview'}
          className="h-full w-full"
          ariaLabel="Mapa operativo de servicios en Ciudad Juárez y El Paso"
          onError={() => setMapError('Google Maps no pudo inicializarse.')}
        />
      )}

      {!config && !mapError && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-100 text-sm text-slate-600">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
          Cargando Google Maps…
        </div>
      )}

      {(mapError || routeError) && (
        <div role="alert" className="absolute left-1/2 top-3 z-10 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900 shadow-md">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {mapError || routeError}
        </div>
      )}

      {selected && (
        <div className="pointer-events-none absolute bottom-7 left-3 z-10 max-w-[min(34rem,calc(100%-1.5rem))] rounded-xl border border-slate-200 bg-white/95 px-3 py-2 text-xs text-slate-700 shadow-md backdrop-blur-sm">
          <p className="flex items-center gap-1.5 font-semibold text-divoc-navy">
            {routeLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Route className="h-3.5 w-3.5" aria-hidden="true" />}
            {route ? routeSummary(route) : `Calculando ruta de ${selected.folio}…`}
          </p>
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
            <span>Ruta vial planeada</span>
            <span className="text-blue-700">Azul: recorrido registrado</span>
            <span>Marcador azul: vehículo</span>
          </div>
        </div>
      )}
    </div>
  )
}
