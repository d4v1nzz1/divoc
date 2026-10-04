import { z } from 'zod'

export const QUOTE_ADVANCE_BASIS_VERSION = 'quoted-total.v1' as const
const amount = z.string().regex(/^\d+\.\d{2}$/)
const basisSchema = z.object({
  version: z.literal(QUOTE_ADVANCE_BASIS_VERSION),
  currency: z.literal('MXN'),
  total: amount,
  lines: z.array(z.object({
    sequence: z.number().int().positive(),
    percentage: z.union([z.literal(50), z.literal(100)]).nullable(),
    baseAmount: amount,
    requiredAmount: amount,
  }).strict()).min(1),
}).strict()
export type QuoteAdvanceBasis = z.infer<typeof basisSchema>

/** The existing request ledger only accepts positive amounts. Reject before
 * publishing instead of creating a zero-value receipt or failing a DB constraint. */
export function assertQuoteAdvanceRequestsPositive(basis: QuoteAdvanceBasis): void {
  if (basis.lines.some(line => line.percentage !== null && line.requiredAmount === '0.00')) {
    throw Object.assign(new Error('El anticipo de cada tramo debe ser mayor a cero; revise el esquema de pago de los tramos bonificados o de importe menor a un centavo'), { statusCode: 422 })
  }
}

function fail(): never {
  throw Object.assign(new Error('La base del anticipo cotizado no es válida; revise la versión de la cotización'), { statusCode: 422 })
}
function cents(value: string): bigint {
  if (!/^\d+\.\d{2}$/.test(value)) return fail()
  return BigInt(value.replace('.', ''))
}
function money(value: bigint): string { return `${value / 100n}.${(value % 100n).toString().padStart(2, '0')}` }
function distribute(total: bigint, weights: bigint[], capToWeights = false): bigint[] {
  const sum = weights.reduce((a, b) => a + b, 0n)
  if (sum === 0n) { if (total !== 0n) return fail(); return weights.map(() => 0n) }
  const parts = weights.map(weight => total * weight / sum)
  let remaining = total - parts.reduce((a, b) => a + b, 0n)
  for (let i = weights.length - 1; i >= 0 && remaining > 0n; i--) {
    if (weights[i] === 0n) continue
    const capacity = capToWeights ? weights[i]! - parts[i]! : remaining
    const extra = remaining < capacity ? remaining : capacity
    parts[i] = parts[i]! + extra
    remaining -= extra
  }
  if (remaining !== 0n) return fail()
  return parts
}

/** Allocate the accepted gross quote once. Percentage groups retain their exact
 * truncated request total; the last positive line receives each cent remainder. */
export function buildQuoteAdvanceBasis(total: string, input: Array<{ sequence: number; budgetAmount: string; paymentType: string }>): QuoteAdvanceBasis {
  const sorted = [...input].sort((a, b) => a.sequence - b.sequence)
  if (!sorted.length || new Set(sorted.map(line => line.sequence)).size !== sorted.length) return fail()
  const bases = distribute(cents(total), sorted.map(line => cents(line.budgetAmount)))
  const lines = sorted.map((line, index) => ({ sequence: line.sequence,
    percentage: line.paymentType === 'prepaid_50' ? 50 as const : line.paymentType === 'prepaid_100' ? 100 as const : null,
    baseAmount: money(bases[index]!), requiredAmount: '0.00',
  }))
  for (const percentage of [50, 100] as const) {
    const group = lines.filter(line => line.percentage === percentage)
    const weights = group.map(line => cents(line.baseAmount))
    const required = weights.reduce((a, b) => a + b, 0n) * BigInt(percentage) / 100n
    const allocations = distribute(required, weights, true)
    group.forEach((line, i) => { line.requiredAmount = money(allocations[i]!) })
  }
  return basisSchema.parse({ version: QUOTE_ADVANCE_BASIS_VERSION, currency: 'MXN', total, lines })
}

/** Missing marker means historical pricing. A present but invalid/unknown marker
 * must never silently fall back to a lower legacy request. */
export function readQuoteAdvanceBasis(snapshot: unknown): QuoteAdvanceBasis | null {
  if (!snapshot || typeof snapshot !== 'object' || !('advancePaymentBasis' in snapshot)) return null
  const result = basisSchema.safeParse(snapshot.advancePaymentBasis)
  if (!result.success) return fail()
  const basis = result.data
  if (new Set(basis.lines.map(line => line.sequence)).size !== basis.lines.length) return fail()
  if (basis.lines.reduce((sum, line) => sum + cents(line.baseAmount), 0n) !== cents(basis.total)) return fail()
  for (const percentage of [50, 100, null] as const) {
    const group = basis.lines.filter(line => line.percentage === percentage)
    const bases = group.reduce((sum, line) => sum + cents(line.baseAmount), 0n)
    const required = group.reduce((sum, line) => sum + cents(line.requiredAmount), 0n)
    if (required !== bases * BigInt(percentage ?? 0) / 100n) return fail()
    if (group.some(line => cents(line.requiredAmount) > cents(line.baseAmount))) return fail()
  }
  return basis
}

export function advanceBasisPaymentTerms(basis: QuoteAdvanceBasis): string | null {
  const lines = basis.lines.filter(line => line.percentage !== null)
  if (!lines.length) return null
  return ['El pago anticipado se calcula sobre el total cotizado con IVA y cargos acordados. Los extras posteriores se cobran aparte.',
    ...lines.map(line => `Tramo ${line.sequence}: ${line.percentage}% de ${line.baseAmount} MXN; pago anticipado ${line.requiredAmount} MXN.`),
  ].join('\n')
}
