import { Prisma } from '@divoc/db'
import { isAfterHoursScheduled } from '@divoc/shared-types'

export const toCents = (amount: string | Prisma.Decimal) => new Prisma.Decimal(amount).mul(100).toNumber()
export const fromCents = (amount: number) => new Prisma.Decimal(amount).div(100).toFixed(2)

/** Hamilton allocation. Input order is a stable reservation-id order. */
export function apportion(total: number, weights: number[]): number[] {
  if (!Number.isSafeInteger(total) || total < 0 || !weights.length || weights.some(w => !Number.isSafeInteger(w) || w < 0)) throw new Error('Invalid allocation')
  const sum = weights.reduce((a, b) => a + b, 0)
  if (sum === 0) {
    if (total === 0) return weights.map(() => 0)
    throw new Error('Passengers required')
  }
  const denominator = BigInt(sum)
  const shares = weights.map((w, index) => {
    const product = BigInt(total) * BigInt(w)
    return { index, value: Number(product / denominator), remainder: product % denominator }
  })
  let remaining = total - shares.reduce((s, r) => s + r.value, 0)
  for (const row of [...shares].sort((a, b) => a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1)) {
    if (remaining-- > 0) row.value++
  }
  return shares.map(r => r.value)
}

/** The approved amount is tax-inclusive. Decompose it once, then allocate;
 * never run per-reservation tariffs or add taxes to that approved total. */
export function inclusiveFinancials(total: string, vatRate: 'standard_16' | 'reduced_8', contract: string, scheduledAt: Date) {
  const gross = new Prisma.Decimal(total)
  const vatFactor = vatRate === 'reduced_8' ? '1.08' : '1.16'
  const servicePercent = contract === 'service_included' ? '10' : '0'
  const nightPercent = isAfterHoursScheduled(scheduledAt) ? '15' : '0'
  const taxBase = gross.div(vatFactor).toDecimalPlaces(2)
  const beforeNight = taxBase.div(new Prisma.Decimal(1).add(new Prisma.Decimal(nightPercent).div(100))).toDecimalPlaces(2)
  const base = beforeNight.div(new Prisma.Decimal(1).add(new Prisma.Decimal(servicePercent).div(100))).toDecimalPlaces(2)
  return {
    total: gross.toFixed(2), fare: base.toFixed(2), tip: '0.00', baseAmount: base.toFixed(2),
    serviceAmount: beforeNight.sub(base).toFixed(2), nightAmount: taxBase.sub(beforeNight).toFixed(2),
    taxBase: taxBase.toFixed(2), vatAmount: gross.sub(taxBase).toFixed(2), servicePercent, nightPercent,
  }
}
export function allocateFinancials(financials: ReturnType<typeof inclusiveFinancials>, weights: number[]) {
  const totals = apportion(toCents(financials.total), weights)
  const remaining = [...totals]
  const fields = ['baseAmount', 'serviceAmount', 'nightAmount'] as const
  const result = totals.map(total => ({ ...financials, total: fromCents(total) }))
  for (const field of fields) {
    const shares = apportion(toCents(financials[field]), remaining)
    shares.forEach((share, i) => { result[i]![field] = fromCents(share); remaining[i]! -= share })
  }
  result.forEach((row, i) => {
    row.fare = row.baseAmount
    row.vatAmount = fromCents(remaining[i]!)
    row.taxBase = fromCents(totals[i]! - remaining[i]!)
  })
  return result
}
