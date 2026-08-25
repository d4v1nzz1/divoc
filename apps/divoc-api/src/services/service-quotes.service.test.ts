import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => {
  class Decimal {
    value: number
    constructor(value: number | string | Decimal) { this.value = value instanceof Decimal ? value.value : Number(value) }
    add(value: number | string | Decimal) { return new Decimal(this.value + Number(value instanceof Decimal ? value.value : value)) }
    toFixed(digits: number) { return this.value.toFixed(digits) }
    toString() { return String(this.value) }
  }
  return {
    prisma: {
      itinerary: { findUnique: vi.fn() },
      serviceQuote: { findFirst: vi.fn(), findUnique: vi.fn(), findFirstOrThrow: vi.fn() },
      quoteDelivery: { create: vi.fn() },
      notification: { create: vi.fn() },
      quoteTermsTemplate: { findFirst: vi.fn() },
      user: { findUnique: vi.fn() },
      $transaction: vi.fn(),
    },
    Prisma: {
      Decimal,
      TransactionIsolationLevel: { Serializable: 'Serializable' },
    },
  }
})

vi.mock('./quote-document-renderer', () => ({
  QUOTE_DOCUMENT_SCHEMA_VERSION: 'quote-document.v1',
  QUOTE_DOCUMENT_TEMPLATE_VERSION: '2026.08.1',
  renderQuoteDocument: vi.fn().mockResolvedValue(Buffer.from('%PDF-official')),
}))

vi.mock('../realtime/socket', () => ({
  emitToOps: vi.fn(),
  emitDashboardUpdate: vi.fn(),
}))

import { Prisma, prisma } from '@divoc/db'
import { emitDashboardUpdate, emitToOps } from '../realtime/socket'
import {
  acceptServiceQuoteForClient,
  acceptServiceQuoteManually,
  getServiceQuotePdf,
  previewServiceQuote,
  publishServiceQuote,
  sendServiceQuoteEmail,
} from './service-quotes.service'

function segment(overrides: Record<string, unknown> = {}) {
  return {
    id: 'res-1',
    folio: 'DIV-1',
    itinerarySequence: 1,
    scheduledAt: new Date('2026-08-01T15:00:00Z'),
    passengerName: 'Ana',
    pickup: 'A',
    dropoff: 'B',
    status: 'confirmed',
    category: 'local',
    passengers: 1,
    budgetAmount: new Prisma.Decimal(1000),
    clientId: 'client-1',
    vehicle: { plate: 'ABC123', capacity: 4 },
    ...overrides,
  }
}

function quoteRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'quote-1',
    folio: 'COT-1',
    version: 1,
    status: 'published',
    itineraryId: 'itin-1',
    itinerary: { folio: 'ITN-1' },
    clientId: 'client-1',
    client: { name: 'Cliente' },
    currency: 'MXN',
    budgetTotal: new Prisma.Decimal(1500),
    publishedAt: new Date('2026-08-01T10:00:00Z'),
    validUntil: new Date('2026-08-16T10:00:00Z'),
    publishedBy: { name: 'Ops' },
    acceptedAt: null,
    acceptedBy: null,
    cancelledAt: null,
    cancellationReason: null,
    lines: [],
    deliveries: [],
    ...overrides,
  }
}

function quoteSnapshot() {
  return {
    schemaVersion: 'quote-document.v1',
    templateVersion: '2026.08.1',
    quote: {
      id: 'quote-1', folio: 'COT-1', version: 1, status: 'published',
      issuedAt: '2026-08-01T10:00:00.000Z', validUntil: '2026-08-16T10:00:00.000Z',
      currency: 'MXN', locale: 'es-MX', timeZone: 'America/Ciudad_Juarez', itineraryFolio: 'ITN-1',
    },
    issuer: { legalName: 'DIVOC' },
    customer: { legalName: 'Cliente' },
    lines: [],
    totals: { subtotal: '1500.00', discount: '0.00', taxes: [], total: '1500.00', taxDisclosure: 'Sin desglose.' },
    terms: { inclusions: [], exclusions: [] },
    publishedBy: { name: 'Ops' },
    acceptance: null,
    verification: { code: 'COT-1:1' },
  }
}

describe('service-quotes.service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('fetch', vi.fn())
    delete process.env.QUOTE_EMAIL_FROM
    delete process.env.EMAIL_FROM
    delete process.env.EMAIL_PROVIDER
    delete process.env.RESEND_API_KEY
    delete process.env.SENDGRID_API_KEY
    vi.mocked(prisma.itinerary.findUnique).mockResolvedValue({
      id: 'itin-1',
      folio: 'ITN-1',
      reservations: [segment(), segment({ id: 'res-2', folio: 'DIV-2', itinerarySequence: 2, budgetAmount: new Prisma.Decimal(500) })],
    } as never)
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ name: 'Ops' } as never)
  })

  it('sums active segment budgets without WT or final charges', async () => {
    const preview = await previewServiceQuote('itin-1')
    expect(preview.budgetTotal).toBe('1500.00')
    expect(preview.lines).toHaveLength(2)
    expect(preview.lines[0]).toMatchObject({ reservationFolio: 'DIV-1', budgetAmount: '1000.00' })
  })

  it('excludes cancelled, no-show and merged segments from the quote', async () => {
    vi.mocked(prisma.itinerary.findUnique).mockResolvedValue({
      id: 'itin-1',
      folio: 'ITN-1',
      reservations: [
        segment(),
        segment({ id: 'res-2', folio: 'DIV-2', itinerarySequence: 2, status: 'cancelled', budgetAmount: new Prisma.Decimal(999) }),
        segment({ id: 'res-3', folio: 'DIV-3', itinerarySequence: 3, status: 'merged', budgetAmount: new Prisma.Decimal(999) }),
      ],
    } as never)
    const preview = await previewServiceQuote('itin-1')
    expect(preview.budgetTotal).toBe('1000.00')
    expect(preview.lines.map(line => line.reservationFolio)).toEqual(['DIV-1'])
  })

  it('blocks publishing when an active segment has no budget', async () => {
    vi.mocked(prisma.itinerary.findUnique).mockResolvedValue({
      id: 'itin-1',
      folio: 'ITN-1',
      reservations: [segment({ budgetAmount: null })],
    } as never)
    await expect(previewServiceQuote('itin-1')).rejects.toMatchObject({ statusCode: 422 })
  })

  it('publishes immutable versions and records a portal delivery', async () => {
    vi.mocked(prisma.serviceQuote.findFirst).mockResolvedValue({ version: 1 } as never)
    const create = vi.fn().mockResolvedValue(quoteRow({ version: 2 }))
    vi.mocked(prisma.$transaction).mockImplementation(async (callback: unknown) => {
      const tx = {
        serviceQuote: { create },
        auditLog: { create: vi.fn() },
      }
      return (callback as (tx: unknown) => Promise<unknown>)(tx)
    })
    const quote = await publishServiceQuote('itin-1', 'user-1', null)
    expect(quote.version).toBe(2)
    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        snapshot: expect.objectContaining({ schemaVersion: 'quote-document.v1' }),
        publishedPdfData: Buffer.from('%PDF-official'),
        publishedPdfSha256: expect.stringMatching(/^[0-9a-f]{64}$/),
      }),
    }))
  })

  it('accepts a client-owned published quote', async () => {
    vi.mocked(prisma.serviceQuote.findFirst).mockResolvedValue({
      id: 'quote-1', folio: 'COT-1', status: 'published', itineraryId: 'itin-1',
      itinerary: { folio: 'ITN-1' }, clientId: 'client-1', currency: 'MXN',
      budgetTotal: new Prisma.Decimal(1500), version: 1, lines: [{ reservationId: 'res-1' }],
      validUntil: new Date('2099-08-16T10:00:00Z'), snapshot: quoteSnapshot(),
    } as never)
    const updateMany = vi.fn().mockResolvedValue({ count: 1 })
    const notification = {
      id: 'notification-1', type: 'service_quote_accepted', status: 'pending', severity: 'info',
      title: 'Cotización aceptada', message: 'Aceptada', data: {}, reservation: { id: 'res-1', folio: 'DIV-1' },
      client: { id: 'client-1', name: 'Cliente', commercialName: null }, changeRequest: null,
      claimedAt: null, claimedBy: null, resolvedAt: null, resolvedBy: null, resolutionCode: null,
      resolutionNote: null, createdAt: new Date(), updatedAt: new Date(),
    }
    const createNotification = vi.fn().mockResolvedValue(notification)
    vi.mocked(prisma.$transaction).mockImplementation(async (callback: unknown) => {
      const tx = {
        serviceQuote: {
          updateMany,
          findUniqueOrThrow: vi.fn().mockResolvedValue(quoteRow({ status: 'accepted', acceptedAt: new Date('2026-08-01T12:00:00Z'), acceptedBy: { name: 'Cliente' } })),
        },
        auditLog: { create: vi.fn() },
        notification: { create: createNotification },
        itinerary: { update: vi.fn() },
      }
      return (callback as (tx: unknown) => Promise<unknown>)(tx)
    })
    const quote = await acceptServiceQuoteForClient('quote-1', 'user-1', 'client-1', null)
    expect(quote.status).toBe('accepted')
    expect(quote.acceptedAt).toBeTruthy()
    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ status: 'published', acceptedAt: null }),
      data: expect.objectContaining({
        acceptedPdfData: Buffer.from('%PDF-official'),
        acceptedPdfSha256: expect.stringMatching(/^[0-9a-f]{64}$/),
      }),
    }))
    expect(createNotification).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        type: 'service_quote_accepted',
        dedupeKey: 'service-quote-accepted:quote-1',
        reservationId: 'res-1',
        clientId: 'client-1',
        data: expect.objectContaining({
          quoteId: 'quote-1',
          quoteFolio: 'COT-1',
          quoteVersion: 1,
          itineraryId: 'itin-1',
          itineraryFolio: 'ITN-1',
          budgetTotal: '1500.00',
          currency: 'MXN',
        }),
      }),
    }))
    expect(emitToOps).toHaveBeenCalledWith('notification:created', notification)
    expect(emitDashboardUpdate).toHaveBeenCalledWith('service_quote:accepted')
  })

  it('does not emit acceptance events when the transaction rolls back', async () => {
    vi.mocked(prisma.serviceQuote.findFirst).mockResolvedValue({
      id: 'quote-1', folio: 'COT-1', status: 'published', itineraryId: 'itin-1',
      itinerary: { folio: 'ITN-1' }, clientId: 'client-1', currency: 'MXN',
      budgetTotal: new Prisma.Decimal(1500), version: 1, lines: [{ reservationId: 'res-1' }],
      validUntil: new Date('2099-08-16T10:00:00Z'), snapshot: quoteSnapshot(),
    } as never)
    vi.mocked(prisma.$transaction).mockRejectedValue(new Error('transaction rolled back'))

    await expect(acceptServiceQuoteForClient('quote-1', 'user-1', 'client-1', null))
      .rejects.toThrow('transaction rolled back')

    expect(emitToOps).not.toHaveBeenCalled()
    expect(emitDashboardUpdate).not.toHaveBeenCalled()
  })

  it('records guest approval without confirming reservation segments', async () => {
    vi.mocked(prisma.serviceQuote.findFirst).mockResolvedValue(null)
    vi.mocked(prisma.serviceQuote.findUnique).mockResolvedValue({
      id: 'quote-guest', folio: 'COT-GUEST', status: 'published', itineraryId: 'itin-1',
      itinerary: { folio: 'ITN-1', customerName: 'Ana' }, clientId: null, currency: 'MXN',
      budgetTotal: new Prisma.Decimal(1500), version: 1, lines: [{ reservationId: 'res-1' }],
      validUntil: new Date('2099-08-16T10:00:00Z'), snapshot: quoteSnapshot(),
    } as never)
    const updateMany = vi.fn().mockResolvedValue({ count: 1 })
    const updateItinerary = vi.fn()
    vi.mocked(prisma.$transaction).mockImplementation(async (callback: unknown) => {
      const tx = {
        serviceQuote: {
          updateMany,
          findUniqueOrThrow: vi.fn().mockResolvedValue(quoteRow({
            id: 'quote-guest', clientId: null, client: null, status: 'accepted',
            acceptedAt: new Date('2026-08-01T12:00:00Z'), acceptedBy: { name: 'Reservaciones' },
            acceptanceSource: 'ops_manual', acceptanceChannel: 'whatsapp', acceptanceNote: 'Mensaje recibido',
          })),
        },
        itinerary: { update: updateItinerary },
        auditLog: { create: vi.fn() },
        notification: { create: vi.fn().mockResolvedValue({ id: 'notification-1' }) },
      }
      return (callback as (tx: unknown) => Promise<unknown>)(tx)
    })

    const quote = await acceptServiceQuoteManually(
      'quote-guest', { channel: 'whatsapp', note: 'Mensaje recibido' }, 'user-1', null,
    )

    expect(quote.status).toBe('accepted')
    expect(updateItinerary).toHaveBeenCalledWith({ where: { id: 'itin-1' }, data: { designStatus: 'quote_approved' } })
    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.not.objectContaining({ status: 'confirmed' }),
    }))
  })

  it('returns the exact stored artifact for subsequent downloads', async () => {
    vi.mocked(prisma.serviceQuote.findUnique).mockResolvedValue({
      id: 'quote-1',
      folio: 'COT-1',
      snapshot: quoteSnapshot(),
      acceptedAt: null,
      acceptedBy: null,
      publishedPdfData: Buffer.from('%PDF-frozen'),
      publishedPdfSha256: 'b'.repeat(64),
      acceptedPdfData: null,
      acceptedPdfSha256: null,
    } as never)

    const artifact = await getServiceQuotePdf('quote-1')

    expect(artifact).toEqual({
      filename: 'cotizacion-COT-1',
      pdf: Buffer.from('%PDF-frozen'),
      sha256: 'b'.repeat(64),
    })
  })

  it('records a failed email delivery when provider credentials are missing', async () => {
    vi.mocked(prisma.serviceQuote.findUnique).mockResolvedValue({
      id: 'quote-1',
      folio: 'COT-1',
      status: 'published',
      itineraryId: 'itin-1',
      version: 1,
      validUntil: new Date('2099-08-16T10:00:00Z'),
      budgetTotal: new Prisma.Decimal(1500),
      client: { email: 'cliente@example.com', apContactEmail: null, name: 'Cliente' },
      snapshot: quoteSnapshot(),
      acceptedAt: null,
      acceptedBy: null,
      publishedPdfData: Buffer.from('%PDF-official'),
      publishedPdfSha256: 'a'.repeat(64),
      acceptedPdfData: null,
      acceptedPdfSha256: null,
    } as never)
    vi.mocked(prisma.quoteDelivery.create).mockResolvedValue({ id: 'delivery-1' } as never)
    vi.mocked(prisma.$transaction).mockImplementation(async (callback: unknown) => {
      const tx = {
        quoteDelivery: { update: vi.fn() },
        auditLog: { create: vi.fn() },
        itinerary: { update: vi.fn() },
        serviceQuote: { findUniqueOrThrow: vi.fn().mockResolvedValue(quoteRow()) },
      }
      return (callback as (tx: unknown) => Promise<unknown>)(tx)
    })
    await expect(sendServiceQuoteEmail('quote-1', 'user-1', null)).rejects.toMatchObject({ statusCode: 422 })
    expect(prisma.quoteDelivery.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ channel: 'email', status: 'queued', recipient: 'cliente@example.com' }),
    }))
  })

  it('uses the temporary DIVOC Outlook sender by default', async () => {
    process.env.EMAIL_PROVIDER = 'resend'
    process.env.RESEND_API_KEY = 'test-key'
    vi.mocked(fetch).mockResolvedValue({ ok: true } as never)
    vi.mocked(prisma.serviceQuote.findUnique).mockResolvedValue({
      id: 'quote-1',
      folio: 'COT-1',
      status: 'published',
      itineraryId: 'itin-1',
      version: 1,
      validUntil: new Date('2099-08-16T10:00:00Z'),
      budgetTotal: new Prisma.Decimal(1500),
      client: { email: 'cliente@example.com', apContactEmail: null, name: 'Cliente' },
      snapshot: quoteSnapshot(),
      acceptedAt: null,
      acceptedBy: null,
      publishedPdfData: Buffer.from('%PDF-official'),
      publishedPdfSha256: 'a'.repeat(64),
      acceptedPdfData: null,
      acceptedPdfSha256: null,
    } as never)
    vi.mocked(prisma.quoteDelivery.create).mockResolvedValue({ id: 'delivery-1' } as never)
    vi.mocked(prisma.$transaction).mockImplementation(async (callback: unknown) => {
      const tx = {
        quoteDelivery: { update: vi.fn() },
        auditLog: { create: vi.fn() },
        itinerary: { update: vi.fn() },
        serviceQuote: { findUniqueOrThrow: vi.fn().mockResolvedValue(quoteRow()) },
      }
      return (callback as (tx: unknown) => Promise<unknown>)(tx)
    })

    await sendServiceQuoteEmail('quote-1', 'user-1', null)

    expect(fetch).toHaveBeenCalledWith('https://api.resend.com/emails', expect.objectContaining({
      body: expect.stringContaining('"from":"divocte@outlook.com"'),
    }))
  })
})
