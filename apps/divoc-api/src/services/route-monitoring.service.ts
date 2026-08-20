import { prisma } from '@divoc/db'
import type { OperationalStatus, RouteCoordinate, RoutePhase, RouteView } from '@divoc/shared-types'

const GOOGLE_ROUTES_URL = 'https://routes.googleapis.com/directions/v2:computeRoutes'
const DEFAULT_CACHE_TTL_MS = 60_000
const MAX_TRAIL_POINTS = 1_000
const LIVE_LOCATION_MAX_AGE_MS = 5 * 60_000

interface GoogleRoutesResponse {
  routes?: Array<{
    distanceMeters?: number
    duration?: string
    polyline?: { encodedPolyline?: string }
  }>
  error?: { message?: string; status?: string }
}

interface RouteReservation {
  id: string
  operationalStatus: OperationalStatus | null
  pickupLat: unknown
  pickupLng: unknown
  dropoffLat: unknown
  dropoffLng: unknown
  driver: {
    lastLat: unknown
    lastLng: unknown
    lastLocationAt: Date | null
  } | null
}

interface CachedRoute {
  expiresAt: number
  path: RouteCoordinate[]
  distanceMeters: number
  durationSeconds: number
  computedAt: string
}

const routeCache = new Map<string, CachedRoute>()

function envInt(name: string, fallback: number, min: number, max: number): number {
  const parsed = Number(process.env[name])
  return Number.isInteger(parsed) && parsed >= min && parsed <= max ? parsed : fallback
}

function coordinate(latValue: unknown, lngValue: unknown): RouteCoordinate | null {
  if (latValue === null || latValue === undefined || latValue === '') return null
  if (lngValue === null || lngValue === undefined || lngValue === '') return null
  const lat = Number(latValue)
  const lng = Number(lngValue)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null
  return { lat, lng }
}

function recentDriverLocation(reservation: RouteReservation): {
  point: RouteCoordinate
  reportedAt: string
} | null {
  const point = coordinate(reservation.driver?.lastLat, reservation.driver?.lastLng)
  const reportedAt = reservation.driver?.lastLocationAt
  if (!point || !reportedAt) return null
  if (Date.now() - reportedAt.getTime() > LIVE_LOCATION_MAX_AGE_MS) return null
  return { point, reportedAt: reportedAt.toISOString() }
}

function routeEndpoints(reservation: RouteReservation): {
  phase: RoutePhase
  origin: RouteCoordinate
  destination: RouteCoordinate
  driver: ReturnType<typeof recentDriverLocation>
} {
  const pickup = coordinate(reservation.pickupLat, reservation.pickupLng)
  const dropoff = coordinate(reservation.dropoffLat, reservation.dropoffLng)
  if (!pickup || !dropoff) {
    throw Object.assign(new Error('La reservacion no tiene coordenadas completas'), { statusCode: 422 })
  }

  const driver = recentDriverLocation(reservation)
  if (reservation.operationalStatus === 'en_route_pickup' && driver) {
    return { phase: 'to_pickup', origin: driver.point, destination: pickup, driver }
  }
  if (
    driver
    && ['passenger_on_board', 'in_transit', 'waiting', 'finishing'].includes(reservation.operationalStatus ?? '')
  ) {
    return { phase: 'to_dropoff', origin: driver.point, destination: dropoff, driver }
  }
  return { phase: 'planned', origin: pickup, destination: dropoff, driver }
}

function decodePolyline(encoded: string): RouteCoordinate[] {
  const path: RouteCoordinate[] = []
  let index = 0
  let lat = 0
  let lng = 0

  while (index < encoded.length) {
    let result = 0
    let shift = 0
    let byte: number
    do {
      byte = encoded.charCodeAt(index++) - 63
      result |= (byte & 0x1f) << shift
      shift += 5
    } while (byte >= 0x20 && index < encoded.length)
    lat += result & 1 ? ~(result >> 1) : result >> 1

    result = 0
    shift = 0
    do {
      byte = encoded.charCodeAt(index++) - 63
      result |= (byte & 0x1f) << shift
      shift += 5
    } while (byte >= 0x20 && index < encoded.length)
    lng += result & 1 ? ~(result >> 1) : result >> 1

    path.push({ lat: lat / 1e5, lng: lng / 1e5 })
  }

  return path
}

function cacheKey(origin: RouteCoordinate, destination: RouteCoordinate): string {
  const normalized = [origin.lat, origin.lng, destination.lat, destination.lng]
    .map(value => value.toFixed(4))
    .join(':')
  return `drive:${normalized}`
}

async function computeRoute(
  origin: RouteCoordinate,
  destination: RouteCoordinate,
): Promise<CachedRoute> {
  const key = cacheKey(origin, destination)
  const cached = routeCache.get(key)
  if (cached && cached.expiresAt > Date.now()) return cached

  const apiKey = process.env.GOOGLE_ROUTES_API_KEY_SERVER || process.env.GOOGLE_MAPS_API_KEY_SERVER
  if (!apiKey) {
    throw Object.assign(new Error('Google Routes no esta configurado'), { statusCode: 503 })
  }

  const response = await fetch(GOOGLE_ROUTES_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-FieldMask': 'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline',
    },
    body: JSON.stringify({
      origin: { location: { latLng: { latitude: origin.lat, longitude: origin.lng } } },
      destination: { location: { latLng: { latitude: destination.lat, longitude: destination.lng } } },
      travelMode: 'DRIVE',
      routingPreference: 'TRAFFIC_UNAWARE',
      polylineQuality: 'HIGH_QUALITY',
      languageCode: 'es-MX',
      units: 'METRIC',
    }),
    signal: AbortSignal.timeout(envInt('ROUTES_TIMEOUT_MS', 5_000, 1_000, 15_000)),
  })
  const body = (await response.json().catch(() => ({}))) as GoogleRoutesResponse
  const first = body.routes?.[0]
  const encoded = first?.polyline?.encodedPolyline
  if (!response.ok || !first || !encoded) {
    const error = new Error(body.error?.message ?? 'Google Routes no devolvio una ruta')
    throw Object.assign(error, { statusCode: 502, upstreamStatus: response.status })
  }

  const path = decodePolyline(encoded)
  if (path.length < 2) {
    throw Object.assign(new Error('Google Routes devolvio una geometria invalida'), { statusCode: 502 })
  }
  const durationSeconds = Math.max(0, Math.round(Number.parseFloat(first.duration ?? '0')))
  const computed: CachedRoute = {
    expiresAt: Date.now() + envInt('ROUTES_CACHE_TTL_MS', DEFAULT_CACHE_TTL_MS, 0, 300_000),
    path,
    distanceMeters: Math.max(0, Math.round(first.distanceMeters ?? 0)),
    durationSeconds,
    computedAt: new Date().toISOString(),
  }
  if (computed.expiresAt > Date.now()) routeCache.set(key, computed)
  return computed
}

const reservationRouteSelect = {
  id: true,
  operationalStatus: true,
  pickupLat: true,
  pickupLng: true,
  dropoffLat: true,
  dropoffLng: true,
  driver: { select: { lastLat: true, lastLng: true, lastLocationAt: true } },
} as const

async function buildRouteView(reservation: RouteReservation): Promise<RouteView> {
  const endpoints = routeEndpoints(reservation)
  const [computed, points] = await Promise.all([
    computeRoute(endpoints.origin, endpoints.destination),
    prisma.tripLocationPoint.findMany({
      where: { reservationId: reservation.id },
      orderBy: { reportedAt: 'desc' },
      take: MAX_TRAIL_POINTS,
      select: { lat: true, lng: true },
    }),
  ])
  return {
    reservationId: reservation.id,
    phase: endpoints.phase,
    origin: endpoints.origin,
    destination: endpoints.destination,
    path: computed.path,
    distanceMeters: computed.distanceMeters,
    durationSeconds: computed.durationSeconds,
    computedAt: computed.computedAt,
    driverLocation: endpoints.driver?.point ?? null,
    driverLocationReportedAt: endpoints.driver?.reportedAt ?? null,
    trail: points.reverse().flatMap(point => {
      const parsed = coordinate(point.lat, point.lng)
      return parsed ? [parsed] : []
    }),
  }
}

export async function getOpsReservationRoute(reservationId: string): Promise<RouteView> {
  const reservation = await prisma.reservation.findUnique({
    where: { id: reservationId },
    select: reservationRouteSelect,
  })
  if (!reservation) throw Object.assign(new Error('Reservacion no encontrada'), { statusCode: 404 })
  return buildRouteView(reservation)
}

export async function getPassengerReservationRoute(token: string): Promise<RouteView> {
  const tokenReservation = await prisma.reservation.findUnique({
    where: { passengerToken: token },
    select: {
      ...reservationRouteSelect,
      mergedIntoId: true,
      passengerTokenExpiresAt: true,
    },
  })
  if (!tokenReservation) throw Object.assign(new Error('Enlace no valido o expirado'), { statusCode: 404 })
  if (tokenReservation.passengerTokenExpiresAt && tokenReservation.passengerTokenExpiresAt < new Date()) {
    throw Object.assign(new Error('Enlace expirado'), { statusCode: 410 })
  }
  if (!tokenReservation.mergedIntoId) return buildRouteView(tokenReservation)

  const target = await prisma.reservation.findUnique({
    where: { id: tokenReservation.mergedIntoId },
    select: reservationRouteSelect,
  })
  if (!target) throw Object.assign(new Error('Reservacion no encontrada'), { statusCode: 404 })
  return buildRouteView(target)
}

export function getMapsRuntimeConfig() {
  const browserKey = process.env.GOOGLE_MAPS_API_KEY_BROWSER ?? ''
  return {
    available: browserKey.length > 0,
    browserKey,
    mapId: process.env.GOOGLE_MAPS_MAP_ID ?? 'DEMO_MAP_ID',
  }
}

export const routeMonitoringInternals = { decodePolyline, routeEndpoints }
