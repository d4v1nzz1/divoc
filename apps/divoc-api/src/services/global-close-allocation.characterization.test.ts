import { describe, expect, it } from 'vitest'
import { Prisma } from '@divoc/db'
import { businessDateTimeToInstant, calculateOrdinaryQuote, type OrdinaryQuoteInput } from '@divoc/shared-types'
import { calculateServiceFinancials } from './financial-calculation'

const time = (clock = '12:00') => businessDateTimeToInstant('2030-01-10', clock).toISOString()
const quoteInput = (amounts: string[], servicePercent = '0'): OrdinaryQuoteInput => ({
  baseTariffCost: amounts.reduce((sum, amount) => sum.add(amount), new Prisma.Decimal(0)).toFixed(2),
  tolls: '0', floorFee: '0', pets: '0', additionalPurchases: '0', waitingTime: '0',
  servicePercent, vatPercent: '16', discount: { type: 'none', value: '0', reason: '' },
  segments: amounts.map(amount => ({ amount, scheduledAt: time(), category: 'local' })),
})
const close = (fare: string, service = false, clock = '12:00') => calculateServiceFinancials({
  subtotalBeforeTip: new Prisma.Decimal(fare), tip: new Prisma.Decimal(0),
  contractType: service ? 'service_included' : 'without_service', vatRate: 'standard_16',
  scheduledAt: new Date(time(clock)),
})

// Characterizes existing gaps. These are not acceptance tests for a new allocation policy.
describe('B4.2 current quote/close allocation boundaries', () => {
  it('cannot represent an after-surcharge discount as a fare adjustment', () => {
    const input = quoteInput(['1000.00'], '10')
    input.segments[0]!.scheduledAt = time('02:00')
    input.discount = { type: 'fixed', value: '100.00', reason: 'Accepted agreement' }
    const quote = calculateOrdinaryQuote(input)
    const adjustedClose = close('900.00', true, '02:00')
    expect(quote).toMatchObject({ serviceAmount: '100.00', nightAmount: '165.00',
      discount: { amount: '100.00' }, preTaxSubtotal: '1165.00', vatAmount: '186.40', invoiceTotal: '1351.40' })
    expect(adjustedClose.total.toFixed(2)).toBe('1320.66')
    expect(new Prisma.Decimal(quote.invoiceTotal).sub(adjustedClose.total).toFixed(2)).toBe('30.74')
  })

  it('truncating service and VAT per close does not conserve the global quoted total', () => {
    const quote = calculateOrdinaryQuote(quoteInput(['0.05', '0.05'], '10'))
    expect(quote).toMatchObject({ serviceAmount: '0.01', vatAmount: '0.01', invoiceTotal: '0.12' })
    expect(close('0.05', true).total.add(close('0.05', true).total).toFixed(2)).toBe('0.10')
  })

  it('VAT alone can differ even without global extras, discounts or service', () => {
    const quote = calculateOrdinaryQuote(quoteInput(['0.04', '0.04']))
    expect(quote).toMatchObject({ vatAmount: '0.01', invoiceTotal: '0.09' })
    expect(close('0.04').total.add(close('0.04').total).toFixed(2)).toBe('0.08')
  })

  it('allocating each extra separately can change the quoted night base', () => {
    const input = quoteInput(['0.06', '0.06'])
    input.segments[0]!.scheduledAt = time('02:00')
    input.tolls = '0.01'
    input.floorFee = '0.01'
    // Existing quote allocates the aggregate 0.02 as 0.01/0.01.
    expect(calculateOrdinaryQuote(input)).toMatchObject({
      nightBaseAmount: '0.07', nightAmount: '0.01', invoiceTotal: '0.17',
    })
    // Applying its last-positive residual rule to each 0.01 separately would
    // put both extras on the day leg instead: 0.00/0.02, changing night and VAT.
    const independentNight = calculateOrdinaryQuote({ ...quoteInput(['0.06']),
      segments: [{ amount: '0.06', scheduledAt: time('02:00'), category: 'local' }] })
    const independentDay = calculateOrdinaryQuote({ ...quoteInput(['0.06']), tolls: '0.01', floorFee: '0.01' })
    expect(independentNight.nightAmount).toBe('0.00')
    expect(new Prisma.Decimal(independentNight.invoiceTotal).add(independentDay.invoiceTotal).toFixed(2)).toBe('0.15')
  })
})
