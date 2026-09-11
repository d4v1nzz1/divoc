import { describe, expect, it } from 'vitest'
import { Prisma } from '@divoc/db'
import { calculatePerformanceMetrics } from './fleet-performance.service'

function metrics(overrides: Partial<Parameters<typeof calculatePerformanceMetrics>[0]> = {}) {
  return calculatePerformanceMetrics({
    previousOdometerKm: 10_000,
    currentOdometerKm: 10_420,
    loadedAmount: new Prisma.Decimal(1_000),
    litersLoaded: new Prisma.Decimal(50),
    estimatedKm: new Prisma.Decimal(400),
    actualOperationalKm: new Prisma.Decimal(415),
    ...overrides,
  })
}

describe('fleet performance calculations', () => {
  it('calculates the odometer difference', () => {
    expect(metrics().distanceKm).toBe(420)
  })

  it('calculates and rounds price per liter', () => {
    expect(metrics({ loadedAmount: new Prisma.Decimal('1000'), litersLoaded: new Prisma.Decimal('47') }).pricePerLiter.toFixed(2)).toBe('21.28')
  })

  it('calculates and rounds fuel efficiency', () => {
    expect(metrics({ currentOdometerKm: 10_333, litersLoaded: new Prisma.Decimal('47') }).efficiencyKmL.toFixed(2)).toBe('7.09')
  })

  it('calculates operational variance', () => {
    expect(metrics().varianceKm?.toFixed(2)).toBe('15.00')
  })

  it.each([
    { estimatedKm: null },
    { actualOperationalKm: null },
  ])('keeps variance null when a source is absent', override => {
    expect(metrics(override).varianceKm).toBeNull()
  })

  it('rejects a regressive odometer', () => {
    expect(() => metrics({ currentOdometerKm: 9_999 })).toThrow('odómetro actual')
  })

  it('rejects zero loaded liters', () => {
    expect(() => metrics({ litersLoaded: new Prisma.Decimal(0) })).toThrow('litros cargados')
  })

  it('rejects a zero loaded amount', () => {
    expect(() => metrics({ loadedAmount: new Prisma.Decimal(0) })).toThrow('monto cargado')
  })
})
