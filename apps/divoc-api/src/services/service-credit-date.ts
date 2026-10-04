import { serviceCreditDate, SERVICE_CREDIT_DATE_VERSION, serviceCreditAgreementSchema } from '@divoc/shared-types'

export function creditTermsAtClose(completedAt: Date | null | undefined, creditDays: number, applicable: boolean, storedAgreement?: unknown, currentClientId?: string | null) {
  if (!applicable) return { scheduledCollectionAt: null }
  const agreement = storedAgreement == null ? null : serviceCreditAgreementSchema.safeParse(storedAgreement)
  if (agreement && !agreement.success) throw Object.assign(new Error('Las condiciones de crédito guardadas requieren revisión.'), { statusCode: 409 })
  const agreedDueAt = agreement?.data?.agreedDueAt
  if (agreedDueAt && agreement?.data?.clientId !== currentClientId) {
    throw Object.assign(new Error('El cliente cambió después del acuerdo. Confirme la fecha pactada con el cliente vigente.'), { statusCode: 409 })
  }
  const dueAt = serviceCreditDate({ completedAt, creditDays, agreedDueAt })
  if (!dueAt) throw Object.assign(new Error('Fecha de cobro por definir: registre evidencia de la finalización real del tramo antes del cierre a crédito.'), { statusCode: 422 })
  return {
    scheduledCollectionAt: dueAt,
    creditTermsAtClose: {
      version: SERVICE_CREDIT_DATE_VERSION,
      basis: agreedDueAt ? 'agreement' as const : 'completedAt' as const,
      completedAt: completedAt?.toISOString() ?? null,
      creditDays,
      dueAt: dueAt.toISOString(),
      timeZone: 'America/Ciudad_Juarez',
      ...(agreement?.data ? { agreement: agreement.data } : {}),
    },
  }
}
