import { z } from 'zod'

export const foraneoPricingSchema = z.object({
  distanceKm: z.number().finite().positive().max(100000).multipleOf(0.01),
  ratePerKm: z.number().finite().positive().max(100000).multipleOf(0.01),
  concepts: z.array(z.object({
    description: z.string().trim().min(1).max(200),
    amount: z.number().finite().min(0).max(999999.99).multipleOf(0.01),
  }).strict()).max(40),
}).strict()

export const saveForaneoPricingSchema = z.object({
  phase: z.enum(['quote', 'final']),
  pricing: foraneoPricingSchema,
  reason: z.string().trim().min(3).max(500).optional(),
}).strict().refine(data => data.phase !== 'final' || Boolean(data.reason), {
  path: ['reason'], message: 'Capture el motivo o confirmación del importe definitivo',
})

export type ForaneoPricingInput = z.infer<typeof foraneoPricingSchema>
export type SaveForaneoPricingPayload = z.infer<typeof saveForaneoPricingSchema>
export interface ForaneoPricingView extends ForaneoPricingInput {
  distanceAmount: string
  conceptsTotal: string
  subtotal: string
  updatedAt: string
  updatedById: string
  reason?: string
  /** Frozen COT adjustments allocated to this tramo; distance/concepts stay separate. */
  settlement?: {
    tolls: number; floorFee: number; pets: number; additionalPurchases: number
    servicePercent: number; vatPercent: number
    discount: { type: 'none' | 'percentage' | 'fixed'; value: number; reason: string }
  }
  chargeSubtotal?: string
  closeBreakdown?: { discountAmount: string; serviceAmount: string; vatAmount: string; total: string }
}

export function readForaneoPricing(value: unknown): ForaneoPricingView | null {
  if (!value || typeof value !== 'object') return null
  const candidate = value as ForaneoPricingView
  return typeof candidate.subtotal === 'string' && Array.isArray(candidate.concepts)
    && typeof candidate.distanceKm === 'number' && typeof candidate.ratePerKm === 'number'
    ? candidate : null
}
