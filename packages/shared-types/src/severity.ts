import type { OperationalStatus } from './index'

export const SEVERITY_LEVELS = ['verde', 'amarillo', 'naranja', 'rojo'] as const
export type SeverityLevel = (typeof SEVERITY_LEVELS)[number]

// Minutes of delay (now vs. scheduledAt, or scheduledAt vs. startedAt once en route)
// before a trip escalates to the next severity tier.
export const SEVERITY_THRESHOLDS_MIN = {
  amber: 15,
  orange: 30,
  red: 45,
} as const

// Reference duration used for scheduling-conflict overlap windows (section 5.3 of the
// client's operational notes: a service runs ~1h to 1h30 on average).
export const AVERAGE_SERVICE_DURATION_MIN = 75

const TERMINAL_STATUSES: readonly OperationalStatus[] = ['completed', 'cancelled']

/**
 * Derived (not stored) 4-color severity for a reservation's operational state.
 * Terminal states are always green — delay stops mattering once the trip is done.
 */
export function computeSeverity(
  operationalStatus: OperationalStatus | null | undefined,
  scheduledAt: Date | string,
  startedAt: Date | string | null | undefined,
  now: Date = new Date(),
): SeverityLevel {
  if (!operationalStatus || TERMINAL_STATUSES.includes(operationalStatus)) return 'verde'

  const scheduled = new Date(scheduledAt)
  const reference = startedAt ? new Date(startedAt) : now
  const delayMin = (reference.getTime() - scheduled.getTime()) / 60_000

  if (delayMin <= 0) return 'verde'
  if (delayMin <= SEVERITY_THRESHOLDS_MIN.amber) return 'amarillo'
  if (delayMin <= SEVERITY_THRESHOLDS_MIN.orange) return 'naranja'
  return 'rojo'
}
