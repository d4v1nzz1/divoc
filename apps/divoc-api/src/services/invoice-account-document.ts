import { Prisma } from '@divoc/db'
import type { InvoiceAccountDetail } from '@divoc/shared-types'

/** Read-only indicator for the entire document, never an account-level debt. */
export function invoiceAccountCollectionStatus(invoice: {
  documentType: string; purpose: string; status: string; dueAt: Date | null
  amount: Prisma.Decimal; amountPaid: Prisma.Decimal
}, now: Date): InvoiceAccountDetail['invoices'][number]['collectionStatus'] {
  if (invoice.status === 'cancelled') return 'cancelled'
  if (invoice.status === 'draft') return 'draft'
  if (invoice.documentType !== 'invoice' || !['standard', 'final'].includes(invoice.purpose)) return 'other'
  if (!['emitted', 'overdue', 'paid'].includes(invoice.status)) return 'other'
  if (invoice.amountPaid.gte(invoice.amount)) return 'paid'
  // An inconsistent "paid" document requires review in its existing editor.
  if (invoice.status === 'paid') return 'other'
  if (!invoice.dueAt) return 'undated'
  return invoice.dueAt < now ? 'overdue' : 'pending'
}
