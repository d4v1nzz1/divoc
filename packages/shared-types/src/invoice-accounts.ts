import { z } from 'zod'
import type { ItineraryView, PaymentRequestView } from './index'

export const invoiceAccountFiltersSchema = z.object({
  search: z.string().trim().max(120).default(''),
  state: z.enum(['all', 'open', 'closed']).default('all'),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
}).strict()
export type InvoiceAccountFilters = z.infer<typeof invoiceAccountFiltersSchema>
export interface InvoiceAccountSummary {
  id: string; folio: string; customer: string; quoteFolio: string; currency: string
  quoted: string; closed: string; paid: string; outstanding: string
  segmentCount: number; closedCount: number; requiredCount: number
  sharedPartialInvoices: number
}
export interface InvoiceAccountList {
  data: InvoiceAccountSummary[]; total: number; page: number; limit: number
}
export interface InvoiceAccountDetail {
  itinerary: ItineraryView
  paymentRequests: PaymentRequestView[]
  invoices: Array<{ id: string; folio: string | null; uuid: string | null; status: string; amount: string; amountPaid: string; currency: string }>
  history: Array<{ id: string; type: string; at: string; actor: string | null; reason: string | null; folio: string }>
  historyHasMore: boolean
}
