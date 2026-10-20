import { describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: { serviceNote: { findUnique: vi.fn() }, serviceQuote: { findFirst: vi.fn() }, quoteTermsTemplate: { findUnique: vi.fn() } },
  Prisma: {
    Decimal: class Decimal {
      constructor(private value: number) {}
      toNumber() { return this.value }
    },
  },
}))

import { prisma } from '@divoc/db'
import { buildServiceNote, commercialConditionRows, catalogForRole, exportCatalog } from './exports.service'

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

describe('service-note agreed commercial conditions', () => {
  const terms = { inclusions: ['Traslado'], exclusions: ['Propinas'], additionalCharges: 'Espera con cargo.', cancellationPolicy: 'Avisar 24 horas antes.', paymentTerms: 'Transferencia.' }
  it('includes all five agreed conditions and ignores malformed fields', () => {
    expect(commercialConditionRows({ terms })).toHaveLength(5)
    expect(commercialConditionRows({ terms: { inclusions: ['Traslado', 123], cancellationPolicy: {} } })).toEqual([{ Concepto: 'Incluye', Condición: 'Traslado' }])
    expect(commercialConditionRows(null)).toEqual([])
  })
  it('uses the accepted agreement at issuance, including superseded versions', async () => {
    const issuedAt = new Date('2026-10-01T12:00:00Z')
    vi.mocked(prisma.serviceNote.findUnique).mockResolvedValue({
      itineraryId: 'itinerary-1', itinerary: { folio: 'ITN-1' }, issuedAt,
      folio: 'NOT-1', version: 1, status: 'issued', billingScope: 'segment', currency: 'MXN',
      recipientName: 'Cliente', issuedBy: { name: 'Ops' }, lines: [],
    } as never)
    vi.mocked(prisma.serviceQuote.findFirst).mockResolvedValue({ snapshot: { terms } } as never)
    const result = await buildServiceNote('note-1')
    expect(prisma.serviceQuote.findFirst).toHaveBeenCalledWith({
      where: { itineraryId: 'itinerary-1', acceptedAt: { lte: issuedAt } },
      orderBy: [{ acceptedAt: 'desc' }, { version: 'desc' }], select: { snapshot: true },
    })
    expect(result.sheets.find(sheet => sheet.name === 'Condiciones comerciales')?.rows).toEqual(commercialConditionRows({ terms }))
    vi.mocked(prisma.serviceQuote.findFirst).mockResolvedValue({ snapshot: { terms: { ...terms, templateVersion: 1, additionalCharges: '', cancellationPolicy: null } } } as never)
    vi.mocked(prisma.quoteTermsTemplate.findUnique).mockResolvedValue({ additionalCharges: terms.additionalCharges, cancellationPolicy: terms.cancellationPolicy } as never)
    const repaired = await buildServiceNote('note-1')
    expect(prisma.quoteTermsTemplate.findUnique).toHaveBeenCalledWith({ where: { version: 1 }, select: { additionalCharges: true, cancellationPolicy: true } })
    expect(repaired.sheets.find(sheet => sheet.name === 'Condiciones comerciales')?.rows).toEqual(commercialConditionRows({ terms }))
    vi.mocked(prisma.quoteTermsTemplate.findUnique).mockResolvedValue(null)
    const unavailable = await buildServiceNote('note-1')
    expect(unavailable.sheets.find(sheet => sheet.name === 'Condiciones comerciales')?.rows.some(row => row.Concepto === 'Cargos adicionales')).toBe(false)
    vi.mocked(prisma.serviceQuote.findFirst).mockResolvedValue(null)
    expect((await buildServiceNote('note-1')).sheets.some(sheet => sheet.name === 'Condiciones comerciales')).toBe(false)
  })
})
