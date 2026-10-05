import { describe, expect, it } from 'vitest'
import {
  allocateOrdinaryQuote, selectOrdinaryQuoteAllocation, calculateOrdinaryQuote,
  businessDateTimeToInstant, type OrdinaryQuoteInput, type OrdinaryQuoteAllocationInput,
} from '@divoc/shared-types'

const time = (clock = '12:00') => businessDateTimeToInstant('2030-01-10', clock).toISOString()
const cents = (s: string) => { const [n, d = ''] = s.split('.'); return BigInt(n!) * 100n + BigInt(d.padEnd(2, '0')) }
const money = (n: bigint) => `${n / 100n}.${(n % 100n).toString().padStart(2, '0')}`
const sum = (values: string[]) => money(values.reduce((a, b) => a + cents(b), 0n))
function fixture(amounts = ['1000.00', '2000.00'], overrides: Partial<OrdinaryQuoteInput> = {}): OrdinaryQuoteAllocationInput {
  const quoteInput: OrdinaryQuoteInput = { baseTariffCost: sum(amounts), tolls: '0', floorFee: '0', pets: '0', additionalPurchases: '0',
    waitingTime: '0', servicePercent: '0', vatPercent: '16', discount: { type: 'none', value: '0', reason: '' },
    segments: amounts.map(amount => ({ amount, scheduledAt: time(), category: 'local' })), ...overrides }
  return { quoteId: 'accepted-quote', currency: 'MXN', pricing: calculateOrdinaryQuote(quoteInput),
    segments: quoteInput.segments.map((row, i) => ({ ...row, id: `line-${i + 1}`, sequence: i + 1 })) }
}

describe('ordinary quote allocation proposal, G01/G02', () => {
  it('matches the confirmed example and partial/early cuts consume only their assigned rows', () => {
    const input = fixture(undefined, { tolls: '300', servicePercent: '10', discount: { type: 'fixed', value: '363', reason: 'Acuerdo' } })
    const original = structuredClone(input)
    const plan = allocateOrdinaryQuote(input)
    expect(plan.rows[0]).toMatchObject({ extras: { tolls: '100.00' }, service: '110.00', discount: '121.00', taxBase: '1089.00', vat: '174.24', total: '1263.24' })
    expect(plan.rows[1]).toMatchObject({ extras: { tolls: '200.00' }, service: '220.00', discount: '242.00', taxBase: '2178.00', vat: '348.48', total: '2526.48' })
    expect(plan.total).toBe('3789.72')
    expect(selectOrdinaryQuoteAllocation(plan, ['line-1']).total).toBe('1263.24')
    expect(selectOrdinaryQuoteAllocation(plan, ['line-2']).total).toBe('2526.48')
    expect(selectOrdinaryQuoteAllocation(plan, []).total).toBe('0.00')
    expect(input).toEqual(original)
    expect(() => allocateOrdinaryQuote({ ...input, segments: input.segments.slice(0, 1) })).toThrow('tarifas')
  })

  it('keeps both concept totals and the aggregate night-sensitive extra shares', () => {
    const input = fixture(['0.06', '0.06'], { tolls: '0.01', floorFee: '0.01', segments: [
      { amount: '0.06', scheduledAt: time('02:00') }, { amount: '0.06', scheduledAt: time() },
    ] })
    const plan = allocateOrdinaryQuote(input)
    expect(plan.rows[0]).toMatchObject({ extras: { tolls: '0.00', floorFee: '0.01' }, night: '0.01', total: '0.09' })
    expect(plan.rows[1]).toMatchObject({ extras: { tolls: '0.01', floorFee: '0.00' }, night: '0.00', total: '0.08' })
    expect(sum(plan.rows.map(row => row.total))).toBe('0.17')
  })

  it('preserves service and VAT residuals instead of independently truncating each close', () => {
    const plan = allocateOrdinaryQuote(fixture(['0.05', '0.05'], { servicePercent: '10' }))
    expect(plan.rows.map(row => row.service)).toEqual(['0.00', '0.01'])
    expect(plan.rows.map(row => row.vat)).toEqual(['0.00', '0.01'])
    expect(sum(plan.rows.map(row => row.total))).toBe('0.12')
    const vatOnly = allocateOrdinaryQuote(fixture(['0.04', '0.04']))
    expect(vatOnly.rows.map(row => row.vat)).toEqual(['0.01', '0.00'])
    expect(vatOnly.total).toBe('0.09')
  })

  it('never places a discount residual beyond a line subtotal', () => {
    const plan = allocateOrdinaryQuote(fixture(['0.01', '0.01', '0.01'], { discount: { type: 'fixed', value: '0.02', reason: 'Acuerdo' } }))
    expect(plan.rows.map(row => row.discount)).toEqual(['0.01', '0.01', '0.00'])
    expect(plan.rows.map(row => row.taxBase)).toEqual(['0.00', '0.00', '0.01'])
    const full = allocateOrdinaryQuote(fixture(['0.01', '0.01'], { discount: { type: 'percentage', value: '100', reason: 'Acuerdo' } }))
    expect(full.rows.map(row => row.total)).toEqual(['0.00', '0.00'])
  })

  it('uses the accepted absolute discount and rejects later extras without a reconciled quote', () => {
    const input = fixture(undefined, { discount: { type: 'percentage', value: '10', reason: 'Acuerdo' } })
    expect(sum(allocateOrdinaryQuote(input).rows.map(row => row.discount))).toBe('300.00')
    // Metadata is not a request to reapply a percentage; the accepted amount and totals govern this projection.
    expect(allocateOrdinaryQuote({ ...input, pricing: { ...input.pricing, discount: { ...input.pricing.discount, value: '99' } } })).toEqual(allocateOrdinaryQuote(input))
    expect(() => allocateOrdinaryQuote({ ...input, pricing: { ...input.pricing, tolls: '500.00' } })).toThrow('no concilian')
  })

  it('deducts the discount after service/night without changing their accepted bases', () => {
    const input = fixture(['1000'], { servicePercent: '10', discount: { type: 'fixed', value: '100', reason: 'Acuerdo' },
      segments: [{ amount: '1000', scheduledAt: time('02:00') }] })
    expect(allocateOrdinaryQuote(input).rows[0]).toMatchObject({ service: '100.00', night: '165.00',
      discount: '100.00', taxBase: '1165.00', vat: '186.40', total: '1351.40' })
  })

  it('honors explicit whole-concept destinations when the accepted financial bases still reconcile', () => {
    const input = fixture(undefined, { tolls: '300', floorFee: '30', servicePercent: '10' })
    input.explicitExtras = { tolls: 'line-1' }
    const plan = allocateOrdinaryQuote(input)
    expect(plan.rows.map(row => row.extras.tolls)).toEqual(['300.00', '0.00'])
    expect(plan.rows.map(row => row.extras.floorFee)).toEqual(['10.00', '20.00'])
    expect(sum(plan.rows.map(row => row.total))).toBe(input.pricing.invoiceTotal)
    expect(allocateOrdinaryQuote({ ...input, explicitExtras: { ...input.explicitExtras, pets: undefined } })).toEqual(plan)
  })

  it('requires agreement review when an explicit destination changes the accepted night base', () => {
    const input = fixture(['100', '100'], { tolls: '10', segments: [
      { amount: '100', scheduledAt: time('02:00') }, { amount: '100', scheduledAt: time() },
    ] })
    expect(() => allocateOrdinaryQuote({ ...input, explicitExtras: { tolls: 'line-1' } })).toThrow('base nocturna')
    expect(() => allocateOrdinaryQuote({ ...input, explicitExtras: { tolls: 'other' } })).toThrow('destino')
  })

  it('preserves zero weights, zero totals and exact high-value cents', () => {
    const empty = allocateOrdinaryQuote(fixture(['0', '0']))
    expect(empty.rows.map(row => row.total)).toEqual(['0.00', '0.00'])
    const input = fixture(['0', '9999999999.99'], { tolls: '0.01', servicePercent: '10' })
    const plan = allocateOrdinaryQuote(input)
    expect(plan.rows[0]!.total).toBe('0.00')
    expect(plan.rows[1]!.total).toBe(input.pricing.invoiceTotal)
  })

  it('ties use accepted sequence regardless of caller array order', () => {
    const input = fixture(['0.04', '0.04'])
    expect(allocateOrdinaryQuote({ ...input, segments: [...input.segments].reverse() })).toEqual(allocateOrdinaryQuote(input))
  })

  it('rejects duplicate/missing identity, incompatible versions/modalities and invalid amounts', () => {
    const input = fixture()
    for (const segments of [[], [input.segments[0]!, input.segments[0]!], input.segments.map(row => ({ ...row, sequence: 1 })),
      input.segments.map(row => ({ ...row, category: 'foraneo' })), input.segments.map(row => ({ ...row, id: '' }))]) {
      expect(() => allocateOrdinaryQuote({ ...input, segments })).toThrow()
    }
    expect(() => allocateOrdinaryQuote({ ...input, currency: 'USD' })).toThrow('incompatible')
    expect(() => allocateOrdinaryQuote({ ...input, pricing: { ...input.pricing, calculationVersion: 'future' as never } })).toThrow('incompatible')
    expect(() => allocateOrdinaryQuote({ ...input, pricing: { ...input.pricing, vatAmount: '0.001' } })).toThrow('Importe inválido')
    expect(() => allocateOrdinaryQuote({ ...input, segments: input.segments.map(row => ({ ...row, scheduledAt: '' })) })).toThrow('horario')
    const plan = allocateOrdinaryQuote(input)
    expect(() => selectOrdinaryQuoteAllocation(plan, ['line-1', 'line-1'])).toThrow('repetidos')
    expect(() => selectOrdinaryQuoteAllocation(plan, ['foreign'])).toThrow('ajenos')
  })

  it('conserves every concept and arbitrary cut partitions across 240 deterministic combinations', () => {
    let seed = 271828
    const random = (limit: number) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor(seed / 4294967296 * limit) }
    for (let scenario = 0; scenario < 240; scenario++) {
      const amounts = Array.from({ length: 1 + random(8) }, () => money(BigInt(random(10001))))
      if (sum(amounts) === '0.00') amounts[0] = '0.01'
      const segments = amounts.map(amount => ({ amount, waitingAmount: money(BigInt(random(301))), scheduledAt: time(random(2) ? '02:00' : '12:00') }))
      const input = fixture(amounts, { segments, waitingTime: sum(segments.map(row => row.waitingAmount)),
        tolls: money(BigInt(random(301))), floorFee: money(BigInt(random(301))), pets: money(BigInt(random(301))), additionalPurchases: money(BigInt(random(301))),
        servicePercent: random(2) ? '10' : '0', vatPercent: random(2) ? '16' : '8', discount: { type: 'percentage', value: String(random(101)), reason: 'Acuerdo' } })
      const plan = allocateOrdinaryQuote(input)
      for (const code of ['tolls', 'floorFee', 'pets', 'additionalPurchases'] as const) expect(sum(plan.rows.map(row => row.extras[code]))).toBe(money(cents(input.pricing[code])))
      // Independent column oracle: each general-extra column must equal the
      // existing quote's combined proportional share, including its final residue.
      const allExtras = ['tolls', 'floorFee', 'pets', 'additionalPurchases'].reduce((n, code) => n + cents(input.pricing[code as 'tolls']), 0n)
      const base = cents(input.pricing.baseTariffCost)
      const columns = amounts.map(amount => allExtras * cents(amount) / base)
      const lastPositive = amounts.map(amount => cents(amount) > 0n).lastIndexOf(true)
      columns[lastPositive]! += allExtras - columns.reduce((n, amount) => n + amount, 0n)
      expect(plan.rows.map(row => sum(Object.values(row.extras)))).toEqual(columns.map(money))
      for (const [rowKey, quoteKey] of [['service','serviceAmount'], ['night','nightAmount'], ['preDiscountSubtotal','preDiscountSubtotal'], ['taxBase','preTaxSubtotal'], ['vat','vatAmount'], ['total','invoiceTotal']] as const) {
        expect(sum(plan.rows.map(row => row[rowKey]))).toBe(input.pricing[quoteKey])
      }
      expect(sum(plan.rows.map(row => row.discount))).toBe(input.pricing.discount.amount)
      for (const row of plan.rows) {
        expect(cents(row.discount) <= cents(row.preDiscountSubtotal)).toBe(true)
        expect(sum([row.taxBase, row.vat])).toBe(row.total)
        expect(cents(row.preDiscountSubtotal) - cents(row.discount)).toBe(cents(row.taxBase))
      }
      const first = plan.rows.filter((_, i) => i % 2 === 0).map(row => row.id)
      const second = plan.rows.filter((_, i) => i % 2 !== 0).map(row => row.id)
      expect(sum([selectOrdinaryQuoteAllocation(plan, first).total, selectOrdinaryQuoteAllocation(plan, second).total])).toBe(plan.total)
      expect(allocateOrdinaryQuote({ ...input, segments: [...input.segments].reverse() })).toEqual(plan)
    }
  })
})
