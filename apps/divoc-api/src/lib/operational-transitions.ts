import {
  OPERATIONAL_FORWARD_TRANSITIONS,
  type OperationalStatus,
} from '@divoc/shared-types'

export const FORWARD_OPERATIONAL_TRANSITIONS = OPERATIONAL_FORWARD_TRANSITIONS

const BACKWARD_OPERATIONAL_TRANSITIONS: Partial<Record<OperationalStatus, OperationalStatus>> = {
  en_route_pickup: 'assigned',
  at_point: 'en_route_pickup',
  passenger_on_board: 'at_point',
  in_transit: 'passenger_on_board',
  waiting: 'in_transit',
  finishing: 'in_transit',
}

export function isForwardOperationalTransition(
  current: OperationalStatus,
  next: OperationalStatus,
): boolean {
  return FORWARD_OPERATIONAL_TRANSITIONS[current].includes(next)
}

export function isBackwardOperationalTransition(
  current: OperationalStatus,
  next: OperationalStatus,
): boolean {
  return BACKWARD_OPERATIONAL_TRANSITIONS[current] === next
}

export function assertOperationalTransition(
  current: OperationalStatus,
  next: OperationalStatus,
  allowBackward: boolean,
  reason?: string,
): void {
  if (isForwardOperationalTransition(current, next)) return
  if (allowBackward && isBackwardOperationalTransition(current, next)) {
    if (!reason || reason.trim().length < 3) {
      throw Object.assign(new Error('A reason is required to move an operational status backward'), {
        statusCode: 400,
      })
    }
    return
  }
  throw Object.assign(
    new Error(`Cannot transition operational status from '${current}' to '${next}'`),
    { statusCode: 422 },
  )
}

export function administrativeStatusForOperational(
  operationalStatus: OperationalStatus,
): 'assigned' | 'in_progress' | 'completed' | 'cancelled' {
  if (operationalStatus === 'assigned') return 'assigned'
  if (operationalStatus === 'completed') return 'completed'
  if (operationalStatus === 'cancelled') return 'cancelled'
  return 'in_progress'
}
