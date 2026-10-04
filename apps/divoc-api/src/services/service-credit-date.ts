import { serviceCreditDate, SERVICE_CREDIT_DATE_VERSION } from '@divoc/shared-types'

export function creditTermsAtClose(completedAt: Date | null | undefined, creditDays: number, applicable: boolean) {
  if (!applicable) return { scheduledCollectionAt: null }
  const dueAt = serviceCreditDate({ completedAt, creditDays })
  if (!dueAt) throw Object.assign(new Error('Fecha de cobro por definir: registre evidencia de la finalización real del tramo antes del cierre a crédito.'), { statusCode: 422 })
  return {
    scheduledCollectionAt: dueAt,
    creditTermsAtClose: {
      version: SERVICE_CREDIT_DATE_VERSION,
      basis: 'completedAt' as const,
      completedAt: completedAt!.toISOString(),
      creditDays,
      dueAt: dueAt.toISOString(),
      timeZone: 'America/Ciudad_Juarez',
    },
  }
}
