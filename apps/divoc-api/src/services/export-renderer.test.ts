import { describe, expect, it } from 'vitest'
import ExcelJS from 'exceljs'
import { renderPdf, renderXlsx, type ExportDataset } from './export-renderer'

const sample: ExportDataset = {
  title: 'Reporte de prueba',
  filename: 'reporte-prueba',
  filters: { Desde: '2026-07-01', Hasta: '2026-07-31' },
  summary: { Registros: 2, Total: 1250.5 },
  sheets: [{
    name: 'Detalle',
    rows: [
      { Fecha: new Date('2026-07-01T12:00:00Z'), Concepto: '=HYPERLINK("bad")', Monto: 1000 },
      { Fecha: new Date('2026-07-02T12:00:00Z'), Concepto: 'Servicio normal', Monto: 250.5 },
    ],
  }],
}

describe('export renderer', () => {
  it('creates a valid workbook with summary, filters and safe string cells', async () => {
    const buffer = await renderXlsx(sample)
    const workbook = new ExcelJS.Workbook()
    // ExcelJS' bundled Buffer declaration differs from Node 24's generic Buffer type.
    await workbook.xlsx.load(buffer as never)

    expect(workbook.worksheets.map(sheet => sheet.name)).toEqual(['Resumen', 'Detalle'])
    expect(workbook.getWorksheet('Detalle')?.getCell('B2').value).toBe(`'=HYPERLINK("bad")`)
    expect(workbook.getWorksheet('Detalle')?.autoFilter).toBeTruthy()
    expect(workbook.getWorksheet('Detalle')?.views[0]).toMatchObject({ state: 'frozen', ySplit: 1 })
  })

  it('creates a multi-section PDF buffer', async () => {
    const buffer = await renderPdf(sample)
    expect(buffer.subarray(0, 5).toString()).toBe('%PDF-')
    expect(buffer.length).toBeGreaterThan(1000)
  })
})
