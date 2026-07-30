import { resolveServiceType, resolveWaitingServiceType } from '@divoc/shared-types'
import type { SegmentDraft } from './types'

export interface TariffRateLike {
  vehicleClass: string
  serviceType: string
  currency: string
  amount: string | number
}

export function buildTariffIndex(rateGroupId: string, rates: TariffRateLike[]): Map<string, number> {
  const index = new Map<string, number>()
  for (const r of rates) {
    index.set(`${rateGroupId}:${r.vehicleClass}:${r.serviceType}:${r.currency}`, Number(r.amount))
  }
  return index
}

/** Estimated fare for a single tramo — informational only, not persisted. */
export function estimateSegmentFare(
  segment: SegmentDraft,
  rateGroupId: string | null,
  tariffIndex: Map<string, number> | null,
  currency = 'MXN',
): number | null {
  if (!rateGroupId || !tariffIndex || !segment.vehicleClass) return null
  const serviceType = resolveServiceType(segment.category || null, segment.dispositionHours || null)
  if (!serviceType) return null
  const baseKey = `${rateGroupId}:${segment.vehicleClass}:${serviceType}:${currency}`
  const base = tariffIndex.get(baseKey)
  if (base === undefined) return null
  if (!segment.waitingHours || segment.waitingHours <= 0) return base
  const waitingType = resolveWaitingServiceType(segment.category || null)
  const waitingKey = `${rateGroupId}:${segment.vehicleClass}:${waitingType}:${currency}`
  const waitingRate = tariffIndex.get(waitingKey)
  return waitingRate !== undefined ? base + waitingRate * segment.waitingHours : base
}
