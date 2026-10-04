import { describe, expect, it } from 'vitest'
import { advanceBasisPaymentTerms, buildQuoteAdvanceBasis, readQuoteAdvanceBasis } from './quote-advance-basis'

const line = (sequence: number, paymentType = 'prepaid_50', budgetAmount = '1000.00') => ({ sequence, paymentType, budgetAmount })
describe('versioned quoted-total advances', () => {
  it.each([['prepaid_50', '580.00'], ['prepaid_100', '1160.00']])('uses tax-inclusive total for %s', (type, expected) => {
    expect(buildQuoteAdvanceBasis('1160.00', [line(1, type)]).lines[0]).toMatchObject({ baseAmount: '1160.00', requiredAmount: expected })
  })
  it('includes agreed service/extras without recalculating quote taxes', () => {
    expect(buildQuoteAdvanceBasis('1531.20', [line(1)]).lines[0]?.requiredAmount).toBe('765.60')
  })
  it('preserves cents across three equal legs and truncates the global 50%', () => {
    const result = buildQuoteAdvanceBasis('100.01', [line(3), line(1), line(2)])
    expect(result.lines.map(row => row.baseAmount)).toEqual(['33.33', '33.33', '33.35'])
    expect(result.lines.map(row => row.requiredAmount)).toEqual(['16.66', '16.66', '16.68'])
    expect(readQuoteAdvanceBasis({ advancePaymentBasis: result })).toEqual(result)
  })
  it('does not require a credit leg to prepay and preserves separate 50/100 groups', () => {
    const result = buildQuoteAdvanceBasis('3480.00', [line(1), line(2, 'prepaid_100'), line(3, 'cxc')])
    expect(result.lines.map(row => row.requiredAmount)).toEqual(['580.00', '1160.00', '0.00'])
  })
  it('assigns no money or residual to a zero-weight leg', () => {
    const result = buildQuoteAdvanceBasis('1160.01', [line(1), line(2, 'prepaid_50', '0.00')])
    expect(result.lines[1]).toMatchObject({ baseAmount: '0.00', requiredAmount: '0.00' })
    expect(result.lines[0]?.requiredAmount).toBe('580.00')
  })
  it('allows a zero quote without inventing a receipt', () => {
    expect(buildQuoteAdvanceBasis('0.00', [line(1)]).lines[0]?.requiredAmount).toBe('0.00')
  })
  it('never assigns a cent remainder greater than the last small leg gross amount', () => {
    const result = buildQuoteAdvanceBasis('1.00', Array.from({ length: 100 }, (_, i) => line(i + 1, 'prepaid_50', '0.01')))
    expect(result.lines.filter(row => row.requiredAmount === '0.01')).toHaveLength(50)
    expect(result.lines.every(row => ['0.00', '0.01'].includes(row.requiredAmount))).toBe(true)
    expect(readQuoteAdvanceBasis({ advancePaymentBasis: result })).toEqual(result)
  })
  it('keeps large cent amounts exact', () => {
    const result = buildQuoteAdvanceBasis('9999999999.99', [line(1), line(2)])
    expect(result.lines.map(row => row.baseAmount)).toEqual(['4999999999.99', '5000000000.00'])
    expect(result.lines.map(row => row.requiredAmount)).toEqual(['2499999999.99', '2500000000.00'])
  })
  it('has no invented allocation when positive total has no positive weight', () => {
    expect(() => buildQuoteAdvanceBasis('10.00', [line(1, 'prepaid_50', '0.00')])).toThrow(/base del anticipo/)
  })
  it('preserves the legacy path only when the marker is absent', () => {
    expect(readQuoteAdvanceBasis({ totals: { total: '1160.00' } })).toBeNull()
    expect(() => readQuoteAdvanceBasis({ advancePaymentBasis: null })).toThrow()
    expect(() => readQuoteAdvanceBasis({ advancePaymentBasis: { version: 'future' } })).toThrow()
  })
  it('rejects duplicated sequences, negative values and invalid frozen totals', () => {
    expect(() => buildQuoteAdvanceBasis('1160.00', [line(1), line(1)])).toThrow()
    expect(() => buildQuoteAdvanceBasis('-1.00', [line(1)])).toThrow()
    const basis = buildQuoteAdvanceBasis('1160.00', [line(1)])
    basis.lines[0]!.requiredAmount = '500.00'
    expect(() => readQuoteAdvanceBasis({ advancePaymentBasis: basis })).toThrow()
  })
  it('makes the frozen prepayment and later extras visible in the quotation terms', () => {
    const terms = advanceBasisPaymentTerms(buildQuoteAdvanceBasis('1160.00', [line(1)]))
    expect(terms).toContain('50% de 1160.00 MXN; pago anticipado 580.00 MXN')
    expect(terms).toContain('extras posteriores se cobran aparte')
  })
})
