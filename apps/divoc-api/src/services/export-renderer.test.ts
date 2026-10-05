import { describe, expect, it } from 'vitest'
import ExcelJS from 'exceljs'
import { renderPdf, renderXlsx, type ExportDataset } from './export-renderer'
import { reportDocumentFixtures } from './report-document-fixtures'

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
    expect(workbook.getWorksheet('Detalle')?.getCell('B7').value).toBe(`'=HYPERLINK("bad")`)
    expect(workbook.getWorksheet('Detalle')?.autoFilter).toBeTruthy()
    expect(workbook.getWorksheet('Detalle')?.views[0]).toMatchObject({ state: 'frozen', ySplit: 6 })
    expect(workbook.getWorksheet('Detalle')?.getCell('C7').value).toBe(1000)
    expect(workbook.getWorksheet('Detalle')?.getCell('A7').value).toEqual(sample.sheets[0]!.rows[0]!.Fecha)
    expect(workbook.getWorksheet('Detalle')?.pageSetup.printTitlesRow).toBe('1:6')
  })

  it('creates a multi-section PDF buffer', async () => {
    const buffer = await renderPdf(sample)
    expect(buffer.subarray(0, 5).toString()).toBe('%PDF-')
    expect(buffer.length).toBeGreaterThan(1000)
  })

  it('preserves columns first appearing on later rows and escapes metadata formulas', async () => {
    const data: ExportDataset = { ...sample, title: '=FORMULA()', filters: { Desde: '@unsafe' }, sheets: [
      { name: 'Resumen', rows: [{ Concepto: 'A', Monto: -12.34 }, { Concepto: 'B', Monto: 0, Extra: '=unsafe' }] },
      { name: 'Resumen', rows: [] },
    ] }
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(await renderXlsx(data) as never)
    expect(workbook.worksheets.map(s=>s.name)).toEqual(['Resumen','Resumen (2)','Resumen (3)'])
    expect(workbook.getWorksheet('Resumen (2)')!.getCell('B7').value).toBe(-12.34)
    expect(workbook.getWorksheet('Resumen (2)')!.getCell('C8').value).toBe("'=unsafe")
    expect(workbook.getWorksheet('Resumen')!.getCell('A2').value).toBe("'=FORMULA()")
    expect(workbook.getWorksheet('Resumen')!.getCell('B9').value).toBe("'@unsafe")
  })

  it('keeps every spreadsheet value and row across representative report shapes', async () => {
    for (const data of Object.values(reportDocumentFixtures())) {
      const before = JSON.stringify(data)
      const workbook = new ExcelJS.Workbook()
      await workbook.xlsx.load(await renderXlsx(data) as never)
      data.sheets.forEach((source,index)=>{
        const sheet=workbook.worksheets[index+1]!
        const headers=[...new Set(source.rows.flatMap(row=>Object.keys(row)))]
        source.rows.forEach((row,r)=>headers.forEach((key,c)=>{
          expect(sheet.getCell(r+7,c+1).value).toEqual(row[key] ?? null)
        }))
        expect(sheet.getImages()).toHaveLength(1)
      })
      expect(JSON.stringify(data)).toBe(before)
    }
  })

  it('does not create footer-only pages when a wide PDF continues across groups', async () => {
    const data=reportDocumentFixtures().ancho!
    const pdf=await renderPdf(data)
    const pages=[...pdf.toString('latin1').matchAll(/\/Type\s*\/Page\b/g)]
    expect(pages).toHaveLength(5)
  })
})
