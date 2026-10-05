import type { QuotePricingBreakdownView } from '@divoc/shared-types'
import type { QuoteAdvanceBasis } from './quote-advance-basis'
import PDFDocument from 'pdfkit'
import { renderLegacyQuoteDocument } from './quote-document-renderer-legacy'
import { drawDivocLogo } from '../assets/divoc-logo'
import { drawDivocColorLogo } from '../assets/divoc-color-logo'

export const QUOTE_DOCUMENT_SCHEMA_VERSION = 'quote-document.v1' as const
export const QUOTE_DOCUMENT_TEMPLATE_VERSION = '2026.10.1' as const

export interface QuotePartySnapshot {
  legalName: string
  commercialName?: string | null
  rfc?: string | null
  address?: string | null
  contactName?: string | null
  contactRole?: string | null
  email?: string | null
  phone?: string | null
}

export interface QuoteDocumentLineV1 {
  sequence: number
  reservationFolio: string
  scheduledAt: string
  passengerName: string
  pickup: string
  dropoff: string
  category: string | null
  passengers: number
  vehicleClass: string | null
  description: string
  quantity: string
  unit: string
  unitPrice: string
  amount: string
  waitingHours?: string
  quotedWaiting?: { version: 'registered-waiting.v1'; amount: string | null }
  pricingSnapshot?: Record<string, unknown> | null
}

export interface QuoteDocumentV1 {
  advancePaymentBasis?: QuoteAdvanceBasis
  schemaVersion: typeof QUOTE_DOCUMENT_SCHEMA_VERSION
  templateVersion: string
  quote: {
    id: string
    folio: string
    version: number
    status: string
    issuedAt: string
    validUntil: string
    currency: string
    locale: 'es-MX'
    timeZone: string
    itineraryFolio: string
  }
  issuer: QuotePartySnapshot
  customer: QuotePartySnapshot
  lines: QuoteDocumentLineV1[]
  totals: {
    subtotal: string
    discount: string
    taxes: Array<{ label: string; rate?: string | null; amount: string }>
    total: string
    taxDisclosure: string
    financialBreakdown?: {
      calculationVersion?: 'ordinary-quote.v2'
      serviceBaseAmount?: string
      nightBaseAmount?: string
      nightPercent?: string
      nightAmount?: string
      foraneoSegments?: QuotePricingBreakdownView['foraneoSegments']
      distanceTotal?: string
      foraneoConceptsTotal?: string
      tariffOnlyCost?: string
      baseTariffCost: string
      servicePercent: string
      serviceAmount: string
      serviceSubtotal: string
      tolls: string
      floorFee: string
      pets: string
      additionalPurchases: string
      additionalCostsSubtotal: string
      waitingTime: string
      preDiscountSubtotal?: string
      discount?: { type: 'none' | 'percentage' | 'fixed'; value: string; reason: string; amount: string }
      preTaxSubtotal: string
      vatPercent: string
      vatAmount: string
      invoiceTotal: string
    } | null
  }
  terms: {
    templateVersion?: number
    paymentTerms?: string | null
    inclusions: string[]
    exclusions: string[]
    cancellationPolicy?: string | null
    additionalCharges?: string | null
  }
  publishedBy: { name: string }
  acceptance?: {
    acceptedAt: string
    acceptedByName: string
    channel: string
  } | null
  verification?: {
    code: string
    url?: string | null
  } | null
}

const NAVY = '#102A46'
const INK = '#17283D'
const MUTED = '#526477'
const BORDER = '#DCE3EA'
const SURFACE = '#EDF2F6'
const BLUE = '#DEECF8'
const LEFT = 32
const WIDTH = 548
const BOTTOM = 714
const vehicleLabels: Record<string, string> = { sedan: 'Sedán', suv: 'SUV', van: 'Van', sprinter: 'Sprinter', bus: 'Autobús' }
const statusLabels: Record<string, string> = {
  published: 'Pendiente de aceptación', accepted: 'Aceptada', expired: 'Vencida', superseded: 'Sustituida', cancelled: 'Cancelada',
}

export async function renderQuoteDocument(document: QuoteDocumentV1): Promise<Buffer> {
  // Previously issued snapshots keep their original versioned presentation, including acceptance copies.
  if (![QUOTE_DOCUMENT_TEMPLATE_VERSION, '2026.09.5', '2026.09.4', '2026.09.3', '2026.09.2', '2026.09.1'].includes(document.templateVersion)) return renderLegacyQuoteDocument(document)
  const useOfficialLogo = document.templateVersion !== '2026.09.1'
  const drawLogo = document.templateVersion === QUOTE_DOCUMENT_TEMPLATE_VERSION ? drawDivocColorLogo : drawDivocLogo
  const additionalCostsBeforeService = [QUOTE_DOCUMENT_TEMPLATE_VERSION, '2026.09.5', '2026.09.4', '2026.09.3'].includes(document.templateVersion)
  const showDiscount = [QUOTE_DOCUMENT_TEMPLATE_VERSION, '2026.09.5', '2026.09.4'].includes(document.templateVersion)
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'LETTER', margins: { top: LEFT, left: LEFT, right: LEFT, bottom: 78 },
      bufferPages: true, tagged: true, lang: document.quote.locale, displayTitle: true, pdfVersion: '1.7',
      info: {
        Title: `Cotización ${document.quote.folio}`, Author: document.issuer.legalName,
        Subject: `Cotización del servicio ${document.quote.itineraryFolio}`,
        Keywords: `DIVOC, cotización, ${document.quote.folio}, ${document.quote.itineraryFolio}`,
        Creator: `DIVOC · plantilla ${document.templateVersion}`, Producer: 'DIVOC',
        CreationDate: new Date(document.quote.issuedAt),
      },
    })
    const chunks: Buffer[] = []
    doc.on('data', chunk => chunks.push(Buffer.from(chunk)))
    doc.on('error', reject)
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    const root = doc.struct('Document', { lang: document.quote.locale })
    doc.addStructure(root)
    const font = (size = 9, bold = false, color = INK) => doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(size).fillColor(color)
    const measure = (value: string, width: number, size = 9, bold = false) => {
      font(size, bold)
      return doc.heightOfString(value, { width, lineGap: 2 })
    }
    const text = (value: string, x: number, y: number, width: number, size = 9, bold = false, color = INK, align: 'left' | 'right' = 'left') => {
      font(size, bold, color)
      doc.text(value, x, y, { width, lineGap: 2, align, structParent: root, structType: 'P' })
    }
    const rule = (y: number, x = LEFT, width = WIDTH, color = BORDER) => doc.moveTo(x, y).lineTo(x + width, y).lineWidth(0.6).strokeColor(color).stroke()
    const amount = (value: string, currency = false) => `${new Intl.NumberFormat('es-MX', { style: 'currency', currency: document.quote.currency }).format(Number(value))}${currency ? ` ${document.quote.currency}` : ''}`
    const date = (value: string, withTime = false) => new Intl.DateTimeFormat('es-MX', {
      dateStyle: 'medium', ...(withTime ? { timeStyle: 'short' as const, hour12: false } : {}), timeZone: document.quote.timeZone,
    }).format(new Date(value))
    let cursor = LEFT
    const nextPage = () => {
      doc.addPage()
      if (useOfficialLogo) drawLogo(doc, LEFT, LEFT, 58)
      else text('DIVOC', LEFT, LEFT, 100, 19, true, NAVY)
      text(`Cotización ${document.quote.folio} · continuación`, LEFT + 110, LEFT + 5, WIDTH - 110, 8, false, MUTED, 'right')
      rule(LEFT + 28, LEFT, WIDTH, NAVY)
      cursor = LEFT + 40
    }
    const ensure = (height: number) => { if (cursor + height > BOTTOM) nextPage() }
    const title = (label: string, x: number, y: number, width: number) => {
      doc.rect(x, y, width, 25).fill(SURFACE)
      doc.rect(x, y + 6, 3, 13).fill(NAVY)
      text(label.toUpperCase(), x + 12, y + 8, width - 24, 9, true, NAVY)
    }
    // Each block is measured before drawing. Oversized free text is split without truncation.
    const wrap = (value: string, width: number, size = 9, bold = false): string[] => {
      font(size, bold)
      const result: string[] = []
      for (const paragraph of value.split('\n')) {
        let line = ''
        for (const word of paragraph.split(/\s+/)) {
          if (line && doc.widthOfString(`${line} ${word}`) > width) { result.push(line); line = '' }
          for (const char of word) {
            if (doc.widthOfString(line + char) > width) { result.push(line); line = '' }
            line += char
          }
          line += ' '
        }
        result.push(line.trimEnd())
      }
      return result
    }
    const fullPanel = (label: string, paragraphs: string[]) => {
      let rows = paragraphs.flatMap(value => [...wrap(value, WIDTH - 24), ''])
      while (rows.length) {
        ensure(65)
        const count = Math.max(1, Math.floor((BOTTOM - cursor - 37) / 13))
        const part = rows.splice(0, count)
        const height = 37 + part.length * 13
        doc.rect(LEFT, cursor, WIDTH, height).lineWidth(0.6).strokeColor(BORDER).stroke()
        title(label, LEFT, cursor, WIDTH)
        part.forEach((row, index) => text(row, LEFT + 12, cursor + 33 + index * 13, WIDTH - 24))
        cursor += height + 10
        if (rows.length) nextPage()
      }
    }

    const issuerDetails = [document.issuer.legalName,
      document.issuer.commercialName !== document.issuer.legalName ? document.issuer.commercialName : null,
      document.issuer.rfc ? `RFC ${document.issuer.rfc}` : null, document.issuer.address,
      document.issuer.contactName, document.issuer.contactRole, document.issuer.phone, document.issuer.email,
    ].filter((value): value is string => Boolean(value))
    if (useOfficialLogo) drawLogo(doc, LEFT, cursor, 150)
    else {
      text('DIVOC', LEFT, cursor, 205, 40, true, NAVY)
      text('Movilidad corporativa', LEFT + 2, cursor + 44, 200, 10, false, NAVY)
    }
    const issuerText = issuerDetails.join('\n')
    const headerHeight = Math.max(67, measure(issuerText, 280, 8) + 12)
    text(issuerText, LEFT + 268, cursor + 2, 280, 8, false, MUTED, 'right')
    cursor += headerHeight
    rule(cursor, LEFT, WIDTH, NAVY)
    cursor += 15
    text('COTIZACIÓN DE SERVICIO', LEFT, cursor, 345, 21, true, NAVY)
    text(`Servicio: ${document.quote.itineraryFolio}`, LEFT + 1, cursor + 29, 340, 9, false, MUTED)
    text(statusLabels[document.quote.status] ?? document.quote.status, LEFT + 1, cursor + 44, 340, 8, true, NAVY)
    const metadata = `Folio: ${document.quote.folio}\nVersión: V${document.quote.version}\nFecha de emisión: ${date(document.quote.issuedAt, true)}\nVálida hasta: ${date(document.quote.validUntil, true)}`
    text(metadata, LEFT + 357, cursor, 191, 8, false, INK)
    cursor += Math.max(65, measure(metadata, 191, 8) + 12)

    const customer = [document.customer.legalName,
      document.customer.commercialName !== document.customer.legalName ? document.customer.commercialName : null,
      document.customer.rfc ? `RFC ${document.customer.rfc}` : null, document.customer.address,
    ].filter((value): value is string => Boolean(value))
    const contact = [document.customer.contactName, document.customer.contactRole, document.customer.phone, document.customer.email]
      .filter((value): value is string => Boolean(value))
    const half = (WIDTH - 12) / 2
    const customerHeight = Math.max(measure(customer.join('\n'), half - 24), measure(contact.join('\n'), half - 24)) + 47
    if (customerHeight > 270) {
      fullPanel('Cliente', customer)
      if (contact.length) fullPanel('Contacto', contact)
    } else {
      ensure(customerHeight)
      for (const [index, label, values] of [[0, 'Cliente', customer], [1, 'Contacto', contact]] as const) {
        if (!values.length) continue
        const x = LEFT + index * (half + 12)
        doc.rect(x, cursor, half, customerHeight).lineWidth(0.6).strokeColor(BORDER).stroke()
        title(label, x, cursor, half)
        text(values.join('\n'), x + 12, cursor + 34, half - 24)
      }
      cursor += customerHeight + 10
    }
    const dates = document.lines.map(line => line.scheduledAt).sort()
    const serviceDates = dates.length ? [...new Set([date(dates[0]!), date(dates[dates.length - 1]!)])].join(' – ') : ''
    const passengerCounts = [...new Set(document.lines.map(line => line.passengers))]
    const units = [...new Set(document.lines.map(line => line.vehicleClass).filter((v): v is string => Boolean(v)))].map(v => vehicleLabels[v] ?? v)
    const info = [
      ['FECHA(S) DE SERVICIO', serviceDates, 244],
      [passengerCounts.length > 1 ? 'PASAJEROS POR TRAMO' : 'PASAJEROS', passengerCounts.length > 1 ? `${Math.min(...passengerCounts)} – ${Math.max(...passengerCounts)}` : passengerCounts.join(''), 140],
      ['TIPO DE UNIDAD', units.join(', '), 164],
    ] as const
    const infoHeight = 52 + Math.max(...info.map(([, value, width]) => measure(value, width - 24)))
    ensure(infoHeight)
    doc.rect(LEFT, cursor, WIDTH, infoHeight).lineWidth(0.6).strokeColor(BORDER).stroke()
    title('Información del servicio', LEFT, cursor, WIDTH)
    let infoX = LEFT
    for (const [label, value, width] of info) {
      text(label, infoX + 12, cursor + 34, width - 24, 7, true, NAVY)
      text(value, infoX + 12, cursor + 46, width - 24, 9)
      infoX += width
    }
    cursor += infoHeight + 10

    const widths = [24, 83, 222, 43, 88, 88]
    const tableHeader = () => {
      ensure(85)
      title('Detalle de servicios', LEFT, cursor, WIDTH)
      cursor += 25
      doc.rect(LEFT, cursor, WIDTH, 29).fill(NAVY)
      let x = LEFT
      const labels = ['#', 'FECHA', 'SERVICIO / RUTA', 'CANT.', `PRECIO UNIT. (${document.quote.currency})`, `IMPORTE (${document.quote.currency})`]
      labels.forEach((label, index) => { text(label, x + 6, cursor + 8, widths[index]! - 12, 7, true, '#FFFFFF'); x += widths[index]! })
      cursor += 29
    }
    tableHeader()
    document.lines.forEach(line => {
      const foraneo = document.totals.financialBreakdown?.foraneoSegments?.find(row => row.folio === line.reservationFolio)?.pricing
      const detail = foraneo ? `\nDistancia recorrida: ${foraneo.distanceKm} km × ${amount(String(foraneo.ratePerKm))}/km = ${amount(foraneo.distanceAmount)}${foraneo.concepts.map(item => `\n${item.description}: ${amount(String(item.amount))}`).join('')}` : ''
      const description = `${line.description}${detail}${line.vehicleClass ? ` · ${vehicleLabels[line.vehicleClass] ?? line.vehicleClass}` : ''}\nOrigen: ${line.pickup}\nDestino: ${line.dropoff}\n${line.passengerName} · ${line.passengers} pasajero${line.passengers === 1 ? '' : 's'}\n${line.reservationFolio}`
      const cells = [String(line.sequence), date(line.scheduledAt, true), description, `${line.quantity}\n${line.unit}`, amount(line.unitPrice), amount(line.amount)]
        .map((value, index) => wrap(value, widths[index]! - 12, 8, index === 5))
      let remaining = Math.max(...cells.map(cell => cell.length))
      let offset = 0
      while (remaining > 0) {
        const desired = remaining * 12 + 14
        if (cursor + Math.min(desired, 120) > BOTTOM) { nextPage(); tableHeader() }
        const count = Math.min(remaining, Math.floor((BOTTOM - cursor - 14) / 12))
        const height = count * 12 + 14
        let x = LEFT
        cells.forEach((cell, index) => {
          doc.rect(x, cursor, widths[index]!, height).lineWidth(0.5).fillAndStroke(line.sequence % 2 === 0 ? '#F8FAFC' : '#FFFFFF', BORDER)
          cell.slice(offset, offset + count).forEach((row, rowIndex) => text(row, x + 6, cursor + 7 + rowIndex * 12, widths[index]! - 12, 8, index === 5, INK, index >= 4 ? 'right' : 'left'))
          x += widths[index]!
        })
        cursor += height
        offset += count
        remaining -= count
        if (remaining > 0) { nextPage(); tableHeader() }
      }
    })
    cursor += 12
    const b = document.totals.financialBreakdown
    const totals: Array<[string, string]> = b && additionalCostsBeforeService ? [
      ...(b.foraneoSegments?.length ? [...(Number(b.tariffOnlyCost) ? [['Costo base tarifario · otros tramos', b.tariffOnlyCost!] as [string, string]] : []), ['Distancia recorrida', b.distanceTotal!] as [string, string], ['Conceptos foráneos', b.foraneoConceptsTotal!] as [string, string]] : [['Costo base tarifario', b.baseTariffCost] as [string, string]]),
      ['Peaje', b.tolls], ['Derecho de piso', b.floorFee], ['Mascotas', b.pets], ['Compras adicionales', b.additionalPurchases],
      ['Subtotal sin servicio', b.additionalCostsSubtotal],
      ...(b.serviceBaseAmount != null ? [['Base de servicio con WT', b.serviceBaseAmount] as [string, string]] : []),
      [`Servicio (${b.servicePercent}%)`, b.serviceAmount],
      ['Subtotal del servicio', b.serviceSubtotal],
      ['WT · Waiting Time', b.waitingTime],
      ...(b.nightAmount != null ? [[`Recargo horario (${b.nightPercent}%)`, b.nightAmount] as [string, string]] : []),
      ...(showDiscount && b.discount && b.discount.type !== 'none' ? [
        ['Subtotal antes de descuento', b.preDiscountSubtotal!],
        [b.discount.type === 'percentage' ? `Descuento (${b.discount.value}%)` : 'Descuento (monto fijo)', `-${b.discount.amount}`],
      ] as Array<[string, string]> : []),
      ['Subtotal antes de impuestos', b.preTaxSubtotal], [`IVA (${b.vatPercent}%)`, b.vatAmount],
    ] : b ? [
      ...(b.foraneoSegments?.length ? [...(Number(b.tariffOnlyCost) ? [['Costo base tarifario · otros tramos', b.tariffOnlyCost!] as [string, string]] : []), ['Distancia recorrida', b.distanceTotal!] as [string, string], ['Conceptos foráneos', b.foraneoConceptsTotal!] as [string, string]] : [['Costo base tarifario', b.baseTariffCost] as [string, string]]), [`Servicio (${b.servicePercent}%)`, b.serviceAmount], ['Subtotal de servicio', b.serviceSubtotal],
      ...([['Peaje', b.tolls], ['Derecho de piso', b.floorFee], ['Mascotas', b.pets], ['Compras adicionales', b.additionalPurchases]] as Array<[string, string]>).filter(([, value]) => Number(value) !== 0),
      ['Subtotal con adicionales', b.additionalCostsSubtotal], ...(Number(b.waitingTime) ? [['Waiting Time', b.waitingTime] as [string, string]] : []),
      ['Subtotal antes de IVA', b.preTaxSubtotal], [`IVA (${b.vatPercent}%)`, b.vatAmount],
    ] : [
      ['Subtotal', document.totals.subtotal], ...(Number(document.totals.discount) ? [['Descuento', `-${document.totals.discount}`] as [string, string]] : []),
      ...document.totals.taxes.map(tax => [`${tax.label}${tax.rate ? ` (${tax.rate})` : ''}`, tax.amount] as [string, string]),
    ]
    const conditions = [
      document.terms.cancellationPolicy ? `Cancelación: ${document.terms.cancellationPolicy}` : null,
      document.terms.inclusions.length ? `Incluye: ${document.terms.inclusions.join('; ')}.` : null,
      document.terms.exclusions.length ? `No incluye: ${document.terms.exclusions.join('; ')}.` : null,
      document.terms.additionalCharges ? `Cargos adicionales: ${document.terms.additionalCharges}` : null,
      document.terms.paymentTerms ? `Forma y condiciones de pago: ${document.terms.paymentTerms}` : null,
    ].filter((value): value is string => Boolean(value))
    const conditionHeight = 38 + conditions.reduce((height, value) => height + measure(value, half - 24, 8) + 9, 0)
    const totalsHeight = 38 + totals.length * 20 + 44
    const sideBySide = conditionHeight <= 340 && totalsHeight <= 340
    const blockHeight = Math.max(totalsHeight, sideBySide ? conditionHeight : 0)
    ensure(blockHeight)
    const top = cursor
    doc.rect(LEFT, top, half, totalsHeight).lineWidth(0.6).strokeColor(BORDER).stroke()
    title('Inversión del servicio', LEFT, top, half)
    let totalY = top + 35
    for (const [label, value] of totals) {
      text(label, LEFT + 12, totalY, half - 112, 8)
      text(amount(value), LEFT + half - 96, totalY, 84, 8, false, INK, 'right')
      rule(totalY + 14, LEFT + 12, half - 24)
      totalY += 20
    }
    doc.rect(LEFT, totalY + 2, half, 45).fill(BLUE)
    text('TOTAL A PAGAR', LEFT + 12, totalY + 9, 90, 9, true, NAVY)
    const totalValue = amount(document.totals.total, true)
    let totalSize = 16
    while (totalSize > 9 && font(totalSize, true).widthOfString(totalValue) > half - 24) totalSize -= 1
    text(totalValue, LEFT + 12, totalY + 23, half - 24, totalSize, true, NAVY, 'right')
    if (sideBySide && conditions.length) {
      const x = LEFT + half + 12
      doc.rect(x, top, half, blockHeight).lineWidth(0.6).strokeColor(BORDER).stroke()
      title('Condiciones principales', x, top, half)
      let y = top + 35
      for (const condition of conditions) {
        text(condition, x + 12, y, half - 24, 8)
        y += measure(condition, half - 24, 8) + 9
      }
    }
    cursor = top + blockHeight + 12
    if (!sideBySide && conditions.length) fullPanel('Condiciones principales', conditions)
    const compactNotes = (values: string[]) => {
      for (const value of values) {
        for (const row of wrap(value, WIDTH, 7.5)) {
          ensure(11)
          text(row, LEFT, cursor, WIDTH, 7.5, false, MUTED)
          cursor += 11
        }
      }
    }
    compactNotes(document.totals.taxDisclosure ? [document.totals.taxDisclosure] : [])
    cursor += 5
    ensure(67)
    rule(cursor)
    text('Trazabilidad y aceptación', LEFT, cursor + 7, WIDTH, 8, true, NAVY)
    cursor += 23
    compactNotes([
      `Publicada por ${document.publishedBy.name} · ${date(document.quote.issuedAt, true)}`,
      document.acceptance ? `Cotización aceptada: ${document.acceptance.acceptedByName} · ${date(document.acceptance.acceptedAt, true)} · ${document.acceptance.channel}` : 'Pendiente de aceptación en el Portal DIVOC.',
      ...(document.verification ? [`Código de verificación: ${document.verification.code}${document.verification.url ? ` · ${document.verification.url}` : ''}`] : []),
      'Propuesta comercial; no acredita por sí sola el pago ni la prestación del servicio.',
    ])

    const pages = doc.bufferedPageRange()
    for (let index = 0; index < pages.count; index += 1) {
      doc.switchToPage(pages.start + index)
      doc.page.margins.bottom = 0
      rule(737, LEFT, WIDTH, NAVY)
      if (useOfficialLogo) drawLogo(doc, LEFT, 744, 66)
      else text('DIVOC', LEFT, 746, 92, 18, true, NAVY)
      const contacts = [document.issuer.phone, document.issuer.email].filter(Boolean).join('  ·  ')
      text(contacts, LEFT + 105, 746, WIDTH - 105, 7, false, MUTED, 'right')
      text(`${document.quote.folio} · V${document.quote.version} · Plantilla ${document.templateVersion}`, LEFT + 105, 760, WIDTH - 180, 6.5, false, MUTED)
      text(`Página ${index + 1} de ${pages.count}`, LEFT + WIDTH - 75, 760, 75, 7, false, MUTED, 'right')
    }
    doc.end()
  })
}
