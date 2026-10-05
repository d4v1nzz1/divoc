import { z } from 'zod'
import type { OrdinaryQuoteAllocation } from './ordinary-quote-allocation'

export const serviceInvoicePreviewSchema = z.object({
  mode: z.enum(['partial', 'early']).default('partial'),
  throughReservationId: z.string().uuid().optional(),
  tipPercent: z.union([z.literal(0), z.literal(10), z.literal(15), z.literal(20)]).default(0),
}).strict()
export const closeServiceInvoiceSchema = serviceInvoicePreviewSchema.extend({
  expectedVersion: z.string().regex(/^[a-f0-9]{64}$/),
  requestId: z.string().uuid(),
  reason: z.string().trim().min(3).max(1000),
  confirmDirectPayment: z.boolean().default(false),
}).strict()
export type ServiceInvoicePreviewInput = z.infer<typeof serviceInvoicePreviewSchema>
export type CloseServiceInvoiceInput = z.infer<typeof closeServiceInvoiceSchema>

export type AcceptedQuoteAllocationPreview =
  | { status: 'available'; plan: OrdinaryQuoteAllocation }
  | { status: 'unavailable'; reason: string }

/** Reference amounts from the accepted quote, never additional debt or an allocation. */
export interface QuotedGlobalConcepts {
  status: 'readable' | 'unavailable' | 'invalid'
  items: Array<{
    code: 'tolls' | 'floorFee' | 'pets' | 'additionalPurchases' | 'discount'
    amount: string | null
  }>
}

export interface ServiceInvoiceView {
  itineraryId: string
  folio: string
  quote: { id: string; folio: string; total: string; currency: string } | null
  quotedGlobalConcepts?: QuotedGlobalConcepts | null
  quoteAllocation?: AcceptedQuoteAllocationPreview | null
  version: string
  throughReservationId: string | null
  terminatedEarly: boolean
  blocks: string[]
  closeIds: string[]
  cancelIds: string[]
  directPaymentTotal: string
  totals: {
    newCharges?: string
    closed: string; selected: string; waiting: string; paid: string; outstanding: string
    unappliedAdvances: string
    invoicePayments: string
    sharedPartialInvoices: number
  }
  rows: Array<{
    id: string; folio: string; sequence: number; scheduledAt: string; status: string
    pickup: string; dropoff: string; closed: boolean; selected: boolean; cancel: boolean
    quoted: string | null; waiting: string | null; adjustment: string; tip: string
    serviceAmount: string; nightAmount: string; vat: string; total: string | null
    paid: string; outstanding: string; paymentMethod: string | null
    note: string; invoice: string; block: string | null
  }>
}
