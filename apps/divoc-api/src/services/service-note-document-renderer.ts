import { commercialDocumentEmail } from './commercial-document-contact'
import PDFDocument from 'pdfkit'
import { drawDivocLogo } from '../assets/divoc-logo'
import type { ExportCell, ExportDataset, ExportRow } from './export-renderer'

export const SERVICE_NOTE_DOCUMENT_TEMPLATE_VERSION = '2026.10.2' as const

const NAVY = '#102A46'
const BLUE = '#DEECF8'
const INK = '#17283D'
const MUTED = '#526477'
const BORDER = '#DCE3EA'
const SURFACE = '#EDF2F6'
const DANGER = '#A13D3D'
const LEFT = 32
const WIDTH = 548
const BOTTOM = 714
const TIME_ZONE = 'America/Ciudad_Juarez'

const statusLabels: Record<string, string> = {
  issued: 'Emitida',
  cancelled: 'Cancelada',
}

const terminalStatusLabels: Record<string, string> = {
  completed: 'Ejecutado',
  cancelled: 'Cancelado',
  no_show: 'No presentado',
}

function asText(value: ExportCell | undefined, fallback = '—'): string {
  if (value === null || value === undefined || value === '') return fallback
  if (value instanceof Date) return value.toISOString()
  return String(value)
}

function asNumber(value: ExportCell | undefined): number {
  const numeric = Number(value ?? 0)
  return Number.isFinite(numeric) ? numeric : 0
}

function money(value: ExportCell | undefined, currency: string): string {
  return `${new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(asNumber(value))} ${currency}`
}

function dateTime(value: ExportCell | undefined): string {
  const date = value instanceof Date ? value : new Date(asText(value, ''))
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('es-MX', {
    dateStyle: 'medium',
    timeStyle: 'short',
    hour12: false,
    timeZone: TIME_ZONE,
  }).format(date)
}

function issuerLines(): { legalName: string; details: string[] } {
  const legalName = process.env.QUOTE_ISSUER_LEGAL_NAME ?? 'DIVOC'
  const commercialName = process.env.QUOTE_ISSUER_COMMERCIAL_NAME
  return {
    legalName,
    details: [
      commercialName && commercialName !== legalName ? commercialName : null,
      process.env.QUOTE_ISSUER_RFC ? `RFC ${process.env.QUOTE_ISSUER_RFC}` : null,
      process.env.QUOTE_ISSUER_ADDRESS,
      [commercialDocumentEmail(), process.env.QUOTE_ISSUER_PHONE]
        .filter(Boolean)
        .join(' · ') || null,
    ].filter((line): line is string => Boolean(line)),
  }
}

function rowKey(row: ExportRow): string {
  return `${asText(row.Tramo, '')}|${asText(row.Folio, '')}|${asText(row.Pasajero, '')}`
}

/** Presentation only: all financial values come from the existing export dataset. */
export async function renderServiceNotePdf(dataset: ExportDataset): Promise<Buffer> {
  const summary = dataset.summary
  const financialRows = dataset.sheets.find(sheet => sheet.name === 'Desglose financiero')?.rows ?? []
  const routeRows = dataset.sheets.find(sheet => sheet.name === 'Rutas y pasajeros')?.rows ?? []
  const routesByLine = new Map(routeRows.map(row => [rowKey(row), row]))
  const currency = asText(summary.Moneda, 'MXN')
  const folio = dataset.filename.replace(/^nota-/, '')
  const version = asText(summary['Versión'], '1')
  const statusKey = asText(summary.Estado, 'issued')
  const status = statusLabels[statusKey] ?? statusKey
  const issuer = issuerLines()
  const amount = (value: ExportCell | undefined) => money(value, currency).replace(new RegExp(` ${currency}$`), '')

  return new Promise((resolve, reject) => {
    const issuedAt = new Date(asText(summary['Emisión'], ''))
    const doc = new PDFDocument({
      size: 'LETTER', margins: { top: LEFT, left: LEFT, right: LEFT, bottom: 78 },
      bufferPages: true, tagged: true, lang: 'es-MX', displayTitle: true, pdfVersion: '1.7',
      info: {
        Title: `Nota de servicio ${folio}`, Author: issuer.legalName,
        Subject: `Cierre financiero del servicio ${asText(summary.Servicio)}`,
        Keywords: `DIVOC, nota de servicio, cierre financiero, ${folio}, ${asText(summary.Servicio)}`,
        Creator: `DIVOC · plantilla ${SERVICE_NOTE_DOCUMENT_TEMPLATE_VERSION}`, Producer: 'DIVOC',
        ...(!Number.isNaN(issuedAt.getTime()) && { CreationDate: issuedAt }),
      },
    })
    const chunks: Buffer[] = []
    doc.on('data', chunk => chunks.push(Buffer.from(chunk)))
    doc.on('error', reject)
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    const root = doc.struct('Document', { lang: 'es-MX' })
    doc.addStructure(root)
    const font = (size = 9, bold = false, color = INK) => doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(size).fillColor(color)
    const measure = (value: string, width: number, size = 9) => {
      font(size)
      return doc.heightOfString(value, { width, lineGap: 2 })
    }
    const text = (value: string, x: number, y: number, width: number, size = 9, bold = false, color = INK, align: 'left' | 'right' = 'left', tag = 'P') => {
      font(size, bold, color)
      doc.text(value, x, y, { width, lineGap: 2, align, structParent: root, structType: tag })
    }
    const rule = (y: number, x = LEFT, width = WIDTH, color = BORDER) => doc.moveTo(x, y).lineTo(x + width, y).lineWidth(0.6).strokeColor(color).stroke()
    let cursor = LEFT
    const nextPage = () => {
      doc.addPage()
      drawDivocLogo(doc, LEFT, LEFT, 58)
      text(`Nota de servicio ${folio} · continuación`, LEFT + 100, LEFT + 5, WIDTH - 100, 8, false, MUTED, 'right')
      rule(LEFT + 28, LEFT, WIDTH, NAVY)
      cursor = LEFT + 40
    }
    const ensure = (height: number) => { if (cursor + height > BOTTOM) nextPage() }
    const title = (label: string, x: number, y: number, width: number) => {
      doc.rect(x, y, width, 25).fill(SURFACE)
      doc.rect(x, y + 6, 3, 13).fill(NAVY)
      text(label.toUpperCase(), x + 12, y + 8, width - 24, 9, true, NAVY, 'left', 'H2')
    }
    const wrap = (value: string, width: number, size = 8, bold = false): string[] => {
      font(size, bold)
      const result: string[] = []
      for (const paragraph of value.split('\n')) {
        let line = ''
        for (const word of paragraph.split(/\s+/)) {
          const separator = line ? ' ' : ''
          if (line && doc.widthOfString(line + separator + word) > width) { result.push(line); line = '' }
          if (line) line += ' '
          for (const char of word) {
            if (doc.widthOfString(line + char) > width) { result.push(line); line = '' }
            line += char
          }
        }
        result.push(line)
      }
      return result
    }
    const panel = (label: string, values: string[]) => {
      const lines = values.flatMap(value => wrap(value, WIDTH - 24, 9))
      while (lines.length) {
        ensure(64)
        const part = lines.splice(0, Math.max(1, Math.floor((BOTTOM - cursor - 40) / 13)))
        const height = 40 + part.length * 13
        doc.rect(LEFT, cursor, WIDTH, height).lineWidth(0.6).strokeColor(BORDER).stroke()
        title(label, LEFT, cursor, WIDTH)
        part.forEach((line, index) => text(line, LEFT + 12, cursor + 33 + index * 13, WIDTH - 24))
        cursor += height + 10
        if (lines.length) nextPage()
      }
    }

    drawDivocLogo(doc, LEFT, cursor, 150)
    const issuerText = [issuer.legalName, ...issuer.details].join('\n')
    const issuerHeight = measure(issuerText, 280, 8)
    // Very long issuer addresses use a paginated panel instead of covering the title.
    if (issuerHeight <= 100) text(issuerText, LEFT + 268, cursor + 2, 280, 8, false, MUTED, 'right')
    cursor += Math.max(67, issuerHeight <= 100 ? issuerHeight + 12 : 0)
    rule(cursor, LEFT, WIDTH, NAVY)
    cursor += 15
    text('NOTA DE SERVICIO', LEFT, cursor, 330, 23, true, NAVY, 'left', 'H1')
    text('CIERRE FINANCIERO DEL SERVICIO', LEFT + 1, cursor + 30, 330, 8, false, MUTED)
    text(status, LEFT + 1, cursor + 44, 330, 8, true, statusKey === 'cancelled' ? DANGER : NAVY)
    const metadata = `Folio: ${folio}\nVersión: V${version}\nFecha de emisión: ${dateTime(summary['Emisión'])}`
    text(metadata, LEFT + 345, cursor, WIDTH - 345, 8)
    cursor += Math.max(64, measure(metadata, WIDTH - 345, 8) + 12)
    if (issuerHeight > 100) panel('Emisor', [issuerText])

    const recipient = [asText(summary.Receptor, 'Público general'),
      asText(summary.RFC, '') ? `RFC ${asText(summary.RFC)}` : null,
      asText(summary.Pasajero, '') ? `Pasajero: ${asText(summary.Pasajero)}` : null,
    ].filter((value): value is string => Boolean(value))
    const service = [`Servicio: ${asText(summary.Servicio)}`, `Alcance: ${asText(summary.Alcance)}`]
    const half = (WIDTH - 12) / 2
    const partiesHeight = 44 + Math.max(measure(recipient.join('\n'), half - 24), measure(service.join('\n'), half - 24))
    if (partiesHeight > 220) {
      panel('Receptor', recipient)
      panel('Información del servicio', service)
    } else {
      ensure(partiesHeight)
      for (const [index, label, values] of [[0, 'Receptor', recipient], [1, 'Información del servicio', service]] as const) {
        const x = LEFT + index * (half + 12)
        doc.rect(x, cursor, half, partiesHeight).lineWidth(0.6).strokeColor(BORDER).stroke()
        title(label, x, cursor, half)
        text(values.join('\n'), x + 12, cursor + 34, half - 24)
      }
      cursor += partiesHeight + 10
    }

    const widths = [24, 74, 230, 70, 70, 80]
    const tableHeader = () => {
      ensure(91)
      title('Detalle del servicio', LEFT, cursor, WIDTH)
      cursor += 25
      doc.rect(LEFT, cursor, WIDTH, 29).fill(NAVY)
      let x = LEFT
      const labels = ['#', 'FECHA', 'SERVICIO / RUTA', `TARIFA (${currency})`, `IVA (${currency})`, `TOTAL (${currency})`]
      labels.forEach((label, index) => { text(label, x + 6, cursor + 8, widths[index]! - 12, 7, true, '#FFFFFF'); x += widths[index]! })
      cursor += 29
    }
    if (!financialRows.length) panel('Detalle del servicio', ['Sin tramos registrados.'])
    else tableHeader()
    for (const financial of financialRows) {
      const route = routesByLine.get(rowKey(financial)) ?? {}
      const terminal = asText(financial.Estado)
      const description = `${asText(financial['Desglose foráneo del tramo'], '')}${financial['Desglose foráneo del tramo'] ? '\n' : ''}${asText(financial.Folio)} · ${terminalStatusLabels[terminal] ?? terminal}\nPasajero: ${asText(route.Pasajero, asText(financial.Pasajero))}\nOrigen: ${asText(route.Origen)}\nDestino: ${asText(route.Destino)}\nEspera: ${amount(financial.WT)} · Ajuste: ${amount(financial.Ajuste)}`
      const cells = [asText(financial.Tramo), dateTime(route.Fecha), description, amount(financial.Tarifa), amount(financial.IVA), amount(financial.Total)]
        .map((value, index) => wrap(value, widths[index]! - 12, 8, index === 5))
      let remaining = Math.max(...cells.map(cell => cell.length))
      let offset = 0
      while (remaining > 0) {
        if (cursor + Math.min(remaining * 12 + 14, 110) > BOTTOM) { nextPage(); tableHeader() }
        const count = Math.min(remaining, Math.floor((BOTTOM - cursor - 14) / 12))
        const height = count * 12 + 14
        let x = LEFT
        cells.forEach((cell, index) => {
          doc.rect(x, cursor, widths[index]!, height).lineWidth(0.5).fillAndStroke(asNumber(financial.Tramo) % 2 === 0 ? '#F8FAFC' : '#FFFFFF', BORDER)
          cell.slice(offset, offset + count).forEach((line, rowIndex) => text(line, x + 6, cursor + 7 + rowIndex * 12, widths[index]! - 12, 8, index === 5, INK, index >= 3 ? 'right' : 'left'))
          x += widths[index]!
        })
        cursor += height
        offset += count
        remaining -= count
        if (remaining) { nextPage(); tableHeader() }
      }
    }
    cursor += 12

    const reconciliation: Array<[string, ExportCell | undefined]> = [
      ['Presupuesto', summary.Presupuesto], ['Tiempo de espera', summary.WT],
      ['Ajustes', summary.Ajuste], ['Tarifa cerrada', summary.Tarifa],
    ]
    const charges: Array<[string, ExportCell | undefined]> = [
      ['Tarifa', summary.Tarifa], ['Propinas', summary.Propinas], ['Cargo de servicio', summary['Cargo de servicio']],
      ['Recargo fuera de horario', summary['Recargo FdH']], ['IVA', summary.IVA],
    ]
    const cardHeight = 35 + charges.length * 20 + 52
    ensure(cardHeight)
    const top = cursor
    const financialCard = (label: string, values: typeof charges, x: number, withTotal: boolean) => {
      doc.rect(x, top, half, cardHeight).lineWidth(0.6).strokeColor(BORDER).stroke()
      title(label, x, top, half)
      let y = top + 35
      for (const [index, [name, value]] of values.entries()) {
        const strong = !withTotal && index === values.length - 1
        text(name, x + 12, y, half - 112, 8, strong)
        text(amount(value), x + half - 96, y, 84, 8, strong, INK, 'right')
        rule(y + 14, x + 12, half - 24)
        y += 20
      }
      if (withTotal) {
        doc.rect(x, y + 2, half, 50).fill(BLUE)
        text('TOTAL DEL CIERRE FINANCIERO', x + 12, y + 10, half - 24, 8, true, NAVY)
        const value = money(summary.Total, currency)
        let size = 17
        while (size > 9 && font(size, true).widthOfString(value) > half - 24) size -= 1
        text(value, x + 12, y + 25, half - 24, size, true, NAVY, 'right')
      }
    }
    financialCard('Conciliación del servicio', reconciliation, LEFT, false)
    financialCard('Composición del cobro', charges, LEFT + half + 12, true)
    cursor = top + cardHeight + 14
    const commercialConditions = dataset.sheets.find(sheet => sheet.name === 'Condiciones comerciales')?.rows ?? []
    if (commercialConditions.length) panel('Condiciones comerciales', commercialConditions.map(row => `${asText(row.Concepto)}: ${asText(row.Condición, '')}`))
    const auditLines = [
      `Emitida por ${asText(summary['Emitió'])} · ${dateTime(summary['Emisión'])}`,
      `Estado documental: ${status}`,
      'Documento de cierre financiero del servicio. No sustituye al CFDI ni acredita por sí solo el pago.',
    ].flatMap(value => wrap(value, WIDTH, 7.5))
    ensure(Math.min(23 + auditLines.length * 11, 90))
    rule(cursor)
    text('Trazabilidad del cierre', LEFT, cursor + 7, WIDTH, 8, true, NAVY, 'left', 'H2')
    cursor += 23
    for (const line of auditLines) {
      ensure(11)
      text(line, LEFT, cursor, WIDTH, 7.5, false, MUTED)
      cursor += 11
    }

    const pages = doc.bufferedPageRange()
    const contacts = [process.env.QUOTE_ISSUER_PHONE, commercialDocumentEmail()].filter(Boolean).join(' · ')
    for (let index = 0; index < pages.count; index += 1) {
      doc.switchToPage(pages.start + index)
      doc.page.margins.bottom = 0
      rule(737, LEFT, WIDTH, NAVY)
      drawDivocLogo(doc, LEFT, 744, 66)
      text(contacts, LEFT + 105, 746, WIDTH - 105, 7, false, MUTED, 'right')
      text(`${folio} · V${version} · Plantilla ${SERVICE_NOTE_DOCUMENT_TEMPLATE_VERSION}`, LEFT + 105, 760, WIDTH - 180, 6.5, false, MUTED)
      text(`Página ${index + 1} de ${pages.count}`, LEFT + WIDTH - 75, 760, 75, 7, false, MUTED, 'right')
    }
    doc.end()
  })
}
