import { describe, expect, it } from 'vitest'
import { Prisma } from '@divoc/db'
import { calculateServiceFinancials, isNightScheduled, resolveTipSelection, tipFromPercent, truncateMoney } from './financial-calculation'

describe('integral financial calculation', () => {
  it('truncates percentage-derived concepts and applies 16% VAT', () => {
    const result = calculateServiceFinancials({
      subtotalBeforeTip: new Prisma.Decimal('1000.01'),
      tip: new Prisma.Decimal('0'),
      contractType: 'service_included',
      vatRate: 'standard_16',
      scheduledAt: new Date('2026-08-20T18:00:00.000Z'),
    })
    expect(result.serviceAmount.toFixed(2)).toBe('100.00')
    expect(result.nightAmount.toFixed(2)).toBe('0.00')
    expect(result.vatAmount.toFixed(2)).toBe('176.00')
    expect(result.total.toFixed(2)).toBe('1276.01')
  })

  it('uses service subtotal as the base for the 15% night charge, then applies 8% VAT', () => {
    const result = calculateServiceFinancials({
      subtotalBeforeTip: new Prisma.Decimal('1000'),
      tip: new Prisma.Decimal('100'),
      contractType: 'service_included',
      vatRate: 'reduced_8',
      scheduledAt: new Date('2026-08-20T10:59:00.000Z'), // 04:59 Ciudad Juárez
    })
    expect(result.baseAmount.toFixed(2)).toBe('1100.00')
    expect(result.serviceAmount.toFixed(2)).toBe('110.00')
    expect(result.nightAmount.toFixed(2)).toBe('181.50')
    expect(result.taxBase.toFixed(2)).toBe('1391.50')
    expect(result.vatAmount.toFixed(2)).toBe('111.32')
    expect(result.total.toFixed(2)).toBe('1502.82')
  })

  it('treats 00:00 and 04:59 as night, but not 05:00 in Ciudad Juárez', () => {
    expect(isNightScheduled(new Date('2026-08-20T06:00:00.000Z'))).toBe(true)
    expect(isNightScheduled(new Date('2026-08-20T10:59:00.000Z'))).toBe(true)
    expect(isNightScheduled(new Date('2026-08-20T11:00:00.000Z'))).toBe(false)
  })

  it('truncates money and percentage tips instead of rounding', () => {
    expect(truncateMoney(new Prisma.Decimal('1.239')).toFixed(2)).toBe('1.23')
    expect(tipFromPercent(new Prisma.Decimal('10.09'), 10).toFixed(2)).toBe('1.00')
  })

  it('derives a selected tip percentage on the server', () => {
    const result = resolveTipSelection({
      subtotal: new Prisma.Decimal('999.99'), submittedTip: 0, tipPercent: 15,
      contractType: 'without_service', tipAllowed: false, requiresPercent: true,
    })
    expect(result.tip.toFixed(2)).toBe('149.99')
    expect(result.tipPercent?.toFixed(2)).toBe('15.00')
  })

  it('rejects additional tips when the contract includes service', () => {
    expect(() => resolveTipSelection({
      subtotal: new Prisma.Decimal('1000'), submittedTip: 10,
      contractType: 'service_included', tipAllowed: true, requiresPercent: false,
    })).toThrow('no admite propina adicional')
  })
})
