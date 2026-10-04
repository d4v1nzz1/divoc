import { z } from 'zod'

export const invoicePaymentAllocationsSchema = z.array(z.object({
  passengerChargeId: z.string().uuid(), amount: z.number().finite().min(0).max(999999999.99).multipleOf(0.01),
}).strict()).min(1).max(1000)
export const previewInvoicePaymentSchema = z.object({
  amount: z.number().finite().positive().max(999999999.99).multipleOf(0.01),
  allocations: invoicePaymentAllocationsSchema.optional(),
}).strict()
export type PreviewInvoicePayment = z.infer<typeof previewInvoicePaymentSchema>
export interface InvoicePaymentAllocationPreview {
  version: 'invoice-payment-allocation.v1'; previewHash: string; amount: string; balance: string;
  lines: Array<{ passengerChargeId: string; serviceId: string; itineraryFolio: string; reservationFolio: string;
    passengerName: string; balance: string; amount: string; remaining: string }>;
}

/** Largest remainder in integer cents; ties resolve by stable charge ID. */
export function proportionalPaymentCents(amount: number, rows: Array<{ id: string; balance: number }>): Map<string, number> {
  if (!Number.isSafeInteger(amount) || amount <= 0 || rows.some(r => !Number.isSafeInteger(r.balance) || r.balance < 0)
    || new Set(rows.map(r => r.id)).size !== rows.length) throw new Error('Invalid allocation cents')
  const total = rows.reduce((n, r) => n + BigInt(r.balance), 0n)
  if (BigInt(amount) > total) throw new Error('Payment exceeds balance')
  const parts = rows.map(r => ({ id: r.id, cents: Number(BigInt(amount) * BigInt(r.balance) / total), remainder: BigInt(amount) * BigInt(r.balance) % total }))
  let remaining = amount - parts.reduce((n, r) => n + r.cents, 0)
  for (const r of [...parts].sort((a, b) => a.remainder === b.remainder ? a.id.localeCompare(b.id) : a.remainder > b.remainder ? -1 : 1)) {
    if (remaining-- > 0) r.cents++
  }
  return new Map(parts.map(r => [r.id, r.cents]))
}
