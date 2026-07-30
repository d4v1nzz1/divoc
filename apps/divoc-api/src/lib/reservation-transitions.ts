import type { ReservationStatus } from '@divoc/shared-types'

export const VALID_TRANSITIONS: Record<ReservationStatus, ReservationStatus[]> = {
  pending:     ['confirmed', 'cancelled'],
  confirmed:   ['assigned', 'cancelled'],
  assigned:    ['in_progress', 'cancelled'],
  in_progress: ['completed', 'no_show', 'cancelled'],
  completed:   [],
  cancelled:   [],
  no_show:     [],
  merged:      [],
}

export function isValidTransition(current: ReservationStatus, next: ReservationStatus): boolean {
  return VALID_TRANSITIONS[current].includes(next)
}

export function assertValidTransition(current: ReservationStatus, next: ReservationStatus): void {
  if (!isValidTransition(current, next)) {
    throw Object.assign(
      new Error(`Cannot transition from '${current}' to '${next}'`),
      { statusCode: 422 },
    )
  }
}
