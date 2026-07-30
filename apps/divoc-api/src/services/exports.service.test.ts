import { describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: {},
  Prisma: {
    Decimal: class Decimal {
      constructor(private value: number) {}
      toNumber() { return this.value }
    },
  },
}))

import { catalogForRole, exportCatalog } from './exports.service'

describe('exports catalog privacy', () => {
  it('exposes the complete catalog to admins', () => {
    expect(catalogForRole('admin')).toHaveLength(exportCatalog.length)
    expect(catalogForRole('admin').some(item => item.key === 'audit_logs')).toBe(true)
  })

  it('does not expose governance exports to ops', () => {
    const catalog = catalogForRole('ops')
    expect(catalog.some(item => item.key === 'audit_logs')).toBe(false)
    expect(catalog.some(item => item.key === 'passengers')).toBe(true)
    expect(catalog.some(item => item.key === 'accounting_entries')).toBe(true)
  })
})
