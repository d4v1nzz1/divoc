import { buildTariffIndex, estimateSegmentFare, type TariffRateLike } from './estimate'
import type { SegmentDraft } from './types'

export interface SegmentIssue {
  id: string
  segmentId: string
  field: 'time' | 'pickup' | 'dropoff' | 'passengers' | 'vehicleClass' | 'category' | 'dispositionHours' | 'tariff'
  message: string
}

/** The same diagnosis is used for live assistance and the save guard. */
export function diagnoseSegments(
  segments: SegmentDraft[], passengerKeys: string[],
  tariff?: { rateGroupId: string | null; rates: TariffRateLike[] },
): SegmentIssue[] {
  const passengers = new Set(passengerKeys)
  const index = tariff?.rateGroupId ? buildTariffIndex(tariff.rateGroupId, tariff.rates) : null
  return segments.flatMap(segment => {
    const issues: SegmentIssue[] = []
    const add = (field: SegmentIssue['field'], message: string) => issues.push({
      id: `${segment.localId}:${field}`, segmentId: segment.localId, field, message,
    })
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(segment.time)) add('time', 'Indique una hora válida.')
    if (!segment.pickup.trim()) add('pickup', 'Complete el origen.')
    if (!segment.dropoff.trim()) add('dropoff', 'Complete el destino.')
    if (!segment.passengerKeys.length) add('passengers', 'Asigne al menos un pasajero.')
    else if (segment.passengerKeys.some(key => !passengers.has(key))) add('passengers', 'Reasigne los pasajeros retirados del servicio.')
    if (!segment.vehicleClass) add('vehicleClass', 'Seleccione el tipo de vehículo.')
    if (!segment.category) add('category', 'Seleccione la categoría del servicio.')
    if (segment.category === 'disposicion' && ![8, 12].includes(Number(segment.dispositionHours))) {
      add('dispositionHours', 'Seleccione la duración de disposición: 8 o 12 horas.')
    }
    // Foráneo is budgeted separately. Missing prerequisites must not create a false tariff error.
    if (segment.category && segment.category !== 'foraneo' && segment.vehicleClass
      && !issues.some(issue => issue.field === 'dispositionHours')) {
      if (!tariff?.rateGroupId) add('tariff', 'Seleccione el CORP del servicio.')
      else {
        const estimate = estimateSegmentFare(segment, tariff.rateGroupId, index)
        if (estimate == null || !Number.isFinite(estimate) || estimate < 0) {
          add('tariff', 'El CORP seleccionado no tiene una tarifa válida para esta categoría y vehículo. Revise el CORP o solicite la tarifa a Administración.')
        }
      }
    }
    return issues
  })
}
