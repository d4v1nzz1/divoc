import {
  addBusinessDateDays,
  businessDateKey,
  getBusinessDateTimeParts,
} from '@divoc/shared-types'
import type { SegmentWithEstimate } from '@divoc/ui'
import type { ClientRepeatTemplate } from '@/types'

export function repeatDraft(
  template: ClientRepeatTemplate,
  startDate: string,
): SegmentWithEstimate[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || startDate < businessDateKey())
    throw new Error('Seleccione una fecha vigente para el nuevo servicio.')
  const firstDate = template.segments
    .map((segment) => businessDateKey(segment.scheduledAt))
    .sort()[0]
  if (!firstDate)
    throw new Error('El servicio no contiene tramos para repetir.')
  return template.segments.map((segment, index) => {
    const original = businessDateKey(segment.scheduledAt)
    const offset = Math.round(
      (Date.parse(`${original}T12:00:00Z`) -
        Date.parse(`${firstDate}T12:00:00Z`)) /
        86400000,
    )
    const time = getBusinessDateTimeParts(segment.scheduledAt)
    return {
      localId: `repeat-${segment.id}-${index}`,
      date: addBusinessDateDays(startDate, offset),
      time: `${String(time.hour).padStart(2, '0')}:${String(time.minute).padStart(2, '0')}`,
      pickup: segment.pickup,
      dropoff: segment.dropoff,
      passengerKeys: segment.passengerKeys,
      luggage: segment.luggage,
      category: segment.category ?? '',
      vehicleClass: segment.vehicleClass ?? '',
      dispositionHours:
        segment.dispositionHours === 8 || segment.dispositionHours === 12
          ? segment.dispositionHours
          : '',
      waitingHours: segment.waitingHours ?? 0,
      notes: '',
      estimatedAmount: null,
    }
  })
}
