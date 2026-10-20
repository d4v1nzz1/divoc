import { calculateForaneoPricing } from './foraneo-pricing.service'
import { calculateQuotePricing } from './quote-pricing.service'
import { Prisma } from '@divoc/db'
import { inflateSync } from 'node:zlib'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  QUOTE_DOCUMENT_SCHEMA_VERSION,
  QUOTE_DOCUMENT_TEMPLATE_VERSION,
  renderQuoteDocument,
  type QuoteDocumentV1,
} from './quote-document-renderer'

type PdfObject = { dictionary: string; raw: Buffer }

function pdfObjects(pdf: Buffer): Map<number, PdfObject> {
  const source = pdf.toString('latin1')
  const objects = new Map<number, PdfObject>()
  const pattern = /(?:^|\r?\n)(\d+) 0 obj\r?\n([\s\S]*?)\r?\nendobj/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(source))) {
    objects.set(Number(match[1]), {
      dictionary: match[2]!.split(/\r?\nstream\r?\n/, 1)[0]!,
      raw: Buffer.from(match[2]!, 'latin1'),
    })
  }
  return objects
}

function decodePdfString(value: string): string {
  if (value.startsWith('<')) {
    const bytes = Buffer.from(value.slice(1, -1).replace(/\s/g, ''), 'hex')
    if (bytes[0] === 0xfe && bytes[1] === 0xff) {
      let decoded = ''
      for (let index = 2; index < bytes.length; index += 2) decoded += String.fromCharCode(bytes.readUInt16BE(index))
      return decoded
    }
    return bytes.toString('latin1')
  }
  const decoded = value.slice(1, -1)
    .replace(/\\([nrtbf()\\])/g, (_match, escaped: string) => ({
      n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', '(': '(', ')': ')', '\\': '\\',
    })[escaped]!)
    .replace(/\\([0-7]{1,3})/g, (_match, octal: string) => String.fromCharCode(Number.parseInt(octal, 8)))
  const bytes = Buffer.from(decoded, 'latin1')
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    let unicode = ''
    for (let index = 2; index < bytes.length; index += 2) unicode += String.fromCharCode(bytes.readUInt16BE(index))
    return unicode
  }
  return decoded
}

function objectString(objects: Map<number, PdfObject>, objectNumber: number): string | undefined {
  const raw = objects.get(objectNumber)?.raw.toString('latin1').trim()
  const value = raw?.match(/^(\((?:\\.|[^\\)])*\)|<[0-9A-Fa-f\s]+>)/)?.[1]
  return value ? decodePdfString(value) : undefined
}

function metadataOf(pdf: Buffer, objects: Map<number, PdfObject>): Record<string, string> {
  const infoReference = pdf.toString('latin1').match(/\/Info\s+(\d+)\s+0\s+R/)?.[1]
  const dictionary = infoReference ? objects.get(Number(infoReference))?.dictionary : undefined
  if (!dictionary) return {}

  const metadata: Record<string, string> = {}
  const pattern = /\/(Producer|Creator|CreationDate|Title|Author|Subject|Keywords)\s+(?:(\d+)\s+0\s+R|(\((?:\\.|[^\\)])*\)|<[0-9A-Fa-f\s]+>))/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(dictionary))) {
    const value = match[2] ? objectString(objects, Number(match[2])) : decodePdfString(match[3]!)
    if (value !== undefined) metadata[match[1]!] = value
  }
  return metadata
}

function streamContents(object: PdfObject): Buffer {
  const lfMarker = object.raw.indexOf(Buffer.from('stream\n'))
  const start = lfMarker >= 0
    ? lfMarker + 7
    : object.raw.indexOf(Buffer.from('stream\r\n')) + 8
  const lfEnd = object.raw.lastIndexOf(Buffer.from('\nendstream'))
  const end = lfEnd >= 0 ? lfEnd : object.raw.lastIndexOf(Buffer.from('\r\nendstream'))
  const stream = object.raw.subarray(start, end)
  return object.dictionary.includes('/FlateDecode') ? inflateSync(stream) : stream
}

function textFromStream(stream: Buffer): string {
  const source = stream.toString('latin1')
  const operations = [...source.matchAll(/(\((?:\\.|[^\\)])*\)|<[0-9A-Fa-f\s]+>)\s*Tj|\[((?:.|\r?\n)*?)\]\s*TJ/g)]
  return operations.flatMap(operation => {
    const values = operation[1]
      ? [operation[1]]
      : [...operation[2]!.matchAll(/\((?:\\.|[^\\)])*\)|<[0-9A-Fa-f\s]+>/g)].map(value => value[0])
    return values.map(decodePdfString)
  }).join('')
}

function inspectPdf(pdf: Buffer) {
  const objects = pdfObjects(pdf)
  const pages = [...objects.values()].filter(object => /\/Type\s*\/Page(?!s)/.test(object.dictionary))
  const pageTexts = pages.map(page => {
    const references = [...page.dictionary.matchAll(/\/Contents\s+(?:(\d+)\s+0\s+R|\[([^\]]+)\])/g)]
      .flatMap(match => match[1] ? [Number(match[1])] : [...match[2]!.matchAll(/(\d+)\s+0\s+R/g)].map(ref => Number(ref[1])))
    return references.map(reference => objects.get(reference))
      .filter((object): object is PdfObject => Boolean(object))
      .map(object => textFromStream(streamContents(object)))
      .join(' ')
  })
  return { metadata: metadataOf(pdf, objects), pages, pageTexts }
}

function quoteDocument(lineCount = 2): QuoteDocumentV1 {
  const lines = Array.from({ length: lineCount }, (_, index) => ({
    sequence: index + 1,
    reservationFolio: `DIV-${String(index + 1).padStart(3, '0')}`,
    scheduledAt: `2026-08-${String(6 + (index % 20)).padStart(2, '0')}T15:00:00.000Z`,
    passengerName: `Pasajero ${index + 1}`,
    pickup: `Origen corporativo ${index + 1}`,
    dropoff: `Destino corporativo ${index + 1}`,
    category: 'airport',
    passengers: 2,
    vehicleClass: 'suv',
    description: `Traslado ejecutivo ${index + 1}`,
    quantity: '1.00',
    unit: 'servicio',
    unitPrice: '1250.00',
    amount: '1250.00',
  }))
  const total = (lineCount * 1250).toFixed(2)
  return {
    schemaVersion: QUOTE_DOCUMENT_SCHEMA_VERSION,
    templateVersion: QUOTE_DOCUMENT_TEMPLATE_VERSION,
    quote: {
      id: 'quote-qa-1',
      folio: 'COT-20260804-QA-V1',
      version: 1,
      status: 'accepted',
      issuedAt: '2026-08-04T16:30:00.000Z',
      validUntil: '2026-08-19T16:30:00.000Z',
      currency: 'MXN',
      locale: 'es-MX',
      timeZone: 'America/Ciudad_Juarez',
      itineraryFolio: 'ITN-2026-0042',
    },
    issuer: {
      legalName: 'DIVOC Transportación Ejecutiva, S.A. de C.V.',
      rfc: 'DTE010101AA1',
      email: 'cotizaciones@divoc.test',
    },
    customer: {
      legalName: 'Cliente Corporativo QA, S.A. de C.V.',
      rfc: 'CCQ010101BB2',
      contactName: 'Ana Compras',
    },
    lines,
    totals: {
      subtotal: total,
      discount: '0.00',
      taxes: [],
      total,
      taxDisclosure: 'Importes expresados en moneda nacional.',
    },
    terms: {
      paymentTerms: 'Crédito a 15 días.',
      inclusions: ['Operador profesional', 'Combustible'],
      exclusions: ['Estacionamientos'],
      cancellationPolicy: 'Cancelación sin cargo hasta 24 horas antes.',
      additionalCharges: 'Tiempo de espera sujeto a tarifa vigente.',
    },
    publishedBy: { name: 'Operaciones QA' },
    acceptance: {
      acceptedAt: '2026-08-05T18:00:00.000Z',
      acceptedByName: 'Ana Compras',
      channel: 'portal',
    },
    verification: { code: 'QA-VERIFY-001', url: 'https://portal.divoc.test/q/QA-VERIFY-001' },
  }
}

describe('official quote document renderer', () => {
  it('shows the versioned waiting base and night charge before discount and VAT', async () => {
    const document = quoteDocument(1)
    const b = calculateQuotePricing(new Prisma.Decimal(1000), {
      calculationVersion: 'ordinary-quote.v2', servicePercent: 10, vatPercent: 16, tolls: 0, floorFee: 0, pets: 0,
      additionalPurchases: 0, waitingTime: 200, discount: { type: 'percentage', value: 10, reason: 'Convenio' }, updatedAt: 'test', updatedByName: 'Ops',
    }, [{ amount: '1000', waitingAmount: '200', scheduledAt: '2030-01-10T08:00:00Z' }])
    document.totals.financialBreakdown = b
    document.totals.total = b.invoiceTotal
    const text = inspectPdf(await renderQuoteDocument(document)).pageTexts.join(' ')
    expect(text).toContain('Base de servicio con WT')
    expect(text).toContain('Recargo horario (15.00%)')
    expect(text).toContain('$1,584.79 MXN')
    expect(text.indexOf('Recargo horario')).toBeLessThan(text.indexOf('Descuento (10.00%)'))
    expect(text.indexOf('Descuento (10.00%)')).toBeLessThan(text.indexOf('IVA (16.00%)'))
  })
  it('uses the official color vectors and turquoise taglines on every new PDF page', async () => {
    const pdf = await renderQuoteDocument(quoteDocument(18))
    const { pages, pageTexts } = inspectPdf(pdf)
    expect(pages.length).toBeGreaterThan(1)
    for (const text of pageTexts) {
      expect(text).toContain('TRANSPORTE EJECUTIVO')
      expect(text).toContain('JUÁREZ - EL PASO TX')
    }
    const streams = [...pdfObjects(pdf).values()].filter(object => object.raw.includes(Buffer.from('stream\n')))
      .map(object => streamContents(object).toString('latin1')).join('\n')
    expect(/0 0\.517647\d* 0\.63921\d* scn/.test(streams)).toBe(true)
    expect(pdf.toString('latin1')).toContain('/ShadingType 2')
  })

  it('keeps previously issued templates on their original monochrome presentation', async () => {
    const document = quoteDocument()
    document.templateVersion = '2026.09.5'
    const pdf = await renderQuoteDocument(document)
    expect(pdf.toString('latin1')).not.toContain('/ShadingType 2')
    expect(inspectPdf(pdf).metadata.Creator).toContain('2026.09.5')
    expect(inspectPdf(pdf).pageTexts.join(' ')).not.toContain('TRANSPORTE EJECUTIVO')
  })

  it('prints all negotiated concepts across pages and replaces the tariff base', async () => {
    const document = quoteDocument(1)
    const pricing = calculateForaneoPricing({ distanceKm: 700, ratePerKm: 12,
      concepts: Array.from({ length: 40 }, (_, i) => ({ description: `Concepto ${i + 1} hospedaje y vi?ticos confirmados`, amount: 10 })) }, 'ops')
    const b = calculateQuotePricing(new Prisma.Decimal(pricing.subtotal), { servicePercent: 0, vatPercent: 16, tolls: 0, floorFee: 0, pets: 0, additionalPurchases: 0, waitingTime: 0, updatedAt: pricing.updatedAt, updatedByName: 'Ops' })
    document.totals.financialBreakdown = { ...b, tariffOnlyCost: '0.00', distanceTotal: pricing.distanceAmount, foraneoConceptsTotal: pricing.conceptsTotal,
      foraneoSegments: [{ reservationId: 'test', folio: document.lines[0]!.reservationFolio, pricing }] }
    document.totals.total = b.invoiceTotal
    const pdf = inspectPdf(await renderQuoteDocument(document))
    const text = pdf.pageTexts.join(' ')
    expect(text).toContain('Distancia recorrida')
    expect(text).toContain('Concepto 40')
    expect(text).not.toContain('Costo base tarifario')
    expect(pdf.pages.length).toBeGreaterThan(1)
  })

  afterEach(() => vi.useRealTimers())

  it('renders the official identity, parties, service, totals, terms and traceability', async () => {
    const buffer = await renderQuoteDocument(quoteDocument())
    const pdf = inspectPdf(buffer)
    const text = pdf.pageTexts.join(' ')

    expect(buffer.subarray(0, 8).toString()).toBe('%PDF-1.7')
    expect(pdf.pages[0]?.dictionary).toContain('/MediaBox [0 0 612 792]')
    expect(text).toContain('COTIZACIÓN DE SERVICIO')
    expect(text).toContain('COT-20260804-QA-V1')
    expect(text).toContain('DIVOC Transportación Ejecutiva, S.A. de C.V.')
    expect(text).toContain('Cliente Corporativo QA, S.A. de C.V.')
    expect(text).toContain('Traslado ejecutivo 1')
    expect(text).toContain('Origen corporativo 1')
    expect(text).toContain('Crédito a 15 días.')
    expect(text).toContain('Cancelación sin cargo hasta 24 horas antes.')
    expect(text).toContain('Tiempo de espera sujeto a tarifa vigente.')
    expect(text).toContain('QA-VERIFY-001')
    expect(text).toContain('$2,500.00 MXN')
  })

  it('keeps a normal one-segment quote on a single sheet', async () => {
    const buffer = await renderQuoteDocument(quoteDocument(1))
    const pdf = inspectPdf(buffer)

    expect(pdf.pages).toHaveLength(1)
    expect(pdf.pageTexts[0]).toContain('Trazabilidad y aceptación')
    expect(pdf.pageTexts[0]).toContain('Página 1 de 1')
  })

  it('renders the complete saved financial structure in the immutable PDF', async () => {
    const document = quoteDocument(1)
    document.totals = {
      subtotal: '1625.00', discount: '0.00',
      taxes: [{ label: 'IVA', rate: '16.00%', amount: '260.00' }],
      total: '1885.00', taxDisclosure: 'IVA desglosado.',
      financialBreakdown: {
        baseTariffCost: '1000.00', servicePercent: '10.00', serviceAmount: '125.00',
        serviceSubtotal: '1375.00', tolls: '100.00', floorFee: '50.00', pets: '25.00',
        additionalPurchases: '75.00', additionalCostsSubtotal: '1250.00', waitingTime: '250.00',
        preTaxSubtotal: '1625.00', vatPercent: '16.00', vatAmount: '260.00', invoiceTotal: '1885.00',
      },
    }

    const buffer = await renderQuoteDocument(document)
    const text = inspectPdf(buffer).pageTexts.join(' ')

    expect(text).toContain('Costo base tarifario')
    expect(text).toContain('Subtotal sin servicio')
    expect(text).toContain('Waiting Time')
    expect(text).toContain('IVA (16.00%)')
    expect(text).toContain('TOTAL A PAGAR')
    expect(text).toContain('$1,885.00 MXN')
    const labels = ['Costo base tarifario', 'Peaje', 'Derecho de piso', 'Mascotas', 'Compras adicionales', 'Subtotal sin servicio', 'Servicio (10.00%)', 'Subtotal del servicio', 'WT', 'Subtotal antes de impuestos', 'IVA (16.00%)', 'TOTAL A PAGAR']
    const positions = labels.map(label => text.indexOf(label))
    expect(positions.every(position => position >= 0)).toBe(true)
    expect(positions).toEqual([...positions].sort((a, b) => a - b))

    // Published snapshots retain their original amounts and row order.
    document.templateVersion = '2026.09.2'
    document.totals.financialBreakdown = {
      ...document.totals.financialBreakdown!, serviceAmount: '100.00', serviceSubtotal: '1100.00',
      additionalCostsSubtotal: '1350.00', preTaxSubtotal: '1600.00', vatAmount: '256.00', invoiceTotal: '1856.00',
    }
    document.totals.subtotal = '1600.00'
    document.totals.taxes[0]!.amount = '256.00'
    document.totals.total = '1856.00'
    const oldText = inspectPdf(await renderQuoteDocument(document)).pageTexts.join(' ')
    expect(oldText).toContain('Subtotal con adicionales')
    expect(oldText).not.toContain('Subtotal sin servicio')
    expect(oldText.indexOf('Servicio (10.00%)')).toBeLessThan(oldText.indexOf('Peaje'))
    expect(oldText).toContain('$1,856.00 MXN')
  })

  it('paginates long quotes with continuation context and a complete numbered footer', async () => {
    const document = quoteDocument(18)
    const buffer = await renderQuoteDocument(document)
    const pdf = inspectPdf(buffer)

    expect(pdf.pages.length).toBeGreaterThan(2)
    pdf.pageTexts.forEach((text, index) => {
      expect(text).toContain(document.quote.folio)
      expect(text).toContain(`Página ${index + 1} de ${pdf.pages.length}`)
      expect(text).toContain(`Plantilla ${QUOTE_DOCUMENT_TEMPLATE_VERSION}`)
      if (index > 0) expect(text).toContain('continuación')
    })
    expect(pdf.pageTexts.join(' ')).toContain('DIV-018')
  })

  it.each(['percentage', 'fixed'] as const)('renders a saved %s discount between WT and the taxable subtotal', async (type) => {
    const document = quoteDocument(1)
    document.totals = {
      subtotal: '2000.00', discount: '200.00', total: '2088.00',
      taxes: [{ label: 'IVA', rate: '16.00%', amount: '288.00' }], taxDisclosure: 'IVA desglosado.',
      financialBreakdown: {
        baseTariffCost: '1500.00', tolls: '100.00', floorFee: '50.00', pets: '25.00', additionalPurchases: '25.00',
        additionalCostsSubtotal: '1700.00', servicePercent: '10.00', serviceAmount: '170.00', serviceSubtotal: '1870.00',
        waitingTime: '130.00', preDiscountSubtotal: '2000.00',
        discount: { type, value: type === 'percentage' ? '10.00' : '200.00', amount: '200.00', reason: 'Convenio' },
        preTaxSubtotal: '1800.00', vatPercent: '16.00', vatAmount: '288.00', invoiceTotal: '2088.00',
      },
    }
    const pdf = inspectPdf(await renderQuoteDocument(document))
    const text = pdf.pageTexts.join(' ')
    expect(text).toContain(type === 'percentage' ? 'Descuento (10.00%)' : 'Descuento (monto fijo)')
    for (const amount of ['$2,000.00', '-$200.00', '$1,800.00', '$288.00', '$2,088.00 MXN']) expect(text).toContain(amount)
    const positions = ['WT', 'Subtotal antes de descuento', 'Descuento (', 'Subtotal antes de impuestos', 'IVA (16.00%)', 'TOTAL A PAGAR'].map(label => text.indexOf(label))
    expect(positions.every(position => position >= 0)).toBe(true)
    expect(positions).toEqual([...positions].sort((a, b) => a - b))
    pdf.pageTexts.forEach((page, index) => expect(page).toContain(`Página ${index + 1} de ${pdf.pages.length}`))
  })

  it('embeds metadata that identifies the immutable official snapshot', async () => {
    const document = quoteDocument()
    const buffer = await renderQuoteDocument(document)
    const { metadata } = inspectPdf(buffer)

    expect(metadata).toEqual(expect.objectContaining({
      Title: `Cotización ${document.quote.folio}`,
      Author: document.issuer.legalName,
      Subject: `Cotización del servicio ${document.quote.itineraryFolio}`,
      Keywords: expect.stringContaining(document.quote.folio),
      Creator: `DIVOC · plantilla ${document.templateVersion}`,
      Producer: 'DIVOC',
      CreationDate: expect.stringContaining('20260804'),
    }))
  })

  it('is byte-stable for the same versioned snapshot', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-08-20T12:00:00.000Z'))
    const document = quoteDocument()

    const first = await renderQuoteDocument(document)
    const second = await renderQuoteDocument(structuredClone(document))

    expect(second.equals(first)).toBe(true)
  })

  it('keeps legacy snapshots on the original template', async () => {
    const document = quoteDocument(1)
    document.templateVersion = '2026.08.1'
    const { renderLegacyQuoteDocument } = await import('./quote-document-renderer-legacy')
    const buffer = await renderQuoteDocument(document)
    expect(buffer.equals(await renderLegacyQuoteDocument(document))).toBe(true)
    expect(inspectPdf(buffer).pageTexts.join(' ')).toContain('Emisor y cliente')
  })

  it('shows the reference layout with saved values and no invented contact or policies', async () => {
    const document = quoteDocument(1)
    document.customer = { legalName: 'Cliente sin contacto' }
    document.terms = { inclusions: [], exclusions: [] }
    const text = inspectPdf(await renderQuoteDocument(document)).pageTexts.join(' ')
    for (const label of ['CLIENTE', 'INFORMACIÓN DEL SERVICIO', 'DETALLE DE SERVICIOS', 'INVERSIÓN DEL SERVICIO', 'TOTAL A PAGAR']) expect(text).toContain(label)
    for (const missing of ['CONTACTO', 'CONDICIONES PRINCIPALES', 'OBSERVACIONES', '15 minutos', '20 USD', '656 611 4296']) expect(text).not.toContain(missing)
  })

  it('preserves oversized routes, customer fields, conditions and verification across pages', async () => {
    const document = quoteDocument(1)
    document.lines[0]!.pickup = 'Ruta extensa con dirección completa. '.repeat(160) + 'FIN-RUTA'
    document.customer.address = 'Dirección corporativa extensa. '.repeat(70) + 'FIN-CLIENTE'
    document.terms.additionalCharges = 'Condición comercial guardada. '.repeat(200) + 'FIN-CONDICIONES'
    document.verification!.url = 'https://portal.divoc.test/' + 'a'.repeat(300) + 'FIN-URL'
    const pdf = inspectPdf(await renderQuoteDocument(document))
    const text = pdf.pageTexts.join(' ')
    for (const marker of ['FIN-RUTA', 'FIN-CLIENTE', 'FIN-CONDICIONES', 'FIN-URL', 'Destino corporativo 1']) expect(text).toContain(marker)
    pdf.pageTexts.forEach((page, index) => expect(page).toContain(`Página ${index + 1} de ${pdf.pages.length}`))
  })
})
