import {
  OPERATIONAL_FORWARD_TRANSITIONS,
  OPERATIONAL_STATUS_LABELS,
  type OperationalStatus,
} from '@divoc/shared-types'

export { OPERATIONAL_FORWARD_TRANSITIONS, OPERATIONAL_STATUS_LABELS }

export const OPERATIONAL_STATUS_CLASSES: Record<OperationalStatus, string> = {
  assigned: 'bg-violet-100 text-violet-800',
  en_route_pickup: 'bg-blue-100 text-blue-800',
  at_point: 'bg-sky-100 text-sky-800',
  passenger_on_board: 'bg-cyan-100 text-cyan-800',
  in_transit: 'bg-emerald-100 text-emerald-800',
  waiting: 'bg-amber-100 text-amber-800',
  finishing: 'bg-teal-100 text-teal-800',
  completed: 'bg-slate-100 text-slate-600',
  cancelled: 'bg-red-100 text-red-700',
}

export const BACKWARD_OPERATIONAL_STATUS: Partial<Record<OperationalStatus, OperationalStatus>> = {
  en_route_pickup: 'assigned',
  at_point: 'en_route_pickup',
  passenger_on_board: 'at_point',
  in_transit: 'passenger_on_board',
  waiting: 'in_transit',
  finishing: 'in_transit',
}

export function canReassignOperationalStatus(status: OperationalStatus | null): boolean {
  return status === null || status === 'assigned' || status === 'en_route_pickup'
}
