import { z } from 'zod'

export const updateServiceScheduleSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('scheduled'),
    scheduledAt: z.string().datetime(),
    scheduledEndAt: z.string().datetime().nullable().optional(),
    expectedUpdatedAt: z.string().datetime(),
    reason: z.string().trim().min(3).max(500),
    reference: z.string().trim().max(250).optional(),
  }).strict(),
  z.object({
    kind: z.literal('actual'),
    actualServiceAt: z.string().datetime(),
    expectedUpdatedAt: z.string().datetime(),
    reason: z.string().trim().min(3).max(500),
    reference: z.string().trim().max(250).optional(),
  }).strict(),
])
export type UpdateServiceSchedulePayload = z.infer<typeof updateServiceScheduleSchema>
