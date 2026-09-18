import type { ReservationSummary } from '@/types'

export interface DriverLocation {
  lat: number
  lng: number
  reportedAt: string
}

export type LocationFreshness = 'live' | 'stale' | 'expired'

const LIVE_LOCATION_MAX_AGE_MS = 60_000
const STALE_LOCATION_MAX_AGE_MS = 5 * 60_000

function parseCoordinate(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || (typeof value === 'string' && value.trim() === '')) return null
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

/**
 * Parses API coordinates without guessing a location. Invalid or out-of-range
 * values intentionally produce null so the UI can surface missing geodata.
 */
export function parseCoordinates(
  latValue: string | number | null | undefined,
  lngValue: string | number | null | undefined,
): [number, number] | null {
  const lat = parseCoordinate(latValue)
  const lng = parseCoordinate(lngValue)
  if (lat === null || lng === null) return null
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null
  return [lat, lng]
}

/**
 * Freshness is based on the server report time, not the browser receipt time.
 */
export function getLocationFreshness(
  location: DriverLocation,
  now = Date.now(),
): LocationFreshness {
  const reportedAtMs = Date.parse(location.reportedAt)
  if (!Number.isFinite(reportedAtMs)) return 'expired'

  const ageMs = Math.max(0, now - reportedAtMs)
  if (ageMs <= LIVE_LOCATION_MAX_AGE_MS) return 'live'
  if (ageMs <= STALE_LOCATION_MAX_AGE_MS) return 'stale'
  return 'expired'
}

/** Returns a new, stable queue ordered by scheduled service time. */
export function sortOperations<T extends ReservationSummary>(reservations: readonly T[]): T[] {
  return reservations
    .map((reservation, originalIndex) => ({ reservation, originalIndex }))
    .sort((a, b) => {
      const aStatusOrder = a.reservation.status === 'in_progress'
        ? 0
        : a.reservation.status === 'assigned' ? 1 : 2
      const bStatusOrder = b.reservation.status === 'in_progress'
        ? 0
        : b.reservation.status === 'assigned' ? 1 : 2
      if (aStatusOrder !== bStatusOrder) return aStatusOrder - bStatusOrder

      const aTime = Date.parse(a.reservation.scheduledAt)
      const bTime = Date.parse(b.reservation.scheduledAt)
      const normalizedATime = Number.isFinite(aTime) ? aTime : Number.POSITIVE_INFINITY
      const normalizedBTime = Number.isFinite(bTime) ? bTime : Number.POSITIVE_INFINITY
      if (normalizedATime !== normalizedBTime) return normalizedATime - normalizedBTime

      const folioOrder = a.reservation.folio.localeCompare(b.reservation.folio, 'es', {
        numeric: true,
        sensitivity: 'base',
      })
      return folioOrder || a.originalIndex - b.originalIndex
    })
    .map(({ reservation }) => reservation)
}
