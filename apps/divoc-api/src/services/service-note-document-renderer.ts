import PDFDocument from 'pdfkit'
import type { ExportCell, ExportDataset, ExportRow } from './export-renderer'

export const SERVICE_NOTE_DOCUMENT_TEMPLATE_VERSION = '2026.09.1' as const

const NAVY = '#12233F'
const GOLD = '#A87419'
const INK = '#172033'
const MUTED = '#5B6473'
const BORDER = '#D8DEE8'
const SURFACE = '#F5F7FA'
const SUCCESS = '#176B4D'
const DANGER = '#A13D3D'
const PAGE = { margin: 42, footerTop: 750 }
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
      [process.env.QUOTE_ISSUER_EMAIL ?? process.env.QUOTE_EMAIL_FROM, process.env.QUOTE_ISSUER_PHONE]
        .filter(Boolean)
        .join(' · ') || null,
    ].filter((line): line is string => Boolean(line)),
  }
}

function rowKey(row: ExportRow): string {
  return `${asText(row.Tramo, '')}|${asText(row.Folio, '')}|${asText(row.Pasajero, '')}`
}

/**
 * Official customer-facing service-note renderer. The source dataset remains the
 * same one used by XLSX exports, while the PDF gets the COT document hierarchy.
 */
export async function renderServiceNotePdf(dataset: ExportDataset): Promise<Buffer> {
  const summary = dataset.summary
  const financialRows = dataset.sheets.find(sheet => sheet.name === 'Desglose financiero')?.rows ?? []
  const routeRows = dataset.sheets.find(sheet => sheet.name === 'Rutas y pasajeros')?.rows ?? []
  const routesByLine = new Map(routeRows.map(row => [rowKey(row), row]))
  const currency = asText(summary.Moneda, 'MXN')
  const folio = dataset.filename.replace(/^nota-/, '')
  const version = asText(summary['Versión'], '1')
  const statusKey = asText(summary.Estado, 'issued')
  const issuer = issuerLines()

  return new Promise((resolve, reject) => {
    const issuedAt = summary['Emisión'] instanceof Date
      ? summary['Emisión'] as Date
      : new Date(asText(summary['Emisión'], ''))
    const doc = new PDFDocument({
      size: 'LETTER',
      layout: 'portrait',
      margins: { top: PAGE.margin, right: PAGE.margin, bottom: PAGE.margin + 14, left: PAGE.margin },
      bufferPages: true,
      tagged: true,
      lang: 'es-MX',
      displayTitle: true,
      pdfVersion: '1.7',
      info: {
        Title: `Nota de servicio ${folio}`,
        Author: issuer.legalName,
        Subject: `Cierre financiero del servicio ${asText(summary.Servicio)}`,
        Keywords: `DIVOC, nota de servicio, cierre financiero, ${folio}, ${asText(summary.Servicio)}`,
        Creator: `DIVOC · plantilla ${SERVICE_NOTE_DOCUMENT_TEMPLATE_VERSION}`,
        Producer: 'DIVOC',
        ...(!Number.isNaN(issuedAt.getTime()) && { CreationDate: issuedAt }),
      },
    })
    const chunks: Buffer[] = []
    doc.on('data', chunk => chunks.push(Buffer.from(chunk)))
    doc.on('error', reject)
    doc.on('end', () => resolve(Buffer.concat(chunks)))

    const root = doc.struct('Document', { lang: 'es-MX' })
    doc.addStructure(root)
    const contentWidth = doc.page.width - PAGE.margin * 2

    const text = (
      value: string,
      x: number,
      y: number,
      options: PDFKit.Mixins.TextOptions & { tag?: string } = {},
    ) => {
      const { tag = 'P', ...textOptions } = options
      doc.text(value, x, y, { ...textOptions, structParent: root, structType: tag })
    }

    const ensureSpace = (height: number) => {
      if (doc.y + height <= PAGE.footerTop - 4) return
      doc.addPage()
    }

    const sectionTitle = (label: string) => {
      ensureSpace(30)
      const y = doc.y
      doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(11)
      text(label, PAGE.margin, y, { width: contentWidth, tag: 'H2' })
      doc.moveTo(PAGE.margin, y + 14).lineTo(PAGE.margin + contentWidth, y + 14).strokeColor(BORDER).lineWidth(0.7).stroke()
      doc.y = y + 19
    }

    const drawContinuationHeader = () => {
      const y = PAGE.margin
      doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(13)
      text('DIVOC', PAGE.margin, y, { width: 80, tag: 'H1' })
      doc.fillColor(MUTED).font('Helvetica').fontSize(8.5)
      text(`Nota de servicio ${folio} · continuación`, PAGE.margin + 90, y + 2, {
        width: contentWidth - 90,
        align: 'right',
      })
      doc.moveTo(PAGE.margin, y + 22).lineTo(PAGE.margin + contentWidth, y + 22).strokeColor(BORDER).lineWidth(0.7).stroke()
      doc.y = y + 34
    }

    doc.on('pageAdded', drawContinuationHeader)

    const headerY = PAGE.margin
    doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(20)
    text('DIVOC', PAGE.margin, headerY, { width: 100, tag: 'H1' })
    doc.fillColor(MUTED).font('Helvetica').fontSize(8.5)
    text('Movilidad corporativa', PAGE.margin, headerY + 24, { width: 180 })
    doc.fillColor(INK).font('Helvetica-Bold').fontSize(13)
    text('NOTA DE SERVICIO', 300, headerY, { width: 270, align: 'right', tag: 'H1' })
    doc.fillColor(MUTED).font('Helvetica').fontSize(8.5)
    text(`${folio} · Versión ${version}`, 300, headerY + 22, { width: 270, align: 'right' })
    doc.moveTo(PAGE.margin, headerY + 48).lineTo(PAGE.margin + contentWidth, headerY + 48).strokeColor(GOLD).lineWidth(1.6).stroke()
    doc.y = headerY + 62

    const summaryY = doc.y
    const summaryHeight = 80
    doc.roundedRect(PAGE.margin, summaryY, contentWidth, summaryHeight, 4).fillAndStroke(SURFACE, BORDER)
    doc.fillColor(MUTED).font('Helvetica-Bold').fontSize(8)
    text('TOTAL DEL CIERRE FINANCIERO', PAGE.margin + 16, summaryY + 14, { width: 245 })
    doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(22)
    text(money(summary.Total, currency), PAGE.margin + 16, summaryY + 31, { width: 285 })

    doc.fillColor(statusKey === 'cancelled' ? DANGER : SUCCESS).font('Helvetica-Bold').fontSize(9)
    text(statusLabels[statusKey] ?? statusKey, 370, summaryY + 15, { width: 184, align: 'right' })
    doc.fillColor(MUTED).font('Helvetica').fontSize(8.5)
    text(`Emitida: ${dateTime(summary['Emisión'])}`, 315, summaryY + 34, { width: 239, align: 'right' })
    text(`Servicio: ${asText(summary.Servicio)}`, 315, summaryY + 48, { width: 239, align: 'right' })
    text(`Alcance: ${asText(summary.Alcance)}`, 315, summaryY + 62, { width: 239, align: 'right' })
    doc.y = summaryY + summaryHeight + 10

    sectionTitle('Emisor y receptor')
    const partiesY = doc.y
    const partyWidth = (contentWidth - 18) / 2
    const issuerHeight = Math.max(54, 31 + issuer.details.length * 12)
    const recipientDetails = [
      asText(summary.RFC, '') ? `RFC ${asText(summary.RFC)}` : null,
      asText(summary.Pasajero, '') ? `Pasajero: ${asText(summary.Pasajero)}` : null,
      `Documento: ${asText(summary.Alcance)}`,
    ].filter((line): line is string => Boolean(line))
    const partyHeight = Math.max(issuerHeight, 31 + recipientDetails.length * 12)

    const drawParty = (label: string, name: string, details: string[], x: number) => {
      doc.fillColor(MUTED).font('Helvetica-Bold').fontSize(8)
      text(label.toUpperCase(), x, partiesY, { width: partyWidth })
      doc.fillColor(INK).font('Helvetica-Bold').fontSize(10)
      text(name, x, partiesY + 15, { width: partyWidth })
      doc.fillColor(MUTED).font('Helvetica').fontSize(8.5)
      text(details.join('\n'), x, partiesY + 31, { width: partyWidth, lineGap: 2 })
    }
    drawParty('Emitido por', issuer.legalName, issuer.details, PAGE.margin)
    drawParty('Receptor', asText(summary.Receptor, 'Público general'), recipientDetails, PAGE.margin + partyWidth + 18)
    doc.y = partiesY + partyHeight

    sectionTitle('Resumen financiero')
    const gap = 14
    const cardWidth = (contentWidth - gap) / 2
    const cardHeight = 133
    const financialY = doc.y

    const drawFinancialCard = (
      title: string,
      rows: Array<[string, ExportCell | undefined, boolean?]>,
      x: number,
    ) => {
      doc.roundedRect(x, financialY, cardWidth, cardHeight, 4).fillAndStroke(SURFACE, BORDER)
      doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(9)
      text(title, x + 12, financialY + 11, { width: cardWidth - 24, tag: 'H3' })
      let rowY = financialY + 32
      for (const [label, value, strong] of rows) {
        if (strong) {
          doc.moveTo(x + 12, rowY - 5).lineTo(x + cardWidth - 12, rowY - 5).strokeColor(BORDER).lineWidth(0.7).stroke()
        }
        doc.fillColor(strong ? NAVY : INK).font(strong ? 'Helvetica-Bold' : 'Helvetica').fontSize(strong ? 9.5 : 8.5)
        text(label, x + 12, rowY, { width: cardWidth - 104 })
        text(money(value, currency), x + cardWidth - 112, rowY, { width: 100, align: 'right' })
        rowY += strong ? 20 : 17
      }
    }

    drawFinancialCard('CONCILIACIÓN DEL SERVICIO', [
      ['Presupuesto', summary.Presupuesto],
      ['Tiempo de espera', summary.WT],
      ['Ajustes', summary.Ajuste],
      ['Tarifa cerrada', summary.Tarifa, true],
    ], PAGE.margin)
    drawFinancialCard('COMPOSICIÓN DEL COBRO', [
      ['Tarifa', summary.Tarifa],
      ['Propinas', summary.Propinas],
      ['Cargo de servicio', summary['Cargo de servicio']],
      ['Recargo fuera de horario', summary['Recargo FdH']],
      ['IVA', summary.IVA],
      ['Total', summary.Total, true],
    ], PAGE.margin + cardWidth + gap)
    doc.y = financialY + cardHeight + 10

    sectionTitle('Detalle del servicio')
    if (financialRows.length === 0) {
      doc.fillColor(MUTED).font('Helvetica').fontSize(9)
      text('Sin tramos registrados.', PAGE.margin, doc.y, { width: contentWidth })
      doc.y += 20
    }

    for (const financial of financialRows) {
      const route = routesByLine.get(rowKey(financial)) ?? {}
      const routeText = `Origen: ${asText(route.Origen)}\nDestino: ${asText(route.Destino)}`
      doc.font('Helvetica').fontSize(8.5)
      const routeHeight = doc.heightOfString(routeText, { width: contentWidth - 28, lineGap: 2 })
      // Reserve an independent band for the monetary detail so long addresses
      // never collide with the divider or amounts below them.
      const blockHeight = Math.max(132, 102 + routeHeight)
      ensureSpace(blockHeight + 8)
      const y = doc.y
      doc.roundedRect(PAGE.margin, y, contentWidth, blockHeight, 4).strokeColor(BORDER).lineWidth(0.7).stroke()

      doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(10)
      text(`Tramo ${asText(financial.Tramo)} · ${asText(financial.Folio)}`, PAGE.margin + 14, y + 12, { width: 310, tag: 'H3' })
      doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(10)
      text(money(financial.Total, currency), PAGE.margin + 358, y + 12, { width: 140, align: 'right' })
      doc.fillColor(MUTED).font('Helvetica').fontSize(8.2)
      text(dateTime(route.Fecha), PAGE.margin + 14, y + 29, { width: 235 })
      const terminalStatus = asText(financial.Estado)
      text(terminalStatusLabels[terminalStatus] ?? terminalStatus, PAGE.margin + 260, y + 29, { width: 238, align: 'right' })
      doc.fillColor(INK).font('Helvetica').fontSize(8.5)
      text(`Pasajero: ${asText(route.Pasajero)}`, PAGE.margin + 14, y + 45, { width: contentWidth - 28 })
      text(routeText, PAGE.margin + 14, y + 60, { width: contentWidth - 28, lineGap: 2 })

      const valuesY = y + blockHeight - 32
      doc.moveTo(PAGE.margin + 14, valuesY - 7).lineTo(PAGE.margin + contentWidth - 14, valuesY - 7).strokeColor(BORDER).lineWidth(0.5).stroke()
      const detailValues: Array<[string, ExportCell | undefined]> = [
        ['Tarifa', financial.Tarifa],
        ['Espera', financial.WT],
        ['Ajuste', financial.Ajuste],
        ['IVA', financial.IVA],
        ['Total', financial.Total],
      ]
      const detailWidth = (contentWidth - 28) / detailValues.length
      detailValues.forEach(([label, value], index) => {
        const x = PAGE.margin + 14 + index * detailWidth
        doc.fillColor(MUTED).font('Helvetica-Bold').fontSize(6.8)
        text(label.toUpperCase(), x, valuesY, { width: detailWidth - 8 })
        doc.fillColor(index === detailValues.length - 1 ? NAVY : INK).font('Helvetica-Bold').fontSize(8)
        text(money(value, currency), x, valuesY + 10, { width: detailWidth - 8 })
      })
      doc.y = y + blockHeight + 6
    }

    ensureSpace(65)
    const auditY = doc.y + 2
    doc.moveTo(PAGE.margin, auditY).lineTo(PAGE.margin + contentWidth, auditY).strokeColor(BORDER).lineWidth(0.7).stroke()
    doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(9)
    text('Trazabilidad del cierre', PAGE.margin, auditY + 8, { width: 180, tag: 'H2' })
    doc.fillColor(MUTED).font('Helvetica').fontSize(7.8)
    text(`Emitida por ${asText(summary['Emitió'])} · ${dateTime(summary['Emisión'])}`, PAGE.margin + 180, auditY + 9, {
      width: contentWidth - 180,
      align: 'right',
    })
    doc.fillColor(statusKey === 'cancelled' ? DANGER : SUCCESS).font('Helvetica-Bold').fontSize(8.5)
    text(`Estado documental: ${statusLabels[statusKey] ?? statusKey}`, PAGE.margin, auditY + 27, { width: contentWidth })
    doc.fillColor(MUTED).font('Helvetica').fontSize(7.5)
    text('Documento de cierre financiero del servicio. No sustituye al CFDI ni acredita por sí solo el pago.', PAGE.margin, auditY + 44, { width: contentWidth })

    const range = doc.bufferedPageRange()
    for (let index = 0; index < range.count; index += 1) {
      doc.switchToPage(range.start + index)
      const footerY = doc.page.height - 29
      doc.save()
      doc.page.margins.bottom = 0
      doc.moveTo(PAGE.margin, footerY - 8).lineTo(PAGE.margin + contentWidth, footerY - 8).strokeColor(BORDER).lineWidth(0.5).stroke()
      doc.fillColor(MUTED).font('Helvetica').fontSize(7.5)
      doc.text(`${folio} · Versión ${version} · Plantilla ${SERVICE_NOTE_DOCUMENT_TEMPLATE_VERSION}`, PAGE.margin, footerY, {
        width: contentWidth / 2,
        lineBreak: false,
        structParent: root,
        structType: 'P',
      })
      doc.text(`Página ${index + 1} de ${range.count}`, PAGE.margin + contentWidth / 2, footerY, {
        width: contentWidth / 2,
        align: 'right',
        lineBreak: false,
        structParent: root,
        structType: 'P',
      })
      doc.restore()
    }

    doc.end()
  })
}
