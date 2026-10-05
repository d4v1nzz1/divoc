import { z } from 'zod'
import { allocateOrdinaryQuote, ORDINARY_QUOTE_VERSION, type AcceptedQuoteAllocationPreview } from '@divoc/shared-types'

const money = z.string().regex(/^\d+(\.\d{1,2})?$/)
const pricingSchema = z.object({
  calculationVersion: z.literal(ORDINARY_QUOTE_VERSION),
  baseTariffCost: money, tolls: money, floorFee: money, pets: money, additionalPurchases: money,
  waitingTime: money, additionalCostsSubtotal: money, serviceBaseAmount: money,
  servicePercent: money, serviceAmount: money, serviceSubtotal: money,
  nightBaseAmount: money, nightPercent: z.literal('15.00'), nightAmount: money,
  preDiscountSubtotal: money, preTaxSubtotal: money, vatPercent: money, vatAmount: money, invoiceTotal: money,
  discount: z.object({ type: z.enum(['none', 'fixed', 'percentage']), value: money, reason: z.string(), amount: money }),
})
const documentSchema = z.object({
  schemaVersion: z.literal('quote-document.v1'),
  quote: z.object({ id: z.string().min(1), folio: z.string().min(1), version: z.number().int().positive(), currency: z.literal('MXN') }),
  lines: z.array(z.object({
    sequence: z.number().int().positive(), reservationFolio: z.string().min(1),
    scheduledAt: z.string().datetime({ offset: true }), category: z.string().nullable(),
    quantity: z.literal('1'), unitPrice: money, amount: money,
    quotedWaiting: z.object({ version: z.literal('registered-waiting.v1'), amount: money.nullable() }).optional(),
  })).min(1),
  totals: z.object({ total: money, subtotal: money, discount: money, financialBreakdown: pricingSchema,
    taxes: z.array(z.object({ label: z.literal('IVA'), rate: z.string().regex(/^\d+(\.\d{1,2})?%$/), amount: money })).length(1),
  }),
})
type StoredMoney = { toString(): string }
export interface AcceptedAllocationSource {
  id: string; folio: string; version: number; status: string; currency: string
  budgetTotal: StoredMoney; snapshot: unknown
  lines: Array<{ reservationId: string | null; sequence: number; reservationFolio: string;
    scheduledAt: Date; category: string | null; budgetAmount: StoredMoney }>
}
const cents = (amount: string) => { const [n, d = ''] = amount.split('.'); return BigInt(n!) * 100n + BigInt(d.padEnd(2, '0')) }
const sameMoney = (a: string, b: string) => money.safeParse(a).success && money.safeParse(b).success && cents(a) === cents(b)

/** Quote-only reference. Never derive inputs from live rates, waiting events or reservations. */
export function previewAcceptedQuoteAllocation(source: AcceptedAllocationSource): AcceptedQuoteAllocationPreview {
  const unavailable = (reason: string): AcceptedQuoteAllocationPreview => ({ status: 'unavailable', reason })
  if (source.status !== 'accepted' || source.currency !== 'MXN') {
    return unavailable('La propuesta requiere una cotización aceptada en MXN.')
  }
  const parsed = documentSchema.safeParse(source.snapshot)
  if (!parsed.success) return unavailable('La cotización no conserva un documento y desglose ordinario compatibles para proponer el reparto.')
  const doc = parsed.data, pricing = doc.totals.financialBreakdown
  if (doc.quote.id !== source.id || doc.quote.folio !== source.folio || doc.quote.version !== source.version
    || !sameMoney(doc.totals.total, source.budgetTotal.toString()) || !sameMoney(doc.totals.total, pricing.invoiceTotal)
    || !sameMoney(doc.totals.subtotal, pricing.preDiscountSubtotal) || !sameMoney(doc.totals.discount, pricing.discount.amount)
    || !sameMoney(doc.totals.taxes[0]!.amount, pricing.vatAmount) || !sameMoney(doc.totals.taxes[0]!.rate.slice(0, -1), pricing.vatPercent)) {
    return unavailable('La identidad o los totales del documento no coinciden con la cotización aceptada.')
  }
  if (source.lines.length !== doc.lines.length || new Set(source.lines.map(row => row.sequence)).size !== source.lines.length
    || new Set(doc.lines.map(row => row.sequence)).size !== doc.lines.length
    || source.lines.some(row => !row.reservationId)) {
    return unavailable('Falta identificar todos los tramos de la cotización aceptada.')
  }
  // Legacy zero waiting is provable; positive waiting requires complete frozen evidence.
  const hasWaitingEvidence = doc.lines.some(row => row.quotedWaiting !== undefined)
  if ((hasWaitingEvidence && doc.lines.some(row => row.quotedWaiting?.amount == null))
    || (!hasWaitingEvidence && cents(pricing.waitingTime) !== 0n)) {
    return unavailable('La cotización incluye espera, pero no conserva su importe por tramo para este reparto.')
  }
  const segments = []
  for (const line of source.lines) {
    const frozen = doc.lines.find(row => row.sequence === line.sequence)
    if (!frozen || frozen.reservationFolio !== line.reservationFolio || frozen.category !== line.category
      || new Date(frozen.scheduledAt).getTime() !== line.scheduledAt.getTime()
      || !sameMoney(frozen.amount, line.budgetAmount.toString()) || !sameMoney(frozen.unitPrice, frozen.amount)) {
      return unavailable('Las líneas guardadas no coinciden con el documento aceptado; revise la cotización.')
    }
    segments.push({ id: line.reservationId!, sequence: line.sequence, amount: frozen.amount,
      category: frozen.category, scheduledAt: frozen.scheduledAt, waitingAmount: frozen.quotedWaiting?.amount ?? '0.00' })
  }
  try {
    return { status: 'available', plan: allocateOrdinaryQuote({ quoteId: source.id, currency: source.currency, pricing, segments }) }
  } catch (error) {
    if ((error as { statusCode?: number }).statusCode === 422) return unavailable((error as Error).message)
    throw error
  }
}
