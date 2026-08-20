import { describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: {
    reservation: { findUnique: vi.fn() },
    tripLocationPoint: { findMany: vi.fn() },
  },
}))

import { routeMonitoringInternals } from './route-monitoring.service'

describe('route monitoring', () => {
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
})
