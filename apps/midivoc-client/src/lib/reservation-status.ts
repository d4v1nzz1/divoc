/**
 * Spanish labels and badge classes for the reservation lifecycle status.
 *
 * NOTE: `@divoc/shared-types` only exports `OPERATIONAL_STATUS_LABELS`, which is a
 * different enum. Until a `RESERVATION_STATUS_LABELS` map lands in the shared package
 * (backlog UX-130), this module is the single source of truth inside this app so that
 * no view falls back to printing the raw database value (backlog UX-102).
 */
export const RESERVATION_STATUS_LABELS: Record<string, string> = {
  pending: 'Pendiente',
  confirmed: 'Confirmado',
  assigned: 'Asignado',
  in_progress: 'En curso',
  completed: 'Completado',
  cancelled: 'Cancelado',
  no_show: 'No se presentó',
}

export const RESERVATION_STATUS_CLASSES: Record<string, string> = {
  pending: 'text-amber-700 bg-amber-50',
  confirmed: 'text-divoc-electric bg-blue-50',
  assigned: 'text-violet-700 bg-violet-50',
  in_progress: 'text-green-700 bg-green-50',
  completed: 'text-gray-600 bg-gray-100',
  cancelled: 'text-red-600 bg-red-50',
  no_show: 'text-red-700 bg-red-50',
}

export function reservationStatusLabel(status: string): string {
  return RESERVATION_STATUS_LABELS[status] ?? 'Estado no disponible'
}

export function reservationStatusClass(status: string): string {
  return RESERVATION_STATUS_CLASSES[status] ?? 'text-gray-600 bg-gray-100'
}
