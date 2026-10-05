import type { QuotedGlobalConcepts } from '@divoc/shared-types'

const record = (value: unknown): Record<string, unknown> | undefined =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined
function money(value: unknown): string | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null
  const text = String(value)
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null
  const [whole, fraction = ''] = text.split('.')
  return `${BigInt(whole!)}.${fraction.padEnd(2, '0')}`
}

/** Reads frozen amounts only. Missing breakdowns do not certify zero global concepts. */
export function readQuotedGlobalConcepts(snapshot: unknown): QuotedGlobalConcepts {
  const totals = record(record(snapshot)?.totals)
  const raw = totals?.financialBreakdown
  const breakdown = record(raw)
  const result: QuotedGlobalConcepts = {
    status: breakdown ? 'readable' : raw == null ? 'unavailable' : 'invalid', items: [],
  }
  const add = (code: QuotedGlobalConcepts['items'][number]['code'], value: unknown) => {
    const amount = money(value)
    if (amount === null) result.status = 'invalid'
    if (amount !== '0.00') result.items.push({ code, amount })
  }
  for (const code of ['tolls', 'floorFee', 'pets', 'additionalPurchases'] as const) {
    if (breakdown?.[code] != null) add(code, breakdown[code])
  }
  const rawDiscount = breakdown?.discount
  const discount = record(rawDiscount)
  if (rawDiscount != null) {
    // A percentage/value without its accepted amount must not be recalculated here.
    const amount = money(discount?.amount)
    const aggregate = totals?.discount == null ? amount : money(totals.discount)
    add('discount', amount !== null && aggregate === amount ? amount : null)
  } else if (totals?.discount != null) {
    // Older documents can still contain an explicit global discount outside the breakdown.
    add('discount', totals.discount)
  }
  return result
}
