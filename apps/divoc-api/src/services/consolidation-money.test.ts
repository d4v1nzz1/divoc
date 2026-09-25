import { describe, expect, it } from 'vitest'
import { allocateFinancials, apportion, inclusiveFinancials, toCents } from './consolidation-money'

describe('consolidated allocation', () => {
  it('allocates the approved 1 + 3 passenger example exactly', () => {
    expect(apportion(258551, [1, 3])).toEqual([64638, 193913])
  })
  it('uses deterministic residuals, supports zero and rejects invalid weights', () => {
    expect(apportion(100, [1, 1, 1])).toEqual([34, 33, 33])
    expect(apportion(0, [1, 3])).toEqual([0, 0])
    expect(() => apportion(100, [0, 0])).toThrow()
    expect(() => apportion(1.5, [1, 1])).toThrow()
  })
  it.each(['standard_16', 'reduced_8'] as const)('reconciles all rows and columns including inclusive %s tax', vat => {
    for (const total of ['0.00', '0.01', '0.07', '100.00', '2585.51', '99999999.99']) {
      const f = inclusiveFinancials(total, vat, 'service_included', new Date('2026-09-25T07:00:00Z'))
      const rows = allocateFinancials(f, [1, 3, 2, 7])
      for (const field of ['baseAmount', 'serviceAmount', 'nightAmount', 'vatAmount', 'taxBase', 'total'] as const) {
        expect(rows.reduce((s, r) => s + toCents(r[field]), 0)).toBe(toCents(f[field]))
      }
      for (const row of rows) {
        expect(toCents(row.baseAmount) + toCents(row.serviceAmount) + toCents(row.nightAmount)).toBe(toCents(row.taxBase))
        expect(toCents(row.taxBase) + toCents(row.vatAmount)).toBe(toCents(row.total))
      }
    }
  })
})
