import type { OperationalStatus } from './index'

// Threshold rule (client spec): the first WT mark registers once 16 full
// minutes have elapsed (i.e. 15:59 have passed), then one more mark every
// 60 minutes after that, until the session ends.
export const WAITING_TIME_FIRST_MARK_MIN = 16
export const WAITING_TIME_REPEAT_MARK_MIN = 60

// Reservation is accruing pre-transit WT while assigned but not yet moving —
// the clock starts at `scheduledAt` and stops for good once `in_transit` is
// reached (a later `waiting` stop is a separate, independent session).
export const PRE_TRANSIT_WT_STATUSES: readonly OperationalStatus[] = [
  'assigned',
  'en_route_pickup',
  'at_point',
  'passenger_on_board',
]

export const WAITING_TIME_SESSION_TYPES = ['pre_transit', 'waiting'] as const
export type WaitingTimeSessionType = (typeof WAITING_TIME_SESSION_TYPES)[number]

/**
 * How many WT marks should exist by now, given elapsed minutes since the
 * session started. 0 before the first threshold is crossed.
 */
export function waitingTimeMarksDue(elapsedMinutes: number): number {
  if (elapsedMinutes < WAITING_TIME_FIRST_MARK_MIN) return 0
  return 1 + Math.floor((elapsedMinutes - WAITING_TIME_FIRST_MARK_MIN) / WAITING_TIME_REPEAT_MARK_MIN)
}

/** Elapsed minutes into the session at which a given mark number crosses its threshold. */
export function waitingTimeMarkThresholdMin(markNumber: number): number {
  return markNumber <= 1
    ? WAITING_TIME_FIRST_MARK_MIN
    : WAITING_TIME_FIRST_MARK_MIN + WAITING_TIME_REPEAT_MARK_MIN * (markNumber - 1)
}
