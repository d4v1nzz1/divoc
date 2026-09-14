import { describe, expect, it } from 'vitest'
import { Prisma } from '@divoc/db'
import { updateQuotePricingSchema } from '@divoc/shared-types'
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
      servicePercent: '10.00', vatPercent: '8.00', invoiceTotal: '766.53',
    })
    expect(resolveQuotePricing(new Prisma.Decimal('100.00'), { ...stored, servicePercent: 99, vatPercent: 0 }, contract)).toMatchObject({
      servicePercent: '0.00', vatPercent: '16.00', invoiceTotal: '811.71',
    })
  })

  it('calculates every subtotal in the mandated order', () => {
    const result = calculateQuotePricing(new Prisma.Decimal('1000.00'), stored)

    expect(result).toMatchObject({
      baseTariffCost: '1000.00',
      serviceAmount: '100.00',
      serviceSubtotal: '1100.00',
      additionalCostsSubtotal: '1399.75',
      preTaxSubtotal: '1699.75',
      vatAmount: '271.96',
      invoiceTotal: '1971.71',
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

  it('uses the linked Waiting Time instead of a stale saved amount', () => {
    const contract = resolveQuoteContractTerms({ contractType: 'without_service', vatRate: 'standard_16' })
    const result = resolveQuotePricing(
      new Prisma.Decimal('1000.00'),
      { ...stored, waitingTime: 999 },
      contract,
      new Prisma.Decimal('125.50'),
    )

    expect(result).toMatchObject({ waitingTime: '125.50', preTaxSubtotal: '1525.25' })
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
