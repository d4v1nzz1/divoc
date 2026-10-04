import { z } from 'zod'
import type { ItineraryView, PaymentRequestView } from './index'
import type { ServiceInvoiceView } from './service-invoice'

const accountDate = z.string().refine(value => value === '' || (/^\d{4}-\d{2}-\d{2}$/.test(value)
  && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value), 'Fecha inválida')
export const invoiceAccountFiltersSchema = z.object({
  search: z.string().trim().max(120).default(''),
  clientId: z.union([z.string().uuid(), z.literal('all'), z.literal('unlinked')]).default('all'),
  from: accountDate.default(''),
  to: accountDate.default(''),
  sort: z.enum(['newest', 'oldest']).default('newest'),
  view: z.enum(['all', 'operation', 'closing', 'collection', 'unbilled', 'reconciliation']).default('all'),
  state: z.enum(['all', 'open', 'closed']).default('all'),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
}).strict().refine(value => !value.from || !value.to || value.from <= value.to, { message: 'Desde debe ser anterior o igual a Hasta', path: ['to'] })
export type InvoiceAccountFilters = z.input<typeof invoiceAccountFiltersSchema>
export type InvoiceAccountFilterValues = z.output<typeof invoiceAccountFiltersSchema>
export type InvoiceAccountView = InvoiceAccountFilterValues['view']
export const invoiceAccountCostFiltersSchema = z.object({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
}).strict()
export interface InvoiceAccountCosts {
  data: Array<{ id: string; segments: Array<{ id: string; folio: string; status: string }>; vehiclePlate: string;
    filledAt: string; liters: string; amount: string; shared: boolean; needsReview: boolean }>
  page: number; limit: number; total: number
  summary: { amount: string; currency: 'MXN'; totalSegments: number; linkedSegments: number; sharedRecords: number; reviewRecords: number; exclusiveRecords: number }
}
export interface InvoiceAccountClient { id: string; name: string; commercialName: string | null }
export interface InvoiceAccountSummary {
  id: string; folio: string; customer: string; quoteFolio: string | null; currency: string
  clientId: string | null; openedAt: string | null
  openedAtSource: 'quote_acceptance' | 'financial_close'
  inOperation: boolean; pendingClosure: number; unappliedAdvances: string
  needsCollection: boolean; needsReconciliation: boolean
  unbilledCloses: number
  quoted: string | null; closed: string; paid: string; outstanding: string
  segmentCount: number; closedCount: number; requiredCount: number
  sharedPartialInvoices: number
}
export interface InvoiceAccountList {
  data: InvoiceAccountSummary[]; total: number; page: number; limit: number
  viewCounts: Record<InvoiceAccountView, number>
  summary: Array<{ currency: string; closed: string; paid: string; outstanding: string; unappliedAdvances: string }>
}
export interface InvoiceAccountDetail {
  /** Returned with the account snapshot. Optional for older API consumers. */
  overview?: ServiceInvoiceView
  itinerary: ItineraryView
  paymentRequests: PaymentRequestView[]
  unbilledCollections: ServiceCollectionView[]
  invoices: Array<{
    id: string; folio: string | null; uuid: string | null; status: string
    documentType: string; purpose: string; issuedAt: string; dueAt: string | null
    amount: string; amountPaid: string; currency: string
    collectionStatus: 'draft' | 'cancelled' | 'paid' | 'overdue' | 'pending' | 'undated' | 'other'
    coverage: {
      billingScope: string; subjectPassengerName: string | null
      recipientName: string | null; responsibleName: string | null
      otherAccountCount: number; accountLineAmount: string | null
      segments: Array<{ id: string; folio: string }>; noteFolios: string[]
      passengerChargeIds?: string[]
    }
  }>
  history: Array<{ id: string; type: string; at: string; actor: string | null; reason: string | null; folio: string }>
  historyHasMore: boolean
}

export interface ServiceCollectionView {
  id: string; serviceId: string; itineraryId: string; folio: string; client: string
  total: string; scheduledCollectionAt: string | null
  collectionStatus: 'overdue' | 'pending' | 'undated'
}
