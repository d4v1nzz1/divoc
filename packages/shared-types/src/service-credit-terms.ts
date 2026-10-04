import { z } from 'zod'

export const serviceCreditAgreementSchema = z.object({
  version: z.literal('service-credit-agreement.v1'),
  agreedDueAt: z.string().datetime().nullable(),
  clientId: z.string().uuid().nullable(),
  reason: z.string().trim().min(5).max(500),
  reference: z.string().trim().min(3).max(250),
  recordedAt: z.string().datetime(),
  recordedById: z.string().uuid(),
}).strict()
export type ServiceCreditAgreement = z.infer<typeof serviceCreditAgreementSchema>

const evidence = {
  expectedUpdatedAt: z.string().datetime(),
  reason: z.string().trim().min(5).max(500),
  reference: z.string().trim().min(3).max(250),
}
export const updateServiceCreditTermsSchema = z.discriminatedUnion('kind', [
  z.object({ ...evidence, kind: z.literal('agreement'), agreedDueAt: z.string().datetime().nullable() }).strict(),
  z.object({ ...evidence, kind: z.literal('completion_evidence'), completedAt: z.string().datetime(), confirmed: z.literal(true) }).strict(),
])
export type UpdateServiceCreditTerms = z.infer<typeof updateServiceCreditTermsSchema>
