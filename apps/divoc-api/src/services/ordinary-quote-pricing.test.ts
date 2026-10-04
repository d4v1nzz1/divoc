import { describe, expect, it } from 'vitest'
import { Prisma } from '@divoc/db'
import { businessDateTimeToInstant, calculateOrdinaryQuote, ORDINARY_QUOTE_VERSION, type OrdinaryQuoteInput } from '@divoc/shared-types'
import { calculateQuotePricing, getQuoteCalculationVersion } from './quote-pricing.service'
import { calculateServiceFinancials } from './financial-calculation'

const time = (clock: string) => businessDateTimeToInstant('2030-01-10', clock).toISOString()
const input = (clock = '12:00'): OrdinaryQuoteInput => ({
  baseTariffCost: '1000.00', tolls: '0', floorFee: '0', pets: '0', additionalPurchases: '0',
  servicePercent: '10', waitingTime: '200.00', vatPercent: '16', discount: { type: 'none', value: '0', reason: '' },
  segments: [{ amount: '1000.00', scheduledAt: time(clock), waitingAmount: '200.00', category: 'local' }],
})
describe('ordinary quote v2, D12/D13', () => {
  it('includes waiting in service, agrees with ordinary close without changing tip policy', () => {
    const quote = calculateOrdinaryQuote(input())
    expect(quote).toMatchObject({ serviceAmount: '120.00', serviceBaseAmount: '1200.00', vatAmount: '211.20', invoiceTotal: '1531.20' })
    const close = calculateServiceFinancials({ subtotalBeforeTip: new Prisma.Decimal(1200), tip: new Prisma.Decimal(0),
      contractType: 'service_included', vatRate: 'standard_16', scheduledAt: new Date(time('12:00')) })
    expect(close.total.toFixed(2)).toBe(quote.invoiceTotal)
  })
  it('applies night to fare + extras + waiting + service, then discounts and VAT', () => {
    const quote = calculateOrdinaryQuote({ ...input('02:00'), discount: { type: 'percentage', value: '10', reason: 'Acuerdo' } })
    expect(quote).toMatchObject({ nightBaseAmount: '1320.00', nightAmount: '198.00', preDiscountSubtotal: '1518.00',
      discount: { amount: '151.80' }, preTaxSubtotal: '1366.20', vatAmount: '218.59', invoiceTotal: '1584.79' })
    const close = calculateServiceFinancials({ subtotalBeforeTip: new Prisma.Decimal(1200), tip: new Prisma.Decimal(0),
      contractType: 'service_included', vatRate: 'standard_16', scheduledAt: new Date(time('02:00')) })
    expect(close.total.toFixed(2)).toBe(calculateOrdinaryQuote(input('02:00')).invoiceTotal)
  })
  it.each([['23:59', '0.00'], ['00:00', '198.00'], ['04:59', '198.00'], ['05:00', '0.00']])('respects the Juarez boundary at %s', (clock, expected) => {
    expect(calculateOrdinaryQuote(input(clock)).nightAmount).toBe(expected)
  })
  it('does not apply night surcharge to a foraneo', () => {
    const data = input('02:00'); data.segments[0]!.category = 'foraneo'
    expect(calculateOrdinaryQuote(data).nightAmount).toBe('0.00')
  })
  it('allocates global extras and service while assigning waiting to its actual leg', () => {
    const data = { ...input(), baseTariffCost: '2000', tolls: '200', segments: [
      { amount: '1000', scheduledAt: time('12:00') },
      { amount: '1000', scheduledAt: time('02:00'), waitingAmount: '200' },
    ] }
    expect(calculateOrdinaryQuote(data)).toMatchObject({ serviceAmount: '240.00', nightBaseAmount: '1430.00', nightAmount: '214.50', invoiceTotal: '3311.22' })
  })
  it('keeps legacy pricing at 1508 and explicitly versioned pricing at 1531.20', () => {
    const stored = { servicePercent: 10, waitingTime: 200, tolls: 0, floorFee: 0, pets: 0, additionalPurchases: 0, vatPercent: 16, updatedAt: 'test', updatedByName: 'test' }
    expect(calculateQuotePricing(new Prisma.Decimal(1000), stored).invoiceTotal).toBe('1508.00')
    expect(calculateQuotePricing(new Prisma.Decimal(1000), { ...stored, calculationVersion: ORDINARY_QUOTE_VERSION }, input().segments).invoiceTotal).toBe('1531.20')
    expect(() => getQuoteCalculationVersion({ ...stored, calculationVersion: 'future' })).toThrow('Versión')
  })
  it('rejects mismatched bases, unassigned waiting and invalid dates', () => {
    expect(() => calculateOrdinaryQuote({ ...input(), baseTariffCost: '1001' })).toThrow('tarifas')
    expect(() => calculateOrdinaryQuote({ ...input(), waitingTime: '201' })).toThrow('espera')
    const data = input(); data.segments[0]!.scheduledAt = ''
    expect(() => calculateOrdinaryQuote(data)).toThrow('horario')
  })
  it('supports fixed discounts and exact high-value cents without binary rounding', () => {
    const data = input(); data.discount = { type: 'fixed', value: '1320', reason: 'Bonificación' }
    expect(calculateOrdinaryQuote(data).invoiceTotal).toBe('0.00')
    data.baseTariffCost = data.segments[0]!.amount = '9999999999.99'
    data.waitingTime = data.segments[0]!.waitingAmount = '0.00'
    data.discount = { type: 'none', value: '0', reason: '' }
    expect(calculateOrdinaryQuote(data)).toMatchObject({ serviceAmount: '999999999.99', invoiceTotal: '12759999999.97' })
  })
})
