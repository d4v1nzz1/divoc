import { isAfterHoursScheduled } from './business-time'

export const ORDINARY_QUOTE_VERSION = 'ordinary-quote.v2' as const
export interface OrdinaryQuoteSegment {
  amount: string
  scheduledAt: string
  category?: string | null
  waitingAmount?: string
}
export interface OrdinaryQuoteInput {
  baseTariffCost: string
  tolls: string; floorFee: string; pets: string; additionalPurchases: string
  waitingTime: string
  servicePercent: string
  vatPercent: string
  discount: { type: 'none' | 'fixed' | 'percentage'; value: string; reason: string }
  segments: OrdinaryQuoteSegment[]
}
function fail(message: string): never { throw Object.assign(new Error(message), { statusCode: 422 }) }
function cents(value: string): bigint {
  if (!/^\d+(\.\d{1,2})?$/.test(value)) return fail('Importe inválido; use hasta dos decimales')
  const [whole, fraction = ''] = value.split('.')
  return BigInt(whole!) * 100n + BigInt(fraction.padEnd(2, '0'))
}
const money = (value: bigint) => `${value / 100n}.${(value % 100n).toString().padStart(2, '0')}`
const sum = (values: bigint[]) => values.reduce((a, b) => a + b, 0n)
function allocate(total: bigint, weights: bigint[]): bigint[] {
  const weight = sum(weights)
  if (!weight) {
    if (total) return fail('Capture tarifas para distribuir los cargos acordados')
    return weights.map(() => 0n)
  }
  const result = weights.map(value => total * value / weight)
  const last = weights.map(value => value > 0n).lastIndexOf(true)
  result[last] = result[last]! + total - sum(result)
  return result
}

/** New quote pricing only. No tip policy, legacy prices or closed services are changed. */
export function calculateOrdinaryQuote(input: OrdinaryQuoteInput) {
  const base = cents(input.baseTariffCost)
  const extras = sum([input.tolls, input.floorFee, input.pets, input.additionalPurchases].map(cents))
  const waiting = cents(input.waitingTime)
  const serviceRate = cents(input.servicePercent)
  const vatRate = cents(input.vatPercent)
  if (![0n, 1000n].includes(serviceRate) || ![800n, 1600n].includes(vatRate)) return fail('Porcentaje de servicio o IVA inválido')
  const weights = input.segments.map(row => cents(row.amount))
  if (sum(weights) !== base || !input.segments.length) return fail('Las tarifas de los tramos no coinciden con la cotización')
  const waits = input.segments.map(row => cents(row.waitingAmount ?? '0.00'))
  if (sum(waits) !== waiting) return fail('La espera registrada no coincide con los tramos')
  const extraShares = allocate(extras, weights)
  const segmentBases = weights.map((value, i) => value + extraShares[i]! + waits[i]!)
  const serviceBase = base + extras + waiting
  const serviceAmount = serviceBase * serviceRate / 10000n
  const serviceShares = allocate(serviceAmount, segmentBases)
  const nightBase = sum(input.segments.map((row, i) => {
    const date = new Date(row.scheduledAt)
    if (!Number.isFinite(date.getTime())) return fail('Capture un horario válido para cada tramo')
    return row.category !== 'foraneo' && isAfterHoursScheduled(date) ? segmentBases[i]! + serviceShares[i]! : 0n
  }))
  const nightAmount = nightBase * 15n / 100n
  const beforeDiscount = serviceBase + serviceAmount + nightAmount
  const discountValue = cents(input.discount.value)
  if ((input.discount.type === 'percentage' && discountValue > 10000n)
    || (input.discount.type === 'none' && discountValue !== 0n)
    || (input.discount.type !== 'none' && !input.discount.reason.trim())) return fail('Descuento inválido: revise el tipo, valor y motivo')
  const discountAmount = input.discount.type === 'percentage' ? beforeDiscount * discountValue / 10000n : discountValue
  if (discountAmount > beforeDiscount) return fail('El descuento no puede exceder el subtotal antes del descuento')
  const preTax = beforeDiscount - discountAmount
  const vat = preTax * vatRate / 10000n
  return {
    calculationVersion: ORDINARY_QUOTE_VERSION,
    baseTariffCost: money(base), tolls: money(cents(input.tolls)), floorFee: money(cents(input.floorFee)),
    pets: money(cents(input.pets)), additionalPurchases: money(cents(input.additionalPurchases)),
    additionalCostsSubtotal: money(base + extras), waitingTime: money(waiting),
    serviceBaseAmount: money(serviceBase), servicePercent: money(serviceRate), serviceAmount: money(serviceAmount),
    serviceSubtotal: money(base + extras + serviceAmount),
    nightBaseAmount: money(nightBase), nightPercent: '15.00', nightAmount: money(nightAmount),
    preDiscountSubtotal: money(beforeDiscount), discount: { ...input.discount, value: money(discountValue), amount: money(discountAmount) },
    preTaxSubtotal: money(preTax), vatPercent: money(vatRate), vatAmount: money(vat), invoiceTotal: money(preTax + vat),
  }
}
