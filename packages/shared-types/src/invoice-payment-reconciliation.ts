import { z } from 'zod'
import { invoicePaymentAllocationsSchema, type InvoicePaymentAllocationPreview } from './invoice-payment-allocation'

const receipts = z.array(z.object({
  applicationId: z.string().uuid(), allocations: invoicePaymentAllocationsSchema,
}).strict()).min(1).max(1000)
export const previewInvoiceReconciliationSchema = z.object({ receipts: receipts.optional() }).strict()
export const confirmInvoiceReconciliationSchema = z.object({
  idempotencyKey: z.string().uuid(), previewHash: z.string().regex(/^[a-f0-9]{64}$/),
  reason: z.string().trim().min(10).max(1000), receipts,
}).strict()
export type PreviewInvoiceReconciliation = z.infer<typeof previewInvoiceReconciliationSchema>
export type ConfirmInvoiceReconciliation = z.infer<typeof confirmInvoiceReconciliationSchema>
export interface InvoiceReconciliationPreview {
  version: 'invoice-payment-reconciliation.v1'; previewHash: string;
  amount: string; invoiceBalance: string;
  receipts: Array<{
    applicationId: string; paymentId: string; amount: string; receivedAt: string; method: string; reference: string | null;
    previousEstimate: Array<{ serviceId: string; reservationFolio: string; amount: string }>;
    lines: InvoicePaymentAllocationPreview['lines'];
  }>;
}
export interface InvoiceReconciliationResult {
  id: string; actorName: string; reason: string; createdAt: string; preview: InvoiceReconciliationPreview;
}
