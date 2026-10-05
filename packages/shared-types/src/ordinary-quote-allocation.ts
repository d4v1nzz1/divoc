import { isAfterHoursScheduled } from './business-time'
import { calculateOrdinaryQuote, ORDINARY_QUOTE_VERSION, type OrdinaryQuoteSegment } from './ordinary-quote-pricing'

export const ORDINARY_QUOTE_ALLOCATION_VERSION = 'ordinary-quote-allocation.v1' as const
const extraCodes = ['tolls', 'floorFee', 'pets', 'additionalPurchases'] as const
type ExtraCode = typeof extraCodes[number]
type Pricing = ReturnType<typeof calculateOrdinaryQuote>
export interface OrdinaryQuoteAllocationInput {
  quoteId: string
  currency: string
  pricing: Pricing
  /** All accepted lines, with their original identities, sequence, dates and waiting. */
  segments: Array<OrdinaryQuoteSegment & { id: string; sequence: number }>
  /** Evidence-backed destination of an entire concept; never inferred from free text. */
  explicitExtras?: Partial<Record<ExtraCode, string>>
}
const fail = (message: string): never => { throw Object.assign(new Error(message), { statusCode: 422 }) }
function cents(value: string): bigint {
  if (typeof value !== 'string' || !/^\d+(\.\d{1,2})?$/.test(value)) return fail('Importe inválido en la cotización aceptada')
  const [whole, fraction = ''] = value.split('.')
  return BigInt(whole!) * 100n + BigInt(fraction.padEnd(2, '0'))
}
const money = (n: bigint) => `${n / 100n}.${(n % 100n).toString().padStart(2, '0')}`
const sum = (xs: bigint[]) => xs.reduce((a, b) => a + b, 0n)
function quotas(total: bigint, weights: bigint[]) {
  const weight = sum(weights)
  if (!weight && total) return fail('No hay base para repartir el concepto cotizado')
  const shares = weights.map(w => weight ? total * w / weight : 0n)
  return { weight, shares, remainder: total - sum(shares) }
}
/** Exact legacy rule used by ordinary-quote.v2 for extras and service. */
function legacyShares(total: bigint, weights: bigint[]) {
  const { shares, remainder } = quotas(total, weights)
  if (remainder) shares[weights.map(w => w > 0n).lastIndexOf(true)]! += remainder
  return shares
}
/** New per-line concepts: largest fractional remainder, ties by accepted sequence. */
function sharesByRemainder(total: bigint, weights: bigint[]) {
  const { weight, shares, remainder } = quotas(total, weights)
  if (!remainder) return shares
  const order = weights.map((w, i) => ({ i, fraction: total * w % weight }))
    .filter(row => weights[row.i]! > 0n)
    .sort((a, b) => a.fraction === b.fraction ? a.i - b.i : a.fraction > b.fraction ? -1 : 1)
  // Fewer than N residual cents, regardless of monetary magnitude.
  for (let i = 0; i < Number(remainder); i++) shares[order[i]!.i]! += 1n
  return shares
}

/** Matrix margins preserve each concept AND the quote's aggregate extras per line. */
function generalExtraMatrix(amounts: bigint[], weights: bigint[]) {
  const columns = legacyShares(sum(amounts), weights)
  const matrix = amounts.map(amount => quotas(amount, weights).shares)
  const available = columns.map((value, j) => value - sum(matrix.map(row => row[j]!)))
  for (let i = 0; i < amounts.length; i++) {
    let remainder = amounts[i]! - sum(matrix[i]!)
    for (let j = weights.length - 1; j >= 0 && remainder > 0n; j--) {
      const take = remainder < available[j]! ? remainder : available[j]!
      matrix[i]![j]! += take
      available[j]! -= take
      remainder -= take
    }
    if (remainder) return fail('No se pudo conciliar la matriz de extras')
  }
  if (available.some(value => value !== 0n)) return fail('No se pudo conciliar la matriz de extras')
  return matrix
}

/** Pure proposal for an unchanged, accepted ordinary v2 quote. No close or payment writes. */
export function allocateOrdinaryQuote(input: OrdinaryQuoteAllocationInput) {
  const { pricing } = input
  if (!input.quoteId.trim() || input.currency !== 'MXN' || pricing.calculationVersion !== ORDINARY_QUOTE_VERSION) {
    return fail('Cotización, moneda o versión incompatible con el reparto ordinario')
  }
  const segments = [...input.segments].sort((a, b) => a.sequence - b.sequence)
  if (!segments.length || segments.some(row => !row.id.trim() || !Number.isSafeInteger(row.sequence) || row.sequence <= 0 || row.category === 'foraneo')
    || new Set(segments.map(row => row.id)).size !== segments.length || new Set(segments.map(row => row.sequence)).size !== segments.length) {
    return fail('Revise la identidad, secuencia y modalidad de los tramos cotizados')
  }
  // Reconcile all frozen amounts. The accepted discount AMOUNT is authoritative;
  // do not run its original percentage over a different base.
  const checked = calculateOrdinaryQuote({
    ...pricing, segments, discount: { type: 'fixed', value: pricing.discount.amount, reason: 'Importe aceptado' },
  })
  const fields = ['baseTariffCost', ...extraCodes, 'waitingTime', 'additionalCostsSubtotal', 'serviceBaseAmount',
    'servicePercent', 'serviceAmount', 'serviceSubtotal', 'nightBaseAmount', 'nightPercent', 'nightAmount',
    'preDiscountSubtotal', 'preTaxSubtotal', 'vatPercent', 'vatAmount', 'invoiceTotal'] as const
  if (fields.some(field => cents(pricing[field]) !== cents(checked[field]))) {
    return fail('Los importes no concilian con la cotización aceptada; revise el acuerdo')
  }
  const explicit = input.explicitExtras ?? {}
  if (Object.keys(explicit).some(key => !extraCodes.includes(key as ExtraCode))
    || Object.values(explicit).some(id => id !== undefined && !segments.some(row => row.id === id))) {
    return fail('El destino del extra no pertenece a la cotización aceptada')
  }
  const tariffs = segments.map(row => cents(row.amount))
  const waiting = segments.map(row => cents(row.waitingAmount ?? '0.00'))
  const extras = generalExtraMatrix(extraCodes.map(code => explicit[code] === undefined ? cents(pricing[code]) : 0n), tariffs)
  extraCodes.forEach((code, i) => {
    if (explicit[code] !== undefined) extras[i]![segments.findIndex(row => row.id === explicit[code])] = cents(pricing[code])
  })
  const bases = tariffs.map((fare, j) => fare + waiting[j]! + sum(extras.map(row => row[j]!)))
  const service = legacyShares(cents(pricing.serviceAmount), bases)
  const nightBases = segments.map((row, j) => isAfterHoursScheduled(new Date(row.scheduledAt)) ? bases[j]! + service[j]! : 0n)
  // An explicit destination can change the night base even when the displayed
  // final total happens to truncate to the same value. Do not silently accept it.
  if (sum(nightBases) !== cents(pricing.nightBaseAmount)) {
    return fail('El destino del extra cambia la base nocturna aceptada; revise el acuerdo')
  }
  const night = sharesByRemainder(cents(pricing.nightAmount), nightBases)
  const beforeDiscount = bases.map((base, i) => base + service[i]! + night[i]!)
  const discount = sharesByRemainder(cents(pricing.discount.amount), beforeDiscount)
  const taxable = beforeDiscount.map((base, i) => base - discount[i]!)
  if (taxable.some(value => value < 0n)) return fail('El descuento excede el subtotal del tramo')
  const vat = sharesByRemainder(cents(pricing.vatAmount), taxable)
  const rows = segments.map((row, i) => ({
    id: row.id, sequence: row.sequence, tariff: money(tariffs[i]!), waiting: money(waiting[i]!),
    extras: Object.fromEntries(extraCodes.map((code, j) => [code, money(extras[j]![i]!)])) as Record<ExtraCode, string>,
    service: money(service[i]!), night: money(night[i]!), preDiscountSubtotal: money(beforeDiscount[i]!),
    discount: money(discount[i]!), taxBase: money(taxable[i]!), vat: money(vat[i]!), total: money(taxable[i]! + vat[i]!),
  }))
  return { calculationVersion: ORDINARY_QUOTE_ALLOCATION_VERSION, quoteId: input.quoteId, currency: input.currency,
    quoteCalculationVersion: pricing.calculationVersion, total: money(cents(pricing.invoiceTotal)), rows }
}

export type OrdinaryQuoteAllocation = ReturnType<typeof allocateOrdinaryQuote>

/** Sum existing allocations only. Does not establish operational eligibility or consumption. */
export function selectOrdinaryQuoteAllocation(plan: OrdinaryQuoteAllocation, ids: string[]) {
  const selected = new Set(ids)
  if (selected.size !== ids.length || ids.some(id => !plan.rows.some(row => row.id === id))) {
    return fail('El corte contiene tramos repetidos o ajenos al reparto')
  }
  const rows = plan.rows.filter(row => selected.has(row.id))
  return { rows, total: money(sum(rows.map(row => cents(row.total)))) }
}
