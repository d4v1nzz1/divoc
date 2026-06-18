import type {
  PatrimonialPriority,
  PatrimonialRecord,
  PatrimonialStatus,
  PatrimonialType,
} from '@/types'

export const ACTIVE_PATRIMONIAL_STATUSES: PatrimonialStatus[] = [
  'scheduled',
  'in_maintenance',
  'in_cleaning',
  'in_review',
  'ready_for_release',
]

export const PATRIMONIAL_TYPES: PatrimonialType[] = [
  'preventive_maintenance',
  'corrective_maintenance',
  'interior_cleaning',
  'exterior_cleaning',
  'full_wash',
  'detailing',
  'mechanical_review',
  'verification',
  'other',
]

export const PATRIMONIAL_TYPE_LABELS: Record<PatrimonialType, string> = {
  preventive_maintenance: 'Mantenimiento preventivo',
  corrective_maintenance: 'Mantenimiento correctivo',
  interior_cleaning: 'Limpieza interior',
  exterior_cleaning: 'Limpieza exterior',
  full_wash: 'Lavado completo',
  detailing: 'Detallado',
  mechanical_review: 'Revisión mecánica',
  verification: 'Verificación',
  other: 'Otro',
}

export const PATRIMONIAL_STATUS_LABELS: Record<PatrimonialStatus, string> = {
  scheduled: 'Programado',
  in_maintenance: 'En mantenimiento',
  in_cleaning: 'En limpieza',
  in_review: 'En revisión',
  ready_for_release: 'Listo para liberar',
  released: 'Liberado',
  cancelled: 'Cancelado',
}

export const PATRIMONIAL_PRIORITY_LABELS: Record<PatrimonialPriority, string> = {
  low: 'Baja',
  medium: 'Media',
  high: 'Alta',
  urgent: 'Urgente',
}

export const PATRIMONIAL_STATUS_CLASSES: Record<PatrimonialStatus, string> = {
  scheduled: 'bg-blue-100 text-blue-800',
  in_maintenance: 'bg-amber-100 text-amber-800',
  in_cleaning: 'bg-sky-100 text-sky-800',
  in_review: 'bg-violet-100 text-violet-800',
  ready_for_release: 'bg-emerald-100 text-emerald-800',
  released: 'bg-slate-100 text-slate-600',
  cancelled: 'bg-red-100 text-red-700',
}

export const PATRIMONIAL_PRIORITY_CLASSES: Record<PatrimonialPriority, string> = {
  low: 'text-slate-500',
  medium: 'text-blue-600',
  high: 'text-amber-600',
  urgent: 'text-red-600',
}

export function isPatrimonialOverdue(
  record: PatrimonialRecord,
  now = new Date(),
): boolean {
  if (!record.estimatedEndAt || record.status === 'ready_for_release') return false

  const estimatedDay = new Date(record.estimatedEndAt)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const endDay = new Date(
    estimatedDay.getFullYear(),
    estimatedDay.getMonth(),
    estimatedDay.getDate(),
  )

  return endDay < today && ACTIVE_PATRIMONIAL_STATUSES.includes(record.status)
}

export function patrimonialRecordUrl(vehicleId: string): string {
  return `/divoc-patrimonial?vehicleId=${encodeURIComponent(vehicleId)}`
}
