import { describe, expect, it } from 'vitest'
import { Prisma } from '@divoc/db'
import { calculateForaneoFinancials, calculateForaneoPricing } from './foraneo-pricing.service'
import { deriveClientTripCategory } from './client-request-pricing.service'
import { resolveQuotePricing } from './quote-pricing.service'
import { saveForaneoPricingSchema } from '@divoc/shared-types'

const input = { distanceKm: 700, ratePerKm: 12, concepts: [{ description: 'Hospedaje', amount: 1200 }, { description: 'Viáticos', amount: 600 }] }
describe('Foráneo: negotiated distance and itemized charges', () => {
  it('calculates the Chihuahua example without any tariff', () => {
    expect(calculateForaneoPricing(input, 'ops')).toMatchObject({ distanceAmount: '8400.00', conceptsTotal: '1800.00', subtotal: '10200.00' })
  })
  it('truncates fractions of a cent using decimal arithmetic', () => {
    expect(calculateForaneoPricing({ distanceKm: 1.11, ratePerKm: 1.11, concepts: [] }, 'ops').subtotal).toBe('1.23')
  })
  it.each([
    { ...input, distanceKm: 0 }, { ...input, ratePerKm: -1 }, { ...input, distanceKm: Infinity },
    { ...input, concepts: [{ description: '', amount: 12 }] }, { ...input, concepts: [{ description: 'Hotel', amount: -2 }] },
    { ...input, concepts: [{ description: 'Hotel', amount: 1.123 }] }, { ...input, concepts: Array(41).fill(input.concepts[0]) },
  ])('rejects incomplete or invalid billable inputs', bad => {
    expect(() => calculateForaneoPricing(bad, 'ops')).toThrow()
  })
  it.each([['MX', 'MX'], ['US', 'US'], ['MX', 'US']] as const)('preserves explicit Foráneo for %s → %s', (pickupCountryCode, dropoffCountryCode) => {
    expect(deriveClientTripCategory({ requestedCategory: 'foraneo', pickupCountryCode, dropoffCountryCode })).toEqual({ category: 'foraneo', source: 'explicit_override' })
  })
  it('requires a reason to confirm final amounts', () => {
    expect(saveForaneoPricingSchema.safeParse({ phase: 'final', pricing: input }).success).toBe(false)
    expect(saveForaneoPricingSchema.safeParse({ phase: 'final', pricing: input, reason: 'Kilómetros y gastos confirmados' }).success).toBe(true)
  })
  it('separates local tariff, distance and concepts without counting extras twice', () => {
    const pricing = calculateForaneoPricing(input, 'ops')
    const result = resolveQuotePricing(new Prisma.Decimal(11200), {
      servicePercent: 10, vatPercent: 16, tolls: 0, floorFee: 0, pets: 0, additionalPurchases: 0, waitingTime: 0,
      updatedAt: pricing.updatedAt, updatedByName: 'Ops',
    }, { contractType: 'service_included', vatRate: 'standard_16', servicePercent: '10', vatPercent: '16', source: 'client_contract_live' }, undefined,
    [{ id: 'foraneo', folio: 'F1', category: 'foraneo', foraneoPricing: pricing }, { id: 'local', folio: 'L1', category: 'local' }])
    expect(result).toMatchObject({ tariffOnlyCost: '1000.00', distanceTotal: '8400.00', foraneoConceptsTotal: '1800.00', invoiceTotal: '14291.20' })
  })
  it('carries fixed fields, service selection, discount and VAT to the final charge', () => {
    const pricing = { ...calculateForaneoPricing(input, 'ops'), chargeSubtotal: '10400.00', settlement: {
      tolls: 100, floorFee: 50, pets: 25, additionalPurchases: 25, servicePercent: 10, vatPercent: 16,
      discount: { type: 'percentage' as const, value: 10, reason: 'Convenio' },
    } }
    const result = calculateForaneoFinancials(pricing)
    expect(result.baseAmount.toFixed(2)).toBe('10400.00')
    expect(result.serviceAmount.toFixed(2)).toBe('1040.00')
    expect(result.discountAmount.toFixed(2)).toBe('1144.00')
    expect(result.total.toFixed(2)).toBe('11943.36')
    expect(() => calculateForaneoFinancials(pricing, new Prisma.Decimal(10))).toThrow('propina')
  })
})
