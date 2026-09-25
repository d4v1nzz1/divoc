import { prisma, type Prisma } from '@divoc/db'
import type {
  OperationalStatus,
  RouteCoordinate,
  RouteOption,
  RouteOptionsView,
  RoutePhase,
  RoutePlanSource,
  RoutePlanView,
  RouteView,
  SaveRoutePlanPayload,
} from '@divoc/shared-types'

const GOOGLE_ROUTES_URL = 'https://routes.googleapis.com/directions/v2:computeRoutes'
const DEFAULT_CACHE_TTL_MS = 60_000
const MAX_TRAIL_POINTS = 1_000
const LIVE_LOCATION_MAX_AGE_MS = 5 * 60_000

interface GoogleRouteResult {
  distanceMeters?: number
  duration?: string
  routeLabels?: string[]
  polyline?: { encodedPolyline?: string }
}

interface GoogleRoutesResponse {
  routes?: GoogleRouteResult[]
  error?: { message?: string; status?: string }
}

interface StoredRoutePlan {
  source: string
  label: string
  waypoints: unknown
  updatedAt: Date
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
  routePlan?: StoredRoutePlan | null
}

interface ComputedRoute {
  path: RouteCoordinate[]
  distanceMeters: number
  durationSeconds: number
  computedAt: string
  routeLabels: string[]
}

interface CachedRoute extends ComputedRoute {
  expiresAt: number
}

interface RouteRequestOptions {
  waypoints?: RouteCoordinate[]
  alternatives?: boolean
}

const routeCache = new Map<string, CachedRoute>()

function pruneRouteCache(now: number): void {
  for (const [key, route] of routeCache) {
    if (route.expiresAt <= now) routeCache.delete(key)
  }
  while (routeCache.size > 500) {
    const oldestKey = routeCache.keys().next().value as string | undefined
    if (!oldestKey) break
    routeCache.delete(oldestKey)
  }
}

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

function readWaypoints(value: unknown): RouteCoordinate[] {
  if (!Array.isArray(value)) return []
  return value.flatMap(item => {
    if (!item || typeof item !== 'object') return []
    const candidate = item as { lat?: unknown; lng?: unknown }
    const parsed = coordinate(candidate.lat, candidate.lng)
    return parsed ? [parsed] : []
  }).slice(0, 10)
}

function routePlanView(plan: StoredRoutePlan | null): RoutePlanView | null {
  if (!plan || !['suggested', 'custom'].includes(plan.source)) return null
  const waypoints = readWaypoints(plan.waypoints)
  if (waypoints.length === 0) return null
  return {
    source: plan.source as RoutePlanSource,
    label: plan.label,
    waypoints,
    updatedAt: plan.updatedAt.toISOString(),
  }
}

function reservationTerminals(reservation: RouteReservation): {
  pickup: RouteCoordinate
  dropoff: RouteCoordinate
} {
  const pickup = coordinate(reservation.pickupLat, reservation.pickupLng)
  const dropoff = coordinate(reservation.dropoffLat, reservation.dropoffLng)
  if (!pickup || !dropoff) {
    throw Object.assign(new Error('La reservacion no tiene coordenadas completas'), { statusCode: 422 })
  }
  return { pickup, dropoff }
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
  const { pickup, dropoff } = reservationTerminals(reservation)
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

function cacheKey(
  origin: RouteCoordinate,
  destination: RouteCoordinate,
  waypoints: RouteCoordinate[],
): string {
  const normalized = [origin, ...waypoints, destination]
    .flatMap(point => [point.lat, point.lng])
    .map(value => value.toFixed(5))
    .join(':')
  return `drive:${normalized}`
}

function parseGoogleRoute(route: GoogleRouteResult): ComputedRoute | null {
  const encoded = route.polyline?.encodedPolyline
  if (!encoded) return null
  const path = decodePolyline(encoded)
  if (path.length < 2) return null
  return {
    path,
    distanceMeters: Math.max(0, Math.round(route.distanceMeters ?? 0)),
    durationSeconds: Math.max(0, Math.round(Number.parseFloat(route.duration ?? '0'))),
    computedAt: new Date().toISOString(),
    routeLabels: route.routeLabels ?? [],
  }
}

async function requestRoutes(
  origin: RouteCoordinate,
  destination: RouteCoordinate,
  options: RouteRequestOptions = {},
): Promise<ComputedRoute[]> {
  const waypoints = options.waypoints ?? []
  if (options.alternatives && waypoints.length > 0) {
    throw Object.assign(new Error('Las alternativas no admiten puntos intermedios'), { statusCode: 422 })
  }

  const apiKey = process.env.GOOGLE_ROUTES_API_KEY_SERVER || process.env.GOOGLE_MAPS_API_KEY_SERVER
  if (!apiKey) {
    throw Object.assign(new Error('Google Routes no esta configurado'), { statusCode: 503 })
  }

  const response = await fetch(GOOGLE_ROUTES_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-FieldMask': [
        'routes.distanceMeters',
        'routes.duration',
        'routes.routeLabels',
        'routes.polyline.encodedPolyline',
      ].join(','),
    },
    body: JSON.stringify({
      origin: { location: { latLng: { latitude: origin.lat, longitude: origin.lng } } },
      destination: { location: { latLng: { latitude: destination.lat, longitude: destination.lng } } },
      ...(waypoints.length > 0 ? {
        intermediates: waypoints.map(point => ({
          via: true,
          location: { latLng: { latitude: point.lat, longitude: point.lng } },
        })),
      } : {}),
      ...(options.alternatives ? { computeAlternativeRoutes: true } : {}),
      travelMode: 'DRIVE',
      routingPreference: 'TRAFFIC_UNAWARE',
      polylineQuality: 'HIGH_QUALITY',
      languageCode: 'es-MX',
      units: 'METRIC',
    }),
    signal: AbortSignal.timeout(envInt('ROUTES_TIMEOUT_MS', 5_000, 1_000, 15_000)),
  })
  const body = (await response.json().catch(() => ({}))) as GoogleRoutesResponse
  const routes = (body.routes ?? []).flatMap(route => {
    const parsed = parseGoogleRoute(route)
    return parsed ? [parsed] : []
  })
  if (!response.ok || routes.length === 0) {
    const error = new Error(body.error?.message ?? 'Google Routes no devolvio una ruta')
    throw Object.assign(error, { statusCode: 502, upstreamStatus: response.status })
  }
  return routes
}

async function computeRoute(
  origin: RouteCoordinate,
  destination: RouteCoordinate,
  waypoints: RouteCoordinate[] = [],
): Promise<ComputedRoute> {
  pruneRouteCache(Date.now())
  const key = cacheKey(origin, destination, waypoints)
  const cached = routeCache.get(key)
  if (cached && cached.expiresAt > Date.now()) return cached

  const computed = (await requestRoutes(origin, destination, { waypoints }))[0]
  if (!computed) {
    throw Object.assign(new Error('Google Routes no devolvio una ruta'), { statusCode: 502 })
  }
  const expiresAt = Date.now() + envInt('ROUTES_CACHE_TTL_MS', DEFAULT_CACHE_TTL_MS, 0, 300_000)
  if (expiresAt > Date.now()) routeCache.set(key, { ...computed, expiresAt })
  return computed
}

function suggestedAnchors(path: RouteCoordinate[]): RouteCoordinate[] {
  if (path.length < 5) {
    const midpoint = path[Math.floor(path.length / 2)]
    return midpoint ? [midpoint] : []
  }
  const indexes = [0.25, 0.5, 0.75].map(fraction => (
    Math.min(path.length - 2, Math.max(1, Math.round((path.length - 1) * fraction)))
  ))
  return indexes.flatMap((index, position) => {
    const point = path[index]
    const previousIndex = position === 0 ? undefined : indexes[position - 1]
    const previous = previousIndex === undefined ? null : path[previousIndex]
    if (!point || (previous && point.lat === previous.lat && point.lng === previous.lng)) return []
    return [point]
  })
}

function asRouteOption(route: ComputedRoute, index: number, custom = false): RouteOption {
  const kind = custom ? 'custom' : index === 0 ? 'default' : 'alternative'
  return {
    id: custom ? 'custom' : index === 0 ? 'default' : `alternative-${index}`,
    kind,
    label: custom ? 'Ruta personalizada' : index === 0 ? 'Recomendada por Google' : `Alternativa ${index}`,
    path: route.path,
    distanceMeters: route.distanceMeters,
    durationSeconds: route.durationSeconds,
    suggestedWaypoints: kind === 'alternative' ? suggestedAnchors(route.path) : [],
  }
}

function distanceSquared(left: RouteCoordinate, right: RouteCoordinate): number {
  const latitudeScale = Math.cos(((left.lat + right.lat) / 2) * Math.PI / 180)
  const lat = left.lat - right.lat
  const lng = (left.lng - right.lng) * latitudeScale
  return lat * lat + lng * lng
}

function nearestPathIndex(path: RouteCoordinate[], point: RouteCoordinate): number {
  let nearest = 0
  let bestDistance = Number.POSITIVE_INFINITY
  for (let index = 0; index < path.length; index += 1) {
    const candidate = path[index]
    if (!candidate) continue
    const distance = distanceSquared(candidate, point)
    if (distance < bestDistance) {
      nearest = index
      bestDistance = distance
    }
  }
  return nearest
}

function remainingWaypoints(
  path: RouteCoordinate[],
  driver: RouteCoordinate,
  waypoints: RouteCoordinate[],
): RouteCoordinate[] {
  const driverIndex = nearestPathIndex(path, driver)
  return waypoints.filter(waypoint => nearestPathIndex(path, waypoint) > driverIndex + 3)
}

const reservationRouteSelect = {
  id: true,
  operationalStatus: true,
  pickupLat: true,
  pickupLng: true,
  dropoffLat: true,
  dropoffLng: true,
  driver: { select: { lastLat: true, lastLng: true, lastLocationAt: true } },
  routePlan: { select: { source: true, label: true, waypoints: true, updatedAt: true } },
} as const

async function buildRouteView(reservation: RouteReservation): Promise<RouteView> {
  const endpoints = routeEndpoints(reservation)
  const terminals = reservationTerminals(reservation)
  const plan = routePlanView(reservation.routePlan ?? null)
  let waypoints = plan?.waypoints ?? []

  if (endpoints.phase === 'to_pickup') {
    waypoints = []
  } else if (endpoints.phase === 'to_dropoff' && waypoints.length > 0) {
    const planned = await computeRoute(terminals.pickup, terminals.dropoff, waypoints)
    waypoints = remainingWaypoints(planned.path, endpoints.origin, waypoints)
  }

  const [computed, points] = await Promise.all([
    computeRoute(endpoints.origin, endpoints.destination, waypoints),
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
    routePlan: plan,
  }
}

async function findReservation(reservationId: string): Promise<RouteReservation> {
  const reservation = await prisma.reservation.findUnique({
    where: { id: reservationId },
    select: reservationRouteSelect,
  })
  if (!reservation) throw Object.assign(new Error('Reservacion no encontrada'), { statusCode: 404 })
  return reservation
}

export async function getOpsReservationRoute(reservationId: string): Promise<RouteView> {
  return buildRouteView(await findReservation(reservationId))
}

export async function getReservationRouteOptions(reservationId: string): Promise<RouteOptionsView> {
  const reservation = await findReservation(reservationId)
  const { pickup, dropoff } = reservationTerminals(reservation)
  const routes = await requestRoutes(pickup, dropoff, { alternatives: true })
  return {
    reservationId,
    options: routes.map((route, index) => asRouteOption(route, index)),
  }
}

export async function previewReservationRoute(
  reservationId: string,
  waypoints: RouteCoordinate[],
): Promise<RouteOption> {
  const reservation = await findReservation(reservationId)
  const { pickup, dropoff } = reservationTerminals(reservation)
  const computed = (await requestRoutes(pickup, dropoff, { waypoints }))[0]
  if (!computed) throw Object.assign(new Error('Google Routes no devolvio una ruta'), { statusCode: 502 })
  return asRouteOption(computed, 0, true)
}

export async function saveReservationRoutePlan(
  reservationId: string,
  payload: SaveRoutePlanPayload,
  userId: string,
  ip: string | null,
): Promise<RoutePlanView> {
  await findReservation(reservationId)
  const saved = await prisma.$transaction(async tx => {
    const previous = await tx.reservationRoutePlan.findUnique({ where: { reservationId } })
    const plan = await tx.reservationRoutePlan.upsert({
      where: { reservationId },
      create: {
        reservationId,
        source: payload.source,
        label: payload.label,
        waypoints: payload.waypoints as Prisma.InputJsonValue,
        updatedById: userId,
      },
      update: {
        source: payload.source,
        label: payload.label,
        waypoints: payload.waypoints as Prisma.InputJsonValue,
        updatedById: userId,
      },
      select: { source: true, label: true, waypoints: true, updatedAt: true },
    })
    await tx.auditLog.create({
      data: {
        action: previous ? 'UPDATE' : 'CREATE',
        resource: 'reservation_route_plan',
        resourceId: reservationId,
        userId,
        ip: ip ?? undefined,
        payload: {
          source: payload.source,
          label: payload.label,
          waypointCount: payload.waypoints.length,
        },
      },
    })
    return plan
  })
  return routePlanView(saved)!
}

export async function resetReservationRoutePlan(
  reservationId: string,
  userId: string,
  ip: string | null,
): Promise<void> {
  await findReservation(reservationId)
  await prisma.$transaction(async tx => {
    const previous = await tx.reservationRoutePlan.findUnique({ where: { reservationId } })
    if (!previous) return
    await tx.reservationRoutePlan.delete({ where: { reservationId } })
    await tx.auditLog.create({
      data: {
        action: 'DELETE',
        resource: 'reservation_route_plan',
        resourceId: reservationId,
        userId,
        ip: ip ?? undefined,
        payload: { previousSource: previous.source, previousLabel: previous.label },
      },
    })
  })
}

export async function getPassengerReservationRoute(token: string): Promise<RouteView> {
  const tokenReservation = await prisma.reservation.findUnique({
    where: { passengerToken: token },
    select: {
      ...reservationRouteSelect,
      mergedIntoId: true,
      consolidation: { select: { operation: { select: reservationRouteSelect } } },
      passengerTokenExpiresAt: true,
    },
  })
  if (!tokenReservation) throw Object.assign(new Error('Enlace no valido o expirado'), { statusCode: 404 })
  if (tokenReservation.passengerTokenExpiresAt && tokenReservation.passengerTokenExpiresAt < new Date()) {
    throw Object.assign(new Error('Enlace expirado'), { statusCode: 410 })
  }
  if (tokenReservation.consolidation) return buildRouteView({ ...tokenReservation, driver: tokenReservation.consolidation.operation.driver })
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

export const routeMonitoringInternals = {
  decodePolyline,
  pruneRouteCache,
  readWaypoints,
  requestRoutes,
  routeEndpoints,
  suggestedAnchors,
  remainingWaypoints,
}
