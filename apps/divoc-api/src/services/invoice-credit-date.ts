import { businessDateKey, commonCollectionDate, SERVICE_CREDIT_DATE_VERSION } from '@divoc/shared-types'

export function invoiceCreditTerms(dueAt: string, reason: string | undefined,
  services: Array<{ id: string; scheduledCollectionAt?: Date | null }>) {
  const rows = [...new Map(services.map(service => [service.id, service])).values()]
  const commonDate = commonCollectionDate(rows.map(row => row.scheduledCollectionAt))
  const due = new Date(dueAt)
  if (Number.isNaN(due.getTime())) throw Object.assign(new Error('Defina la fecha de vencimiento del documento.'), { statusCode: 422 })
  const changed = commonDate !== businessDateKey(due)
  if (changed && (!reason || reason.trim().length < 5)) {
    throw Object.assign(new Error('Indique el motivo o acuerdo de la fecha del documento: los cargos tienen otro vencimiento, fechas distintas o una fecha por definir.'), { statusCode: 422 })
  }
  return {
    version: SERVICE_CREDIT_DATE_VERSION,
    dueAt: due.toISOString(),
    reason: reason?.trim() ?? null,
    basis: changed ? 'document_agreement' : 'stored_service_dates',
    serviceDates: rows.map(row => ({ serviceId: row.id, dueAt: row.scheduledCollectionAt?.toISOString() ?? null })),
  }
}
