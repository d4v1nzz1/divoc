import { describe, expect, it } from 'vitest'
import { calculateOrdinaryQuote, businessDateTimeToInstant } from '@divoc/shared-types'
import { previewAcceptedQuoteAllocation as preview, type AcceptedAllocationSource } from './accepted-quote-allocation'

const at = businessDateTimeToInstant('2030-01-10', '12:00').toISOString()
function fixture(waiting = '0.00') {
  const pricing = calculateOrdinaryQuote({ baseTariffCost: '3000', tolls: '300', floorFee: '0', pets: '0', additionalPurchases: '0',
    waitingTime: waiting, servicePercent: '10', vatPercent: '16', discount: { type: 'fixed', value: '363', reason: 'Acuerdo' },
    segments: [{ amount: '1000', waitingAmount: waiting, scheduledAt: at }, { amount: '2000', scheduledAt: at }] })
  const snapshot = { schemaVersion: 'quote-document.v1', quote: { id: 'quote', folio: 'COT-1', version: 1, currency: 'MXN' },
    lines: ['1000.00', '2000.00'].map((amount, i) => ({ sequence: i + 1, reservationFolio: `RSV-${i + 1}`,
      scheduledAt: at, category: 'local', quantity: '1', unitPrice: amount, amount })),
    totals: { total: pricing.invoiceTotal, subtotal: pricing.preDiscountSubtotal, discount: pricing.discount.amount, financialBreakdown: pricing,
      taxes: [{ label: 'IVA', rate: '16.00%', amount: pricing.vatAmount }] } }
  const source: AcceptedAllocationSource = { ...snapshot.quote, status: 'accepted', budgetTotal: pricing.invoiceTotal, snapshot,
    lines: snapshot.lines.map((row, i) => ({ ...row, reservationId: `id-${i + 1}`, scheduledAt: new Date(at), budgetAmount: row.amount })) }
  return { source, snapshot }
}
describe('accepted quote allocation snapshot adapter', () => {
  it('uses the full accepted document, stable identities and accepted sequence', () => {
    const { source } = fixture()
    const result = preview(source)
    expect(result.status).toBe('available')
    if (result.status !== 'available') throw new Error(result.reason)
    expect(result.plan.total).toBe('3789.72')
    expect(result.plan.rows.map(row => [row.id, row.total])).toEqual([['id-1', '1263.24'], ['id-2', '2526.48']])
    expect(preview({ ...source, lines: [...source.lines].reverse() })).toEqual(result)
  })
  it.each(['published', 'cancelled'])('does not treat a %s quote as accepted', status => {
    expect(preview({ ...fixture().source, status }).status).toBe('unavailable')
  })
  it('rejects legacy/incomplete documents without inventing amounts', () => {
    const { source } = fixture()
    for (const snapshot of [{}, null, { totals: { financialBreakdown: {} } }]) expect(preview({ ...source, snapshot }).status).toBe('unavailable')
    expect(preview({ ...source, currency: 'USD' }).status).toBe('unavailable')
  })
  it('does not infer positive waiting by dividing hours or looking up live rates', () => {
    expect(preview(fixture('200.00').source)).toMatchObject({ status: 'unavailable', reason: expect.stringContaining('espera') })
  })
  it('uses complete frozen waiting evidence and reconciles it with the quoted total', () => {
    const { source, snapshot } = fixture('200.00')
    const lines = snapshot.lines.map((row, i) => ({ ...row, quotedWaiting: { version: 'registered-waiting.v1', amount: i === 0 ? '200.00' : '0.00' } }))
    source.snapshot = { ...snapshot, lines }
    const result = preview(source)
    expect(result.status).toBe('available')
    if (result.status !== 'available') throw new Error(result.reason)
    expect(result.plan.rows.map(row => row.waiting)).toEqual(['200.00', '0.00'])
    expect(result.plan.total).toBe(snapshot.totals.total)
    lines[0]!.quotedWaiting.amount = '199.99'
    expect(preview(source).status).toBe('unavailable')
  })
  it('rejects missing, unknown or null waiting evidence even if the quoted aggregate is zero', () => {
    for (const quotedWaiting of [undefined, { version: 'future', amount: '0.00' }, { version: 'registered-waiting.v1', amount: null }]) {
      const { source, snapshot } = fixture()
      source.snapshot = { ...snapshot, lines: snapshot.lines.map((row, i) => ({ ...row,
        quotedWaiting: i === 0 ? { version: 'registered-waiting.v1', amount: '0.00' } : quotedWaiting })) }
      expect(preview(source).status).toBe('unavailable')
    }
  })
  it('rejects mismatched document identity, totals and monetary breakdown', () => {
    for (const change of ['identity', 'total', 'discount', 'breakdown', 'taxes'] as const) {
      const { source, snapshot } = fixture()
      if (change === 'identity') snapshot.quote.id = 'foreign'
      if (change === 'total') snapshot.totals.total = '1.00'
      if (change === 'discount') snapshot.totals.discount = '1.00'
      if (change === 'breakdown') snapshot.totals.financialBreakdown.serviceAmount = '1.00'
      if (change === 'taxes') snapshot.totals.taxes[0]!.amount = '1.00'
      expect(preview(source).status).toBe('unavailable')
    }
  })
  it('requires all lines, bound reservation IDs and unique original sequences', () => {
    const { source } = fixture()
    for (const lines of [source.lines.slice(0, 1), source.lines.map(row => ({ ...row, reservationId: null })),
      source.lines.map(row => ({ ...row, sequence: 1 })), source.lines.map(row => ({ ...row, reservationId: 'same' }))]) {
      expect(preview({ ...source, lines }).status).toBe('unavailable')
    }
  })
  it('reconciles immutable document rows against quote lines rather than trusting only sums', () => {
    for (const change of ['amount', 'date', 'category', 'folio', 'sequence'] as const) {
      const { source } = fixture(), row = source.lines[0]!
      if (change === 'amount') row.budgetAmount = '999.99'
      if (change === 'date') row.scheduledAt = new Date('2031-01-01T00:00:00Z')
      if (change === 'category') row.category = 'foraneo'
      if (change === 'folio') row.reservationFolio = 'foreign'
      if (change === 'sequence') row.sequence = 3
      expect(preview(source).status).toBe('unavailable')
    }
  })
  it('rejects foraneo, unknown calculation versions and invalid decimal precision', () => {
    const { source, snapshot } = fixture()
    snapshot.lines[0]!.category = source.lines[0]!.category = 'foraneo'
    expect(preview(source).status).toBe('unavailable')
    snapshot.totals.financialBreakdown.calculationVersion = 'future' as never
    expect(preview(source).status).toBe('unavailable')
    const next = fixture(); next.snapshot.totals.financialBreakdown.tolls = '1.001'
    expect(preview(next.source).status).toBe('unavailable')
  })
})
