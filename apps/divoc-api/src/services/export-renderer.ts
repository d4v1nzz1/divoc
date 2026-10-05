import ExcelJS from 'exceljs'
import PDFDocument from 'pdfkit'
import { drawDivocColorLogo } from '../assets/divoc-color-logo'
import { REPORT_EXCEL_LOGO } from '../assets/report-excel-logo'
import { DOCUMENT_DESIGN as D, REPORT_DOCUMENT_TEMPLATE_VERSION } from './report-document-design'

export type ExportCell = string | number | boolean | Date | null
export type ExportRow = Record<string, ExportCell>
export interface ExportSheet { name: string; rows: ExportRow[] }
export interface ExportDataset {
  title: string; filename: string; filters: Record<string, string>
  summary: Record<string, ExportCell>; sheets: ExportSheet[]
}
const HEADER_ROW = 6
const filterNames: Record<string, string> = { from: 'Desde', to: 'Hasta', asOf: 'Al corte', dateBasis: 'Base de fecha', clientId: 'Cliente (ID)', driverId: 'Chofer (ID)', vehicleId: 'Unidad (ID)', category: 'Categoría', status: 'Estado' }
function safeExcelValue(value: ExportCell): ExportCell {
  return typeof value === 'string' && /^[=+\-@]/.test(value) ? `'${value}` : value
}
function display(value: ExportCell | undefined): string {
  if (value === null || value === undefined) return '—'
  if (value instanceof Date) return new Intl.DateTimeFormat('es-MX', { dateStyle: 'short', timeStyle: 'short', hour12: false, timeZone: D.timeZone }).format(value)
  if (typeof value === 'boolean') return value ? 'Sí' : 'No'
  return String(value)
}
function headersOf(source: ExportSheet): string[] { return [...new Set(source.rows.flatMap(row => Object.keys(row)))] }
function sheetName(name: string, used: Set<string>): string {
  const base = name.replace(/[\\/?*\[\]:]/g, ' ').replace(/^'+|'+$/g, '').trim() || 'Detalle'
  let candidate = base.slice(0, 31), n = 2
  while (used.has(candidate.toLowerCase())) { const suffix = ` (${n++})`; candidate = base.slice(0, 31 - suffix.length) + suffix }
  used.add(candidate.toLowerCase()); return candidate
}

/** Styling only: retain source sheets, row order, numeric values and strings as text. */
export async function renderXlsx(dataset: ExportDataset): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook(), generated = new Date(), used = new Set<string>()
  workbook.creator = 'DIVOC'; workbook.created = generated; workbook.title = dataset.title
  workbook.subject = `Reportes DIVOC · ${REPORT_DOCUMENT_TEMPLATE_VERSION}`
  const logo = workbook.addImage({ base64: REPORT_EXCEL_LOGO, extension: 'png' })
  const sources: ExportSheet[] = [{ name: 'Resumen', rows: [
    { Concepto: 'Reporte', Valor: dataset.title }, { Concepto: 'Generado (Ciudad Juárez)', Valor: display(generated) },
    ...Object.entries(dataset.filters).map(([key, value]) => ({ Concepto: filterNames[key] ?? key, Valor: value })),
    ...Object.entries(dataset.summary).map(([Concepto, Valor]) => ({ Concepto, Valor })),
  ] }, ...dataset.sheets]
  for (const source of sources) {
    const headers = headersOf(source), columns = headers.length ? headers : ['Sin registros'], count = Math.max(2, columns.length)
    const sheet = workbook.addWorksheet(sheetName(source.name, used), {
      views: [{ state: 'frozen', ySplit: HEADER_ROW, showGridLines: false }],
      pageSetup: { orientation: count > 4 ? 'landscape' : 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: `1:${HEADER_ROW}`, margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 } },
      headerFooter: { oddFooter: '&LDIVOC · Reporte&C&P de &N&R' + REPORT_DOCUMENT_TEMPLATE_VERSION },
    })
    sheet.properties.defaultRowHeight = 22
    for (let c = 1; c <= count; c++) {
      const key = columns[c - 1]
      const length = key ? Math.max(key.length, ...source.rows.slice(0, 200).map(row => display(row[key]).length)) : 18
      sheet.getColumn(c).width = Math.max(16, Math.min(44, length + 3))
    }
    const banner = (row: number, value: string, size: number, color: string, fill?: string) => {
      sheet.mergeCells(row, 1, row, count)
      const cell = sheet.getCell(row, 1); cell.value = safeExcelValue(value)
      cell.font = { name: 'Arial', size, bold: row <= 2, color: { argb: color } }
      cell.alignment = { vertical: 'middle', wrapText: true, indent: 1 }
      if (fill) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fill } }
    }
    banner(1, '', 16, D.excel.navy)
    sheet.addImage(logo, { tl: { col: 0.15, row: 0.12 }, ext: { width: 120, height: 30 } })
    banner(2, dataset.title, 15, D.excel.navy); banner(3, source.name, 11, D.excel.ink)
    banner(4, `Generado: ${display(generated)} · Ciudad Juárez. Celdas de fecha/hora: UTC.`, 9, D.excel.muted)
    banner(5, Object.entries(dataset.filters).map(([k,v]) => `${filterNames[k] ?? k}: ${v}`).join('  ·  ') || 'Sin filtros adicionales', 9, D.excel.muted, D.excel.surface)
    const width = Array.from({ length: count }, (_, i) => sheet.getColumn(i + 1).width ?? 16).reduce((a,b) => a+b, 0)
    for (let r = 1; r <= 5; r++) sheet.getRow(r).height = Math.max(r < 3 ? 32 : 24, Math.ceil(String(sheet.getCell(r,1).value).length / Math.max(20, width * 0.75)) * (r < 3 ? 22 : 14) + 10)
    sheet.getRow(1).height = 38
    columns.forEach((header, i) => {
      const cell = sheet.getCell(HEADER_ROW, i + 1); cell.value = safeExcelValue(header)
      cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } }
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: D.excel.navy } }
      cell.alignment = { vertical: 'middle', wrapText: true }
    })
    sheet.getRow(HEADER_ROW).height = 34
    source.rows.forEach((row, index) => {
      const excelRow = sheet.getRow(HEADER_ROW + index + 1); let lines = 1
      columns.forEach((key, col) => {
        const value = row[key] ?? null, cell = excelRow.getCell(col + 1); cell.value = safeExcelValue(value)
        cell.font = { name: 'Arial', size: 10, color: { argb: D.excel.ink } }
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: index % 2 ? D.excel.surface : 'FFFFFFFF' } }
        cell.border = { bottom: { style: 'hair', color: { argb: D.excel.border } } }
        cell.alignment = { vertical: 'top', wrapText: true, horizontal: typeof value === 'number' ? 'right' : 'left' }
        if (value instanceof Date) cell.numFmt = 'dd/mm/yyyy hh:mm'
        else if (typeof value === 'number') cell.numFmt = Number.isInteger(value) ? '#,##0' : '#,##0.00############'
        lines = Math.max(lines, display(value).split('\n').reduce((sum, part) => sum + Math.max(1, Math.ceil(part.length / Math.max(8, (sheet.getColumn(col + 1).width ?? 16) - 2))), 0))
      })
      excelRow.height = Math.min(409, Math.max(24, lines * 14 + 8))
    })
    if (!source.rows.length) sheet.getCell(HEADER_ROW + 1, 1).value = 'Sin registros para los filtros seleccionados.'
    if (source.rows.length) sheet.autoFilter = { from: { row: HEADER_ROW, column: 1 }, to: { row: HEADER_ROW, column: columns.length } }
    sheet.pageSetup.printArea = `A1:${sheet.getColumn(count).letter}${Math.max(HEADER_ROW + 1, sheet.rowCount)}`
  }
  return Buffer.from(await workbook.xlsx.writeBuffer())
}

/** Wide tables continue in column groups; long cells continue without truncation. */
export async function renderPdf(dataset: ExportDataset): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'LETTER', layout: 'landscape', margins: { top: 32, left: 32, right: 32, bottom: 42 }, bufferPages: true,
      info: { Title: dataset.title, Author: 'DIVOC', Creator: `DIVOC · reportes ${REPORT_DOCUMENT_TEMPLATE_VERSION}`, Subject: 'Reporte operativo y administrativo' } })
    const chunks: Buffer[] = []; doc.on('data', chunk => chunks.push(Buffer.from(chunk))); doc.on('error', reject); doc.on('end', () => resolve(Buffer.concat(chunks)))
    const left = 32, width = doc.page.width - 64, bottom = doc.page.height - 48, generated = display(new Date())
    let y = 32
    const font = (size = 9, bold = false, color: string = D.ink) => doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(size).fillColor(color)
    const text = (value: string, x: number, top: number, w: number, size = 9, bold = false, color: string = D.ink, align: 'left' | 'right' = 'left') => {
      font(size, bold, color); doc.text(value, x, top, { width: w, lineBreak: false, align })
    }
    const wrap = (value: string, w: number, size = 9, bold = false): string[] => {
      font(size,bold); const result: string[] = []
      for (const paragraph of value.split(/\r?\n/)) {
        let line = ''
        for (const word of paragraph.split(/\s+/)) {
          if (line && doc.widthOfString(line + ' ' + word) > w) { result.push(line); line = '' }
          if (line) line += ' '
          for (const char of word) { if (line && doc.widthOfString(line + char) > w) { result.push(line); line = '' }; line += char }
        }
        result.push(line)
      }
      return result
    }
    const pageHeader = () => {
      drawDivocColorLogo(doc, left, 24, 105)
      const titleLines = wrap(dataset.title, width - 150, 16, true)
      titleLines.forEach((line,i) => text(line, left + 150, 28 + i * 20, width - 150, 16,true,D.navy))
      y = Math.max(86, 36 + titleLines.length * 20)
      text(`Generado: ${generated} · Hora de Ciudad Juárez`, left, y, width, 8,false,D.muted); y += 19
      doc.moveTo(left,y).lineTo(left+width,y).lineWidth(1).strokeColor(D.navy).stroke(); y += 14
    }
    const nextPage = () => { doc.addPage(); pageHeader() }
    const ensure = (height: number) => { if (y + height > bottom) nextPage() }
    const section = (label: string) => {
      for (const line of wrap(label,width-24,10,true)) {
        ensure(30); doc.rect(left,y,width,26).fill(D.surface); doc.rect(left,y+6,3,14).fill(D.navy)
        text(line,left+12,y+7,width-24,10,true,D.navy); y+=26
      }; y+=8
    }
    const panel = (label: string, entries: Array<[string, ExportCell]>) => {
      if (!entries.length) return
      section(label)
      for (const [key,value] of entries) {
        for (const line of wrap(`${key}: ${display(value)}`, width-24)) { ensure(16); text(line,left+12,y,width-24); y+=14 }; y+=5
      }; y+=8
    }
    pageHeader()
    panel('Filtros aplicados',Object.entries(dataset.filters).map(([k,v]) => [filterNames[k] ?? k,v]))
    panel('Resumen del reporte',Object.entries(dataset.summary))
    for (const source of dataset.sheets) {
      const headers = headersOf(source)
      if (!source.rows.length || !headers.length) { ensure(65);section(source.name);text('Sin registros para los filtros seleccionados.',left+12,y,width-24,9,false,D.muted);y+=30;continue }
      const groups: string[][] = []
      if (headers.length <= 6) groups.push(headers)
      else for (let i=1;i<headers.length;i+=5) groups.push([headers[0]!,...headers.slice(i,i+5)])
      for (const [groupIndex,columns] of groups.entries()) {
        if (groupIndex) nextPage()
        const label = source.name + (groups.length > 1 ? ` · Columnas ${groupIndex+1} de ${groups.length} · Referencia: primera columna y fila` : '')
        const numberWidth = 32, columnWidth = (width-numberWidth)/columns.length
        const headLines = columns.map(h=>wrap(h,columnWidth-12,8,true)), headHeight = Math.max(30,Math.max(...headLines.map(l=>l.length))*11+12)
        const drawHeader = () => {
          section(label); doc.rect(left,y,width,headHeight).fill(D.navy)
          text('Fila',left+5,y+7,numberWidth-8,8,true,'#FFFFFF')
          headLines.forEach((lines,i)=>lines.forEach((line,j)=>text(line,left+numberWidth+i*columnWidth+6,y+7+j*11,columnWidth-12,8,true,'#FFFFFF'))); y+=headHeight
        }
        ensure(46+headHeight+25); drawHeader()
        for (const [rowIndex,row] of source.rows.entries()) {
          const lines = columns.map(h=>wrap(display(row[h]),columnWidth-12,8)), lineCount = Math.max(...lines.map(l=>l.length)); let offset=0
          while (offset<lineCount) {
            let capacity=Math.floor((bottom-y-12)/11)
            if (capacity<1) { nextPage();drawHeader();capacity=Math.floor((bottom-y-12)/11) }
            const take=Math.min(lineCount-offset,capacity), height=take*11+12
            doc.rect(left,y,width,height).fill(rowIndex%2?D.surface:'#FFFFFF')
            text(String(rowIndex+1)+(offset?' +':''),left+5,y+6,numberWidth-8,7,false,D.muted)
            columns.forEach((h,i)=>lines[i]!.slice(offset,offset+take).forEach((line,j)=>text(line,left+numberWidth+i*columnWidth+6,y+6+j*11,columnWidth-12,8,false,D.ink,typeof row[h]==='number'?'right':'left')))
            y+=height; doc.moveTo(left,y).lineTo(left+width,y).lineWidth(0.4).strokeColor(D.border).stroke(); offset+=take
            if(offset<lineCount){nextPage();drawHeader()}
          }
        }; y+=16
      }
    }
    const range=doc.bufferedPageRange()
    for(let i=0;i<range.count;i++){
      doc.switchToPage(range.start+i)
      // PDFKit otherwise creates a new page when text enters the footer margin.
      const margin = doc.page.margins.bottom
      doc.page.margins.bottom = 0
      text(`DIVOC · Reportes · ${REPORT_DOCUMENT_TEMPLATE_VERSION}`,left,doc.page.height-26,width/2,7,false,D.muted)
      text(`Página ${i+1} de ${range.count}`,left+width/2,doc.page.height-26,width/2,7,false,D.muted,'right')
      doc.page.margins.bottom = margin
    }
    doc.end()
  })
}
