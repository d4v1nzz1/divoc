import { describe, expect, it } from 'vitest'
import { Prisma } from '@divoc/db'
import { calculateQuotePricing, resolveQuoteContractTerms } from './quote-pricing.service'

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
  it('maps the frozen client contract to authoritative quote percentages', () => {
    expect(resolveQuoteContractTerms([
      { contractTypeSnapshot: 'service_included', vatRateSnapshot: 'reduced_8' },
      { contractTypeSnapshot: 'service_included', vatRateSnapshot: 'reduced_8' },
    ])).toMatchObject({
      servicePercent: '10.00',
      vatPercent: '8.00',
      source: 'reservation_contract_snapshot',
    })
  })

  it('rejects mixed contract snapshots across active segments', () => {
    expect(() => resolveQuoteContractTerms([
      { contractTypeSnapshot: 'without_service', vatRateSnapshot: 'standard_16' },
      { contractTypeSnapshot: 'service_included', vatRateSnapshot: 'standard_16' },
    ])).toThrow('términos contractuales distintos')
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
