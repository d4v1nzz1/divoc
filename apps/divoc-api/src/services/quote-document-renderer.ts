import PDFDocument from 'pdfkit'

export const QUOTE_DOCUMENT_SCHEMA_VERSION = 'quote-document.v1' as const
export const QUOTE_DOCUMENT_TEMPLATE_VERSION = '2026.08.1' as const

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
  pricingSnapshot?: Record<string, unknown> | null
}

export interface QuoteDocumentV1 {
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

const NAVY = '#12233F'
const GOLD = '#A87419'
const INK = '#172033'
const MUTED = '#5B6473'
const BORDER = '#D8DEE8'
const SURFACE = '#F5F7FA'
const SUCCESS = '#176B4D'
const PAGE = { width: 612, height: 792, margin: 42, footerTop: 750 }

const statusLabels: Record<string, string> = {
  published: 'Pendiente de aceptación',
  accepted: 'Aceptada',
  expired: 'Vencida',
  superseded: 'Sustituida',
  cancelled: 'Cancelada',
}

const categoryLabels: Record<string, string> = {
  local: 'Servicio local',
  cruce: 'Cruce fronterizo',
  local_el_paso: 'Servicio local en El Paso',
  disposicion: 'Servicio por disposición',
  patrimonial: 'Servicio patrimonial',
  cruce_express: 'Cruce exprés',
  especial_multidia: 'Servicio especial de varios días',
}

const vehicleLabels: Record<string, string> = {
  sedan: 'Sedán',
  suv: 'SUV',
  van: 'Van',
  sprinter: 'Sprinter',
  bus: 'Autobús',
}

function money(value: string, currency: string): string {
  const amount = Number(value)
  return `${new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0)} ${currency}`
}

function dateTime(value: string, timeZone: string): string {
  return new Intl.DateTimeFormat('es-MX', {
    dateStyle: 'medium',
    timeStyle: 'short',
    hour12: false,
    timeZone,
  }).format(new Date(value))
}

function optionalLines(party: QuotePartySnapshot): string[] {
  return [
    party.commercialName && party.commercialName !== party.legalName ? party.commercialName : null,
    party.rfc ? `RFC ${party.rfc}` : null,
    party.address,
    party.contactName ? `${party.contactName}${party.contactRole ? ` · ${party.contactRole}` : ''}` : null,
    [party.email, party.phone].filter(Boolean).join(' · ') || null,
  ].filter((line): line is string => Boolean(line))
}

export async function renderQuoteDocument(document: QuoteDocumentV1): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'LETTER',
      layout: 'portrait',
      margins: { top: PAGE.margin, right: PAGE.margin, bottom: PAGE.margin + 14, left: PAGE.margin },
      bufferPages: true,
      tagged: true,
      lang: document.quote.locale,
      displayTitle: true,
      pdfVersion: '1.7',
      info: {
        Title: `Cotización ${document.quote.folio}`,
        Author: document.issuer.legalName,
        Subject: `Cotización del servicio ${document.quote.itineraryFolio}`,
        Keywords: `DIVOC, cotización, ${document.quote.folio}, ${document.quote.itineraryFolio}`,
        Creator: `DIVOC · plantilla ${document.templateVersion}`,
        Producer: 'DIVOC',
        CreationDate: new Date(document.quote.issuedAt),
      },
    })
    const chunks: Buffer[] = []
    doc.on('data', chunk => chunks.push(Buffer.from(chunk)))
    doc.on('error', reject)
    doc.on('end', () => resolve(Buffer.concat(chunks)))

    const root = doc.struct('Document', { lang: document.quote.locale })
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
      text(`Cotización ${document.quote.folio} · continuación`, PAGE.margin + 90, y + 2, {
        width: contentWidth - 90,
        align: 'right',
      })
      doc.moveTo(PAGE.margin, y + 22).lineTo(PAGE.margin + contentWidth, y + 22).strokeColor(BORDER).lineWidth(0.7).stroke()
      doc.y = y + 34
    }

    const drawHeader = () => {
      const y = PAGE.margin
      doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(20)
      text('DIVOC', PAGE.margin, y, { width: 100, tag: 'H1' })
      doc.fillColor(MUTED).font('Helvetica').fontSize(8.5)
      text('Movilidad corporativa', PAGE.margin, y + 24, { width: 180 })

      doc.fillColor(INK).font('Helvetica-Bold').fontSize(13)
      text('COTIZACIÓN DE SERVICIO', 300, y, { width: 270, align: 'right', tag: 'H1' })
      doc.fillColor(MUTED).font('Helvetica').fontSize(8.5)
      text(`${document.quote.folio} · Versión ${document.quote.version}`, 300, y + 22, { width: 270, align: 'right' })
      doc.moveTo(PAGE.margin, y + 48).lineTo(PAGE.margin + contentWidth, y + 48).strokeColor(GOLD).lineWidth(1.6).stroke()
      doc.y = y + 62
    }

    doc.on('pageAdded', drawContinuationHeader)
    drawHeader()

    const summaryY = doc.y
    const summaryHeight = 80
    doc.roundedRect(PAGE.margin, summaryY, contentWidth, summaryHeight, 4).fillAndStroke(SURFACE, BORDER)
    doc.fillColor(MUTED).font('Helvetica-Bold').fontSize(8)
    text('TOTAL DE LA COTIZACIÓN', PAGE.margin + 16, summaryY + 14, { width: 220 })
    doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(22)
    text(money(document.totals.total, document.quote.currency), PAGE.margin + 16, summaryY + 31, { width: 285 })

    const status = statusLabels[document.quote.status] ?? document.quote.status
    doc.fillColor(document.quote.status === 'accepted' ? SUCCESS : GOLD).font('Helvetica-Bold').fontSize(9)
    text(status, 370, summaryY + 15, { width: 184, align: 'right' })
    doc.fillColor(MUTED).font('Helvetica').fontSize(8.5)
    text(`Emitida: ${dateTime(document.quote.issuedAt, document.quote.timeZone)}`, 315, summaryY + 34, { width: 239, align: 'right' })
    text(`Válida hasta: ${dateTime(document.quote.validUntil, document.quote.timeZone)}`, 315, summaryY + 48, { width: 239, align: 'right' })
    text(`Servicio: ${document.quote.itineraryFolio}`, 315, summaryY + 62, { width: 239, align: 'right' })
    doc.y = summaryY + summaryHeight + 10

    sectionTitle('Emisor y cliente')
    const partiesY = doc.y
    const partyWidth = (contentWidth - 18) / 2
    const issuerLines = optionalLines(document.issuer)
    const customerLines = optionalLines(document.customer)
    const partyHeight = Math.max(54, 27 + Math.max(issuerLines.length, customerLines.length) * 12)

    const drawParty = (label: string, party: QuotePartySnapshot, x: number) => {
      doc.fillColor(MUTED).font('Helvetica-Bold').fontSize(8)
      text(label.toUpperCase(), x, partiesY, { width: partyWidth })
      doc.fillColor(INK).font('Helvetica-Bold').fontSize(10)
      text(party.legalName, x, partiesY + 15, { width: partyWidth })
      doc.fillColor(MUTED).font('Helvetica').fontSize(8.5)
      text(optionalLines(party).join('\n'), x, partiesY + 31, { width: partyWidth, lineGap: 2 })
    }
    drawParty('Emitido por', document.issuer, PAGE.margin)
    drawParty('Cliente', document.customer, PAGE.margin + partyWidth + 18)
    doc.y = partiesY + partyHeight

    sectionTitle('Desglose económico')
    doc.font('Helvetica').fontSize(9).fillColor(INK)
    doc.table({
      structParent: root,
      position: { x: PAGE.margin, y: doc.y },
      maxWidth: contentWidth,
      columnStyles: [236, 42, 58, 86, 86],
      rowStyles: row => ({
        minHeight: row === 0 ? 28 : 34,
        backgroundColor: row === 0 ? NAVY : row % 2 === 0 ? SURFACE : '#FFFFFF',
        borderColor: BORDER,
        border: { bottom: 0.7 },
        padding: { top: 7, right: 6, bottom: 7, left: 6 },
      }),
      data: [
        [
          { text: 'Concepto', type: 'TH', textColor: '#FFFFFF', font: { src: 'Helvetica-Bold', size: 8 } },
          { text: 'Cant.', type: 'TH', textColor: '#FFFFFF', font: { src: 'Helvetica-Bold', size: 8 }, align: { x: 'right' } },
          { text: 'Unidad', type: 'TH', textColor: '#FFFFFF', font: { src: 'Helvetica-Bold', size: 8 } },
          { text: 'Precio unitario', type: 'TH', textColor: '#FFFFFF', font: { src: 'Helvetica-Bold', size: 8 }, align: { x: 'right' } },
          { text: 'Importe', type: 'TH', textColor: '#FFFFFF', font: { src: 'Helvetica-Bold', size: 8 }, align: { x: 'right' } },
        ],
        ...document.lines.map((line): Array<string | PDFKit.Mixins.CellOptions> => [
          { text: `${line.description}\n${line.reservationFolio}`, font: { src: 'Helvetica', size: 8.5 } },
          { text: line.quantity, font: { src: 'Helvetica', size: 8.5 }, align: { x: 'right' } },
          { text: line.unit, font: { src: 'Helvetica', size: 8.5 } },
          { text: money(line.unitPrice, document.quote.currency), font: { src: 'Helvetica', size: 8.5 }, align: { x: 'right' } },
          { text: money(line.amount, document.quote.currency), font: { src: 'Helvetica-Bold', size: 8.5 }, align: { x: 'right' } },
        ]),
      ],
    } as PDFKit.Mixins.TableOptionsWithData)
    doc.moveDown(0.8)

    const totalsWidth = document.totals.financialBreakdown ? 300 : 230
    const totalsX = PAGE.margin + contentWidth - totalsWidth
    const totalsLabelWidth = document.totals.financialBreakdown ? 160 : 92
    const breakdown = document.totals.financialBreakdown
    const totalRows: Array<[string, string, boolean?]> = breakdown ? [
      ['Costo base tarifario', money(breakdown.baseTariffCost, document.quote.currency)],
      [`Servicio (${breakdown.servicePercent}%)`, money(breakdown.serviceAmount, document.quote.currency)],
      ['Subtotal de servicio', money(breakdown.serviceSubtotal, document.quote.currency)],
      ['Peaje', money(breakdown.tolls, document.quote.currency)],
      ['Derecho de piso', money(breakdown.floorFee, document.quote.currency)],
      ['Mascotas', money(breakdown.pets, document.quote.currency)],
      ['Compras adicionales', money(breakdown.additionalPurchases, document.quote.currency)],
      ['Subtotal con adicionales', money(breakdown.additionalCostsSubtotal, document.quote.currency)],
      ['Waiting Time', money(breakdown.waitingTime, document.quote.currency)],
      ['Subtotal antes de IVA', money(breakdown.preTaxSubtotal, document.quote.currency)],
      [`IVA (${breakdown.vatPercent}%)`, money(breakdown.vatAmount, document.quote.currency)],
      ['Total neto', money(breakdown.invoiceTotal, document.quote.currency), true],
    ] : [
      ['Subtotal', money(document.totals.subtotal, document.quote.currency)],
      ...(Number(document.totals.discount) !== 0
        ? [['Descuento', `-${money(document.totals.discount, document.quote.currency)}`] as [string, string]]
        : []),
      ...document.totals.taxes.map(tax => [
        `${tax.label}${tax.rate ? ` (${tax.rate})` : ''}`,
        money(tax.amount, document.quote.currency),
      ] as [string, string]),
      ['Total', money(document.totals.total, document.quote.currency), true],
    ]
    ensureSpace(totalsRowsHeight(totalRows.length))
    let totalsY = doc.y
    for (const [label, value, strong] of totalRows) {
      doc.font(strong ? 'Helvetica-Bold' : 'Helvetica').fontSize(strong ? 11 : 9).fillColor(strong ? NAVY : INK)
      text(label, totalsX, totalsY, { width: totalsLabelWidth })
      text(value, totalsX + totalsLabelWidth, totalsY, { width: totalsWidth - totalsLabelWidth, align: 'right' })
      totalsY += strong ? 21 : 17
    }
    doc.y = totalsY + 3
    doc.fillColor(MUTED).font('Helvetica').fontSize(8)
    text(document.totals.taxDisclosure, totalsX, doc.y, { width: totalsWidth, align: 'right' })
    doc.y += doc.heightOfString(document.totals.taxDisclosure, { width: totalsWidth }) + 13

    sectionTitle('Detalle del servicio')
    for (const line of document.lines) {
      const routeWidth = contentWidth - 28
      doc.font('Helvetica').fontSize(9)
      const routeHeight = doc.heightOfString(`Origen: ${line.pickup}\nDestino: ${line.dropoff}`, { width: routeWidth, lineGap: 2 })
      const blockHeight = Math.max(92, 62 + routeHeight)
      ensureSpace(blockHeight + 10)
      const y = doc.y
      doc.roundedRect(PAGE.margin, y, contentWidth, blockHeight, 4).strokeColor(BORDER).lineWidth(0.7).stroke()
      doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(10)
      text(`Tramo ${line.sequence} · ${line.reservationFolio}`, PAGE.margin + 14, y + 12, { width: 310, tag: 'H3' })
      doc.fillColor(MUTED).font('Helvetica').fontSize(8.5)
      text(money(line.amount, document.quote.currency), PAGE.margin + 360, y + 12, { width: 140, align: 'right' })
      text(dateTime(line.scheduledAt, document.quote.timeZone), PAGE.margin + 14, y + 29, { width: 250 })
      text(`${categoryLabels[line.category ?? ''] ?? line.category ?? 'Servicio'} · ${line.passengers} pasajero${line.passengers === 1 ? '' : 's'}${line.vehicleClass ? ` · ${vehicleLabels[line.vehicleClass] ?? line.vehicleClass}` : ''}`, PAGE.margin + 270, y + 29, { width: 230, align: 'right' })
      doc.fillColor(INK).font('Helvetica').fontSize(9)
      text(`Pasajero: ${line.passengerName}`, PAGE.margin + 14, y + 45, { width: routeWidth })
      text(`Origen: ${line.pickup}\nDestino: ${line.dropoff}`, PAGE.margin + 14, y + 61, { width: routeWidth, lineGap: 2 })
      doc.y = y + blockHeight + 6
    }

    sectionTitle('Condiciones comerciales')
    const conditionGroups = [
      document.terms.paymentTerms ? `Forma y condiciones de pago: ${document.terms.paymentTerms}` : null,
      document.terms.inclusions.length ? `Incluye: ${document.terms.inclusions.join('; ')}.` : null,
      document.terms.exclusions.length ? `No incluye: ${document.terms.exclusions.join('; ')}.` : null,
      document.terms.additionalCharges ? `Cargos adicionales: ${document.terms.additionalCharges}` : null,
      document.terms.cancellationPolicy ? `Cancelación: ${document.terms.cancellationPolicy}` : null,
    ].filter((line): line is string => Boolean(line))
    doc.fillColor(INK).font('Helvetica').fontSize(9)
    for (const condition of conditionGroups) {
      const conditionHeight = doc.heightOfString(condition, { width: contentWidth - 14, lineGap: 2 })
      ensureSpace(conditionHeight + 5)
      const conditionY = doc.y
      text('•', PAGE.margin, conditionY, { width: 10 })
      text(condition, PAGE.margin + 14, conditionY, { width: contentWidth - 14, lineGap: 2 })
      doc.y = conditionY + conditionHeight + 4
    }

    ensureSpace(62)
    const auditY = doc.y + 2
    doc.moveTo(PAGE.margin, auditY).lineTo(PAGE.margin + contentWidth, auditY).strokeColor(BORDER).lineWidth(0.7).stroke()
    doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(9)
    text('Trazabilidad y aceptación', PAGE.margin, auditY + 8, { width: 180, tag: 'H2' })
    doc.fillColor(MUTED).font('Helvetica').fontSize(7.8)
    text(`Publicada por ${document.publishedBy.name} · ${dateTime(document.quote.issuedAt, document.quote.timeZone)}`, PAGE.margin + 180, auditY + 9, { width: contentWidth - 180, align: 'right' })
    if (document.acceptance) {
      doc.fillColor(SUCCESS).font('Helvetica-Bold').fontSize(9)
      text('Cotización aceptada', PAGE.margin, auditY + 25, { width: 150 })
      doc.fillColor(INK).font('Helvetica').fontSize(8.5)
      text(`${document.acceptance.acceptedByName} · ${dateTime(document.acceptance.acceptedAt, document.quote.timeZone)} · ${document.acceptance.channel}`, PAGE.margin + 150, auditY + 25, { width: contentWidth - 150, align: 'right' })
    } else {
      doc.fillColor(MUTED).font('Helvetica').fontSize(8.5)
      text('Pendiente de aceptación en el Portal DIVOC.', PAGE.margin, auditY + 25, { width: contentWidth })
    }
    if (document.verification) {
      doc.fillColor(MUTED).font('Helvetica').fontSize(8)
      const verification = `Código de verificación: ${document.verification.code}${document.verification.url ? ` · ${document.verification.url}` : ''}`
      text(verification, PAGE.margin, auditY + 41, { width: contentWidth })
    }
    doc.fillColor(MUTED).font('Helvetica').fontSize(7.5)
    text('Propuesta comercial; no acredita por sí sola el pago ni la prestación del servicio.', PAGE.margin, auditY + 54, { width: contentWidth })

    const range = doc.bufferedPageRange()
    for (let index = 0; index < range.count; index += 1) {
      doc.switchToPage(range.start + index)
      const footerY = doc.page.height - 29
      doc.save()
      doc.page.margins.bottom = 0
      doc.moveTo(PAGE.margin, footerY - 8).lineTo(PAGE.margin + contentWidth, footerY - 8).strokeColor(BORDER).lineWidth(0.5).stroke()
      doc.fillColor(MUTED).font('Helvetica').fontSize(7.5)
      doc.text(`${document.quote.folio} · Versión ${document.quote.version} · Plantilla ${document.templateVersion}`, PAGE.margin, footerY, {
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

function totalsRowsHeight(rows: number): number {
  return rows * 19 + 32
}
