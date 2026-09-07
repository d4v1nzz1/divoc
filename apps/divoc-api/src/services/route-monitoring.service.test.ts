import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: {
    reservation: { findUnique: vi.fn() },
    tripLocationPoint: { findMany: vi.fn() },
  },
}))

import { routeMonitoringInternals } from './route-monitoring.service'

describe('route monitoring', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    delete process.env.GOOGLE_ROUTES_API_KEY_SERVER
  })

  it('decodes the polyline geometry returned by Google Routes', () => {
    expect(routeMonitoringInternals.decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@')).toEqual([
      { lat: 38.5, lng: -120.2 },
      { lat: 40.7, lng: -120.95 },
      { lat: 43.252, lng: -126.453 },
    ])
  })

  it('routes a driver to pickup while en route to the passenger', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-08-15T18:00:00.000Z'))
    try {
      const result = routeMonitoringInternals.routeEndpoints({
        id: 'reservation-1',
        operationalStatus: 'en_route_pickup',
        pickupLat: 31.7,
        pickupLng: -106.4,
        dropoffLat: 31.8,
        dropoffLng: -106.5,
        driver: {
          lastLat: 31.6,
          lastLng: -106.3,
          lastLocationAt: new Date('2026-08-15T17:59:30.000Z'),
        },
      })
      expect(result).toMatchObject({
        phase: 'to_pickup',
        origin: { lat: 31.6, lng: -106.3 },
        destination: { lat: 31.7, lng: -106.4 },
      })
    } finally {
      vi.useRealTimers()
    }
  })

  it('routes an in-transit vehicle to destination', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-08-15T18:00:00.000Z'))
    try {
      const result = routeMonitoringInternals.routeEndpoints({
        id: 'reservation-1',
        operationalStatus: 'in_transit',
        pickupLat: 31.7,
        pickupLng: -106.4,
        dropoffLat: 31.8,
        dropoffLng: -106.5,
        driver: {
          lastLat: 31.75,
          lastLng: -106.45,
          lastLocationAt: new Date('2026-08-15T17:59:30.000Z'),
        },
      })
      expect(result).toMatchObject({
        phase: 'to_dropoff',
        origin: { lat: 31.75, lng: -106.45 },
        destination: { lat: 31.8, lng: -106.5 },
      })
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not expose stale driver locations', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-08-15T18:10:00.000Z'))
    try {
      const result = routeMonitoringInternals.routeEndpoints({
        id: 'reservation-1',
        operationalStatus: 'in_transit',
        pickupLat: 31.7,
        pickupLng: -106.4,
        dropoffLat: 31.8,
        dropoffLng: -106.5,
        driver: {
          lastLat: 31.75,
          lastLng: -106.45,
          lastLocationAt: new Date('2026-08-15T18:00:00.000Z'),
        },
      })
      expect(result).toMatchObject({
        phase: 'planned',
        origin: { lat: 31.7, lng: -106.4 },
        destination: { lat: 31.8, lng: -106.5 },
        driver: null,
      })
    } finally {
      vi.useRealTimers()
    }
  })

  it('rejects reservations without complete coordinates instead of routing from zero', () => {
    expect(() => routeMonitoringInternals.routeEndpoints({
      id: 'reservation-1',
      operationalStatus: 'assigned',
      pickupLat: null,
      pickupLng: null,
      dropoffLat: 31.8,
      dropoffLng: -106.5,
      driver: null,
    })).toThrow('La reservacion no tiene coordenadas completas')
  })

  it('normalizes persisted waypoints and rejects malformed coordinates', () => {
    expect(routeMonitoringInternals.readWaypoints([
      { lat: 31.7, lng: -106.4 },
      { lat: 'invalid', lng: -106.5 },
      null,
      { lat: 31.8, lng: -106.3 },
    ])).toEqual([
      { lat: 31.7, lng: -106.4 },
      { lat: 31.8, lng: -106.3 },
    ])
  })

  it('creates three ordered anchors for a suggested alternative', () => {
    const path = Array.from({ length: 21 }, (_, index) => ({ lat: 31 + index / 100, lng: -106 }))
    expect(routeMonitoringInternals.suggestedAnchors(path)).toEqual([
      path[5],
      path[10],
      path[15],
    ])
  })

  it('keeps only route waypoints that remain ahead of the vehicle', () => {
    const path = Array.from({ length: 21 }, (_, index) => ({ lat: 31 + index / 100, lng: -106 }))
    const waypoints = [path[5]!, path[10]!, path[15]!]
    expect(routeMonitoringInternals.remainingWaypoints(path, path[8]!, waypoints)).toEqual([
      path[15],
    ])
  })

  it('asks Google for alternatives without intermediate points', async () => {
    process.env.GOOGLE_ROUTES_API_KEY_SERVER = 'routes-key'
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        routes: [{
          distanceMeters: 1_000,
          duration: '120s',
          routeLabels: ['DEFAULT_ROUTE'],
          polyline: { encodedPolyline: '_p~iF~ps|U_ulLnnqC' },
        }],
      }),
    })
    vi.stubGlobal('fetch', fetchMock)

    await routeMonitoringInternals.requestRoutes(
      { lat: 31.7, lng: -106.4 },
      { lat: 31.8, lng: -106.3 },
      { alternatives: true },
    )

    const request = fetchMock.mock.calls[0]?.[1] as RequestInit
    expect(JSON.parse(String(request.body))).toMatchObject({
      computeAlternativeRoutes: true,
      routingPreference: 'TRAFFIC_UNAWARE',
    })
  })

  it('sends custom control points as pass-through waypoints', async () => {
    process.env.GOOGLE_ROUTES_API_KEY_SERVER = 'routes-key'
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        routes: [{
          distanceMeters: 1_000,
          duration: '120s',
          polyline: { encodedPolyline: '_p~iF~ps|U_ulLnnqC' },
        }],
      }),
    })
    vi.stubGlobal('fetch', fetchMock)

    await routeMonitoringInternals.requestRoutes(
      { lat: 31.7, lng: -106.4 },
      { lat: 31.8, lng: -106.3 },
      { waypoints: [{ lat: 31.75, lng: -106.35 }] },
    )

    const request = fetchMock.mock.calls[0]?.[1] as RequestInit
    expect(JSON.parse(String(request.body))).toMatchObject({
      intermediates: [{
        via: true,
        location: { latLng: { latitude: 31.75, longitude: -106.35 } },
      }],
    })
  })
})
