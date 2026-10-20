import { inflateSync } from 'node:zlib'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ExportDataset, ExportRow } from './export-renderer'
import { renderServiceNotePdf, SERVICE_NOTE_DOCUMENT_TEMPLATE_VERSION } from './service-note-document-renderer'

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
  return value.slice(1, -1)
    .replace(/\\([nrtbf()\\])/g, (_match, escaped: string) => ({
      n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', '(': '(', ')': ')', '\\': '\\',
    })[escaped]!)
    .replace(/\\([0-7]{1,3})/g, (_match, octal: string) => String.fromCharCode(Number.parseInt(octal, 8)))
}

function streamContents(object: PdfObject): Buffer {
  const lfMarker = object.raw.indexOf(Buffer.from('stream\n'))
  const start = lfMarker >= 0 ? lfMarker + 7 : object.raw.indexOf(Buffer.from('stream\r\n')) + 8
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
  return { pages, pageTexts }
}

function noteDataset(lineCount = 1): ExportDataset {
  const financial: ExportRow[] = Array.from({ length: lineCount }, (_, index) => ({
    Tramo: index + 1,
    Folio: `DIV-${String(index + 1).padStart(3, '0')}`,
    Pasajero: `Pasajero ${index + 1}`,
    Estado: 'completed',
    Presupuesto: 1000,
    WT: 100,
    Ajuste: 50,
    Tarifa: 1150,
    Propina: 100,
    '% Propina': 8.7,
    Servicio: 125,
    FdH: 0,
    'Tasa IVA': '16%',
    IVA: 220,
    Total: 1595,
  }))
  return {
    title: 'Nota de servicio NOT-20260904-QA-V1',
    filename: 'nota-NOT-20260904-QA-V1',
    filters: {},
    summary: {
      Receptor: 'Cliente Corporativo QA, S.A. de C.V.',
      Alcance: 'Tramo completo',
      RFC: 'CCQ010101BB2',
      Pasajero: null,
      Servicio: 'ITN-2026-0042',
      Versión: 1,
      Estado: 'issued',
      Emisión: new Date('2026-09-04T16:30:00.000Z'),
      Emitió: 'Operaciones QA',
      Presupuesto: lineCount * 1000,
      WT: lineCount * 100,
      Ajuste: lineCount * 50,
      Tarifa: lineCount * 1150,
      Propinas: lineCount * 100,
      'Cargo de servicio': lineCount * 125,
      'Recargo FdH': 0,
      IVA: lineCount * 220,
      Total: lineCount * 1595,
      Moneda: 'MXN',
    },
    sheets: [
      { name: 'Desglose financiero', rows: financial },
      {
        name: 'Rutas y pasajeros',
        rows: financial.map((row, index) => ({
          Tramo: row.Tramo ?? null,
          Folio: row.Folio ?? null,
          Fecha: new Date(`2026-09-${String(4 + (index % 20)).padStart(2, '0')}T15:00:00.000Z`),
          Pasajero: `Pasajero ${index + 1}`,
          Origen: `Origen corporativo ${index + 1}`,
          Destino: `Destino corporativo ${index + 1}`,
        })),
      },
    ],
  }
}

describe('official service-note document renderer', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('renders the COT visual hierarchy with close totals, parties, routes and traceability', async () => {
    vi.stubEnv('QUOTE_ISSUER_LEGAL_NAME', 'DIVOC Transportación Ejecutiva, S.A. de C.V.')
    vi.stubEnv('QUOTE_ISSUER_RFC', 'DTE010101AA1')
    const pdf = inspectPdf(await renderServiceNotePdf(noteDataset()))
    const text = pdf.pageTexts.join(' ')

    expect(pdf.pages[0]?.dictionary).toContain('/MediaBox [0 0 612 792]')
    expect(text).toContain('NOTA DE SERVICIO')
    expect(text).toContain('TOTAL DEL CIERRE FINANCIERO')
    expect(text).toContain('Cliente Corporativo QA, S.A. de C.V.')
    expect(text).toContain('CONCILIACIÓN DEL SERVICIO')
    expect(text).toContain('COMPOSICIÓN DEL COBRO')
    expect(text).toContain('Origen corporativo 1')
    expect(text).toContain('Trazabilidad del cierre')
    expect(text).toContain('$1,595.00 MXN')
  })

  it('prints agreed policies in full over continuation pages and the updated contact', async () => {
    vi.stubEnv('QUOTE_ISSUER_EMAIL', 'divocte@gmail.com')
    const dataset = noteDataset()
    dataset.sheets.push({ name: 'Condiciones comerciales', rows: [
      { Concepto: 'Incluye', Condición: 'Traslado en ruta.' },
      { Concepto: 'No incluye', Condición: 'Propinas.' },
      { Concepto: 'Cargos adicionales', Condición: 'Espera adicional con cargo. '.repeat(200) + 'FIN-CARGOS' },
      { Concepto: 'Política de cancelación', Condición: 'Cancelar seg?n acuerdo. '.repeat(200) + 'FIN-CANCELACION' },
    ] })
    const pdf = inspectPdf(await renderServiceNotePdf(dataset))
    const text = pdf.pageTexts.join(' ')
    expect(pdf.pages.length).toBeGreaterThan(2)
    for (const expected of ['Incluye:', 'No incluye:', 'Cargos adicionales:', 'Política de cancelación:', 'FIN-CARGOS', 'FIN-CANCELACION']) expect(text).toContain(expected)
    for (const page of pdf.pageTexts) expect(page).toContain('reservaciones@cdivoc.com')
    expect(text).not.toContain('divocte@gmail.com')
  })

  it('keeps a normal one-segment note on one page', async () => {
    const pdf = inspectPdf(await renderServiceNotePdf(noteDataset()))
    expect(pdf.pages).toHaveLength(1)
    expect(pdf.pageTexts[0]).toContain('Página 1 de 1')
  })

  it('paginates long notes with continuation context and numbered footers', async () => {
    const dataset = noteDataset(15)
    const pdf = inspectPdf(await renderServiceNotePdf(dataset))

    expect(pdf.pages.length).toBeGreaterThan(2)
    pdf.pageTexts.forEach((text, index) => {
      expect(text).toContain('NOT-20260904-QA-V1')
      expect(text).toContain(`Página ${index + 1} de ${pdf.pages.length}`)
      expect(text).toContain(`Plantilla ${SERVICE_NOTE_DOCUMENT_TEMPLATE_VERSION}`)
      if (index > 0) expect(text).toContain('continuación')
    })
    expect(pdf.pageTexts.join(' ')).toContain('DIV-015')
  })

  it('preserves saved negative adjustments, cancellation and passenger-specific routes', async () => {
    const dataset = noteDataset(2)
    dataset.summary.Estado = 'cancelled'
    dataset.summary.Ajuste = -75
    dataset.summary.Alcance = 'Por pasajero'
    dataset.sheets[0]!.rows[1]!.Folio = 'DIV-001'
    dataset.sheets[0]!.rows[1]!.Tramo = 1
    dataset.sheets[0]!.rows[1]!.Ajuste = -75
    dataset.sheets[1]!.rows[1]!.Folio = 'DIV-001'
    dataset.sheets[1]!.rows[1]!.Tramo = 1
    const text = inspectPdf(await renderServiceNotePdf(dataset)).pageTexts.join(' ')
    expect(text).toContain('Estado documental: Cancelada')
    expect(text).toContain('-$75.00')
    expect(text).toContain('Origen corporativo 1')
    expect(text).toContain('Origen corporativo 2')
    expect(text).toContain('$3,190.00 MXN')
    expect(text).not.toContain('Válida hasta')
    expect(text).not.toContain('CONDICIONES PRINCIPALES')
  })

  it('preserves oversized recipient names and routes through continuation pages', async () => {
    const dataset = noteDataset()
    dataset.summary.Receptor = 'Cliente con razón social extensa. '.repeat(80) + 'FIN-RECEPTOR'
    dataset.sheets[1]!.rows[0]!.Origen = 'Dirección completa del servicio. '.repeat(200) + 'FIN-ORIGEN'
    const pdf = inspectPdf(await renderServiceNotePdf(dataset))
    const text = pdf.pageTexts.join(' ')
    expect(text).toContain('FIN-RECEPTOR')
    expect(text).toContain('FIN-ORIGEN')
    expect(text).toContain('Destino corporativo 1')
    expect(text).toContain('$1,595.00 MXN')
    pdf.pageTexts.forEach((page, index) => expect(page).toContain(`Página ${index + 1} de ${pdf.pages.length}`))
  })
})
