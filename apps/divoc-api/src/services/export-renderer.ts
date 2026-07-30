import ExcelJS from 'exceljs'
import PDFDocument from 'pdfkit'

export type ExportCell = string | number | boolean | Date | null
export type ExportRow = Record<string, ExportCell>

export interface ExportSheet {
  name: string
  rows: ExportRow[]
}

export interface ExportDataset {
  title: string
  filename: string
  filters: Record<string, string>
  summary: Record<string, ExportCell>
  sheets: ExportSheet[]
}

const NAVY = '12233F'
const GOLD = 'D6A84B'

function safeExcelValue(value: ExportCell): ExportCell {
  if (typeof value === 'string' && /^[=+\-@]/.test(value)) return `'${value}`
  return value
}

function display(value: ExportCell): string {
  if (value === null) return '—'
  if (value instanceof Date) {
    return new Intl.DateTimeFormat('es-MX', {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: 'America/Ciudad_Juarez',
    }).format(value)
  }
  if (typeof value === 'boolean') return value ? 'Sí' : 'No'
  return String(value)
}

function fitWidth(values: string[]): number {
  return Math.max(10, Math.min(42, Math.max(...values.map(v => v.length + 2))))
}

export async function renderXlsx(dataset: ExportDataset): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'DIVOC Hub'
  workbook.created = new Date()

  const summary = workbook.addWorksheet('Resumen', {
    views: [{ state: 'frozen', ySplit: 1 }],
  })
  summary.columns = [{ width: 28 }, { width: 48 }]
  summary.addRow(['Reporte', dataset.title])
  summary.addRow(['Generado', new Date()])
  Object.entries(dataset.filters).forEach(([key, value]) => summary.addRow([key, value]))
  Object.entries(dataset.summary).forEach(([key, value]) => summary.addRow([key, safeExcelValue(value)]))
  summary.getColumn(2).numFmt = '#,##0.00'
  summary.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
  summary.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${NAVY}` } }

  for (const source of dataset.sheets) {
    const sheet = workbook.addWorksheet(source.name.slice(0, 31), {
      views: [{ state: 'frozen', ySplit: 1 }],
    })
    const headers = source.rows[0] ? Object.keys(source.rows[0]) : ['Sin datos']
    sheet.columns = headers.map(header => ({
      header,
      key: header,
      width: fitWidth([header, ...source.rows.slice(0, 200).map(row => display(row[header] ?? null))]),
    }))
    for (const row of source.rows) {
      const safe = Object.fromEntries(Object.entries(row).map(([key, value]) => [key, safeExcelValue(value)]))
      sheet.addRow(safe)
    }
    const header = sheet.getRow(1)
    header.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${NAVY}` } }
    header.alignment = { vertical: 'middle' }
    if (source.rows.length > 0) {
      sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: headers.length } }
    }
    sheet.eachRow((row, rowNumber) => {
      if (rowNumber > 1 && rowNumber % 2 === 0) {
        row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF7F8FA' } }
      }
    })
  }

  return Buffer.from(await workbook.xlsx.writeBuffer())
}

export async function renderPdf(dataset: ExportDataset): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'LETTER', layout: 'landscape', margin: 36, bufferPages: true })
    const chunks: Buffer[] = []
    doc.on('data', chunk => chunks.push(Buffer.from(chunk)))
    doc.on('error', reject)
    doc.on('end', () => resolve(Buffer.concat(chunks)))

    const pageWidth = doc.page.width - 72
    doc.fillColor(`#${NAVY}`).fontSize(20).font('Helvetica-Bold').text('DIVOC', 36, 30)
    doc.fillColor(`#${GOLD}`).fontSize(15).text(dataset.title, 115, 34)
    doc.moveDown(1.4)
    doc.fillColor('#475569').fontSize(8).font('Helvetica')
    doc.text(`Generado: ${display(new Date())}`)
    const filterText = Object.entries(dataset.filters).map(([k, v]) => `${k}: ${v}`).join(' · ')
    if (filterText) doc.text(filterText)
    doc.moveDown(0.7)

    const summaryText = Object.entries(dataset.summary)
      .map(([key, value]) => `${key}: ${display(value)}`)
      .join('    ')
    if (summaryText) {
      const summaryY = doc.y
      doc.roundedRect(36, summaryY, pageWidth, 30, 5).fill('#F1F5F9')
      doc.fillColor(`#${NAVY}`).font('Helvetica-Bold').fontSize(8)
        .text(summaryText, 46, summaryY + 10, { width: pageWidth - 20 })
      doc.y = summaryY + 38
    }

    for (const source of dataset.sheets) {
      if (doc.y > doc.page.height - 100) doc.addPage()
      doc.fillColor(`#${NAVY}`).font('Helvetica-Bold').fontSize(11).text(source.name)
      doc.moveDown(0.4)
      if (source.rows.length === 0) {
        doc.fillColor('#64748B').font('Helvetica').fontSize(8).text('Sin registros.')
        continue
      }

      const headers = Object.keys(source.rows[0]!)
      const visible = headers.slice(0, 9)
      const colWidth = pageWidth / visible.length
      const rowHeight = 24

      const drawHeader = () => {
        const y = doc.y
        doc.rect(36, y, pageWidth, 20).fill(`#${NAVY}`)
        doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(6)
        visible.forEach((header, i) => doc.text(header, 39 + i * colWidth, y + 6, { width: colWidth - 6, ellipsis: true }))
        doc.y = y + 20
      }
      drawHeader()

      for (const [rowIndex, row] of source.rows.entries()) {
        if (doc.y + rowHeight > doc.page.height - 36) {
          doc.addPage()
          drawHeader()
        }
        const y = doc.y
        doc.rect(36, y, pageWidth, rowHeight).fill(rowIndex % 2 ? '#F8FAFC' : '#FFFFFF')
        doc.fillColor('#334155').font('Helvetica').fontSize(6)
        visible.forEach((header, i) => {
          doc.text(display(row[header] ?? null), 39 + i * colWidth, y + 5, {
            width: colWidth - 6,
            height: rowHeight - 7,
            ellipsis: true,
          })
        })
        doc.y = y + rowHeight
      }
      doc.moveDown(0.8)
    }

    const range = doc.bufferedPageRange()
    for (let i = 0; i < range.count; i += 1) {
      doc.switchToPage(range.start + i)
      doc.fillColor('#94A3B8').font('Helvetica').fontSize(7)
        .text(`DIVOC Hub · Página ${i + 1} de ${range.count}`, 36, doc.page.height - 24, {
          width: pageWidth,
          align: 'right',
        })
    }
    doc.end()
  })
}
