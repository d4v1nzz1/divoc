import { describe, expect, it } from 'vitest'
import { Prisma } from '@divoc/db'
import { quoteDiscountSchema, updateQuotePricingSchema } from '@divoc/shared-types'
import {
  calculateQuotePricing,
  resolveQuoteContractTerms,
  resolveQuotePricing,
  resolveRegisteredWaitingTime,
} from './quote-pricing.service'

const stored = {
  servicePercent: 10,
  tolls: 125.50,
  floorFee: 80,
  pets: 50,
  additionalPurchases: 44.25,
  waitingTime: 300,
  vatPercent: 16,
  updatedAt: '2026-09-13T18:00:00.000Z',
  updatedByName: 'Operaciones',
}

describe('quote pricing structure', () => {
  it.each([8, 16])('applies equivalent percentage and fixed discounts before %s%% VAT', (vatPercent) => {
    const input = { ...stored, vatPercent }
    const percentage = calculateQuotePricing(new Prisma.Decimal(1000), {
      ...input, discount: { type: 'percentage', value: 10, reason: 'Convenio comercial' },
    })
    const fixed = calculateQuotePricing(new Prisma.Decimal(1000), {
      ...input, discount: { type: 'fixed', value: 172.97, reason: 'Convenio comercial' },
    })
    expect(percentage).toMatchObject({
      serviceAmount: '129.97', waitingTime: '300.00', preDiscountSubtotal: '1729.72',
      discount: { type: 'percentage', value: '10.00', amount: '172.97', reason: 'Convenio comercial' },
      preTaxSubtotal: '1556.75', vatAmount: vatPercent === 8 ? '124.54' : '249.08',
      invoiceTotal: vatPercent === 8 ? '1681.29' : '1805.83',
    })
    expect(fixed.preTaxSubtotal).toBe(percentage.preTaxSubtotal)
    expect(fixed.invoiceTotal).toBe(percentage.invoiceTotal)
  })

  it.each([
    { type: 'percentage' as const, value: 100, reason: 'Cortesía' },
    { type: 'fixed' as const, value: 1729.72, reason: 'Cortesía' },
  ])('allows a full discount with $type', (discount) => {
    expect(calculateQuotePricing(new Prisma.Decimal(1000), { ...stored, discount })).toMatchObject({
      preTaxSubtotal: '0.00', vatAmount: '0.00', invoiceTotal: '0.00',
    })
  })

  it('rejects a fixed discount exceeding the available subtotal', () => {
    expect(() => calculateQuotePricing(new Prisma.Decimal(1000), {
      ...stored, discount: { type: 'fixed', value: 1729.73, reason: 'Convenio' },
    })).toThrow('El descuento no puede exceder')
  })

  it('keeps legacy pricing and an explicit zero discount equivalent', () => {
    const legacy = calculateQuotePricing(new Prisma.Decimal(1000), stored)
    expect(legacy.discount).toEqual({ type: 'none', value: '0.00', amount: '0.00', reason: '' })
    expect(calculateQuotePricing(new Prisma.Decimal(1000), { ...stored, discount: { type: 'percentage', value: 0, reason: 'Sin ajuste' } }).invoiceTotal).toBe(legacy.invoiceTotal)
  })

  it.each([
    { type: 'percentage', value: -1, reason: 'Convenio' },
    { type: 'percentage', value: 100.01, reason: 'Convenio' },
    { type: 'percentage', value: 1.001, reason: 'Convenio' },
    { type: 'fixed', value: -1, reason: 'Convenio' },
    { type: 'fixed', value: 0.001, reason: 'Convenio' },
    { type: 'fixed', value: Infinity, reason: 'Convenio' },
    { type: 'fixed', value: 10, reason: '   ' },
    { type: 'none', value: 10, reason: '' },
    { type: 'percentage', value: 10, reason: 'Convenio', fixedAmount: 100 },
  ])('rejects invalid or combined discounts: %j', discount => {
    expect(quoteDiscountSchema.safeParse(discount).success).toBe(false)
  })
  it('maps the current client contract to suggested quote percentages', () => {
    expect(resolveQuoteContractTerms({
      contractType: 'service_included', vatRate: 'reduced_8',
    })).toMatchObject({
      servicePercent: '10.00',
      vatPercent: '8.00',
      source: 'client_contract_live',
    })
  })

  it('uses safe system defaults for public services', () => {
    expect(resolveQuoteContractTerms(null)).toMatchObject({
      servicePercent: '0.00', vatPercent: '16.00', source: 'system_default',
    })
  })

  it('accepts only the selectable percentage options', () => {
    const valid = { servicePercent: 10, tolls: 0, floorFee: 0, pets: 0, additionalPurchases: 0, waitingTime: 0, vatPercent: 8 }
    expect(updateQuotePricingSchema.safeParse(valid).success).toBe(true)
    expect(updateQuotePricingSchema.safeParse({ ...valid, waitingTime: undefined }).success).toBe(true)
    expect(updateQuotePricingSchema.safeParse({ ...valid, servicePercent: 12 }).success).toBe(false)
    expect(updateQuotePricingSchema.safeParse({ ...valid, vatPercent: 0 }).success).toBe(false)
  })

  it('preserves valid saved exceptions and repairs unrestricted legacy values', () => {
    const contract = resolveQuoteContractTerms({ contractType: 'without_service', vatRate: 'standard_16' })
    expect(resolveQuotePricing(new Prisma.Decimal('100.00'), { ...stored, servicePercent: 10, vatPercent: 8 }, contract)).toMatchObject({
      servicePercent: '10.00', vatPercent: '8.00', invoiceTotal: '798.89',
    })
    expect(resolveQuotePricing(new Prisma.Decimal('100.00'), { ...stored, servicePercent: 99, vatPercent: 0 }, contract)).toMatchObject({
      servicePercent: '0.00', vatPercent: '16.00', invoiceTotal: '811.71',
    })
  })

  it('calculates every subtotal in the mandated order', () => {
    const result = calculateQuotePricing(new Prisma.Decimal('1000.00'), stored)

    expect(result).toMatchObject({
      baseTariffCost: '1000.00',
      serviceAmount: '129.97',
      serviceSubtotal: '1429.72',
      additionalCostsSubtotal: '1299.75',
      preTaxSubtotal: '1729.72',
      vatAmount: '276.75',
      invoiceTotal: '2006.47',
    })
  })

  it('links only Waiting Time confirmed by each tramo financial close', () => {
    const linked = resolveRegisteredWaitingTime([
      {
        id: 'closed-1', folio: 'RSV-1', service: { id: 'service-1' },
        events: [{ metadata: { waitingCostAtClose: '125.50' } }],
      },
      {
        id: 'open-2', folio: 'RSV-2', service: null,
        events: [{ metadata: { waitingCostAtClose: '999.00' } }],
      },
      {
        id: 'legacy-3', folio: 'RSV-3', service: { id: 'service-3' }, events: [],
      },
    ])

    expect(linked.total.toFixed(2)).toBe('125.50')
    expect(linked.segments).toEqual([
      { reservationId: 'closed-1', folio: 'RSV-1', amount: '125.50' },
      { reservationId: 'legacy-3', folio: 'RSV-3', amount: null },
    ])
  })

  it.each([8, 16])('adds WT after service and taxes both at %s%%', (vatPercent) => {
    const withoutWaiting = calculateQuotePricing(new Prisma.Decimal(1000), { ...stored, waitingTime: 0, vatPercent })
    const withWaiting = calculateQuotePricing(new Prisma.Decimal(1000), { ...stored, waitingTime: 300, vatPercent })
    expect(withWaiting.serviceAmount).toBe(withoutWaiting.serviceAmount)
    expect(new Prisma.Decimal(withWaiting.preTaxSubtotal).sub(withoutWaiting.preTaxSubtotal).toFixed(2)).toBe('300.00')
    expect(new Prisma.Decimal(withWaiting.invoiceTotal).sub(withoutWaiting.invoiceTotal).toFixed(2)).toBe(vatPercent === 8 ? '324.00' : '348.00')
  })

  it('keeps additional costs and WT when service is zero', () => {
    expect(calculateQuotePricing(new Prisma.Decimal(1000), { ...stored, servicePercent: 0 })).toMatchObject({
      additionalCostsSubtotal: '1299.75', serviceAmount: '0.00', serviceSubtotal: '1299.75',
      preTaxSubtotal: '1599.75', vatAmount: '255.96', invoiceTotal: '1855.71',
    })
  })

  it.each(['tolls', 'floorFee', 'pets', 'additionalPurchases'] as const)('includes %s in the service percentage base', (field) => {
    const input = { ...stored, tolls: 0, floorFee: 0, pets: 0, additionalPurchases: 0, waitingTime: 0, [field]: 100 }
    expect(calculateQuotePricing(new Prisma.Decimal(1000), input)).toMatchObject({
      additionalCostsSubtotal: '1100.00', serviceAmount: '110.00', serviceSubtotal: '1210.00', invoiceTotal: '1403.60',
    })
  })

  it('uses the linked Waiting Time instead of a stale saved amount', () => {
    const contract = resolveQuoteContractTerms({ contractType: 'without_service', vatRate: 'standard_16' })
    const result = resolveQuotePricing(
      new Prisma.Decimal('1000.00'),
      { ...stored, waitingTime: 999 },
      contract,
      new Prisma.Decimal('125.50'),
    )

    expect(result).toMatchObject({ waitingTime: '125.50', preTaxSubtotal: '1555.22' })
  })

  it('truncates percentage-derived amounts to centavos', () => {
    const result = calculateQuotePricing(new Prisma.Decimal('10.09'), {
      ...stored,
      servicePercent: 10,
      tolls: 0,
      floorFee: 0,
      pets: 0,
      additionalPurchases: 0,
      waitingTime: 0,
      vatPercent: 16,
    })

    expect(result.serviceAmount).toBe('1.00')
    expect(result.preTaxSubtotal).toBe('11.09')
    expect(result.vatAmount).toBe('1.77')
    expect(result.invoiceTotal).toBe('12.86')
  })
})
