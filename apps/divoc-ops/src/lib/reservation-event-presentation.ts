interface OperationalEventLike {
  type: string
  actorName: string | null
  previousValue: string | null
  newValue: string | null
  reason: string | null
}

export interface WaitingTransitionPresentation {
  title: string
  detail: string
}

/** Specialized copy for the two status changes that delimit one WT session. */
export function waitingTransitionPresentation(
  event: OperationalEventLike,
): WaitingTransitionPresentation | null {
  if (event.type !== 'operational_status_changed') return null

  const concept = event.reason?.trim()
  const actor = event.actorName?.trim()
  if (event.previousValue === 'in_transit' && event.newValue === 'waiting') {
    return {
      title: `Waiting Time${actor ? ` • ${actor}` : ''}`,
      detail: `En tránsito → WT${concept ? ` | ${concept}` : ''}`,
    }
  }
  if (event.previousValue === 'waiting' && event.newValue === 'in_transit') {
    return {
      title: `En tránsito${actor ? ` · ${actor}` : ''}`,
      detail: `WT${concept ? ` | ${concept}` : ''} → En tránsito`,
    }
  }
  return null
}
