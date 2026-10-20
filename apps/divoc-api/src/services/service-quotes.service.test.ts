import crypto from 'crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => {
  class Decimal {
    value: number
    constructor(value: number | string | Decimal) { this.value = value instanceof Decimal ? value.value : Number(value) }
    add(value: number | string | Decimal) { return new Decimal(this.value + Number(value instanceof Decimal ? value.value : value)) }
    sub(value: number | string | Decimal) { return new Decimal(this.value - Number(value instanceof Decimal ? value.value : value)) }
    greaterThan(value: number | string | Decimal) { return this.value > Number(value instanceof Decimal ? value.value : value) }
    mul(value: number | string | Decimal) { return new Decimal(this.value * Number(value instanceof Decimal ? value.value : value)) }
    div(value: number | string | Decimal) { return new Decimal(this.value / Number(value instanceof Decimal ? value.value : value)) }
    toDecimalPlaces(digits: number) {
      const factor = 10 ** digits
      return new Decimal(Math.floor((this.value + Number.EPSILON) * factor) / factor)
    }
    toFixed(digits: number) { return this.value.toFixed(digits) }
    toString() { return String(this.value) }
  }
  return {
    prisma: {
      itinerary: { findUnique: vi.fn() },
      serviceQuote: { findFirst: vi.fn(), findUnique: vi.fn(), findFirstOrThrow: vi.fn() },
      quoteDelivery: { create: vi.fn(), findUnique: vi.fn() },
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

vi.mock('./reservations.service', () => ({
  convertApprovedRequestToReservations: vi.fn().mockResolvedValue([]),
}))

vi.mock('./microsoft-graph-email.service', async importOriginal => ({
  ...await importOriginal<typeof import('./microsoft-graph-email.service')>(),
  microsoftGraphEmailConfigured: vi.fn(() => Boolean(
    process.env.M365_TENANT_ID
    && process.env.M365_CLIENT_ID
    && process.env.M365_CLIENT_CERTIFICATE_PATH,
  )),
  reservationsTeamEmail: vi.fn(() => 'reservaciones@cdivoc.com'),
  sendMicrosoftGraphEmail: vi.fn().mockResolvedValue(undefined),
}))

import { Prisma, prisma } from '@divoc/db'
import { emitDashboardUpdate, emitToOps } from '../realtime/socket'
import { sendMicrosoftGraphEmail } from './microsoft-graph-email.service'
import {
  acceptServiceQuoteForClient,
  acceptServiceQuoteFromEmail,
  acceptServiceQuoteManually,
  currentQuoteHasUnpublishedChanges,
  getServiceQuotePdf,
  getPublicQuoteAcceptance,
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
    paymentType: 'cxc',
    authorizedPaymentMethod: null,
    clientId: 'client-1',
    service: null,
    events: [],
    vehicle: { plate: 'ABC123', capacity: 4 },
    ...overrides,
  }
}

function quotePricing() {
  return {
    servicePercent: 0, tolls: 0, floorFee: 0, pets: 0,
    additionalPurchases: 0, waitingTime: 0, vatPercent: 16,
    updatedAt: '2026-09-13T18:00:00.000Z', updatedByName: 'Ops',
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

function acceptanceLines() {
  return [
    {
      reservationId: 'res-1', sequence: 1, reservationFolio: 'DIV-1',
      scheduledAt: new Date('2026-08-01T15:00:00Z'), passengerName: 'Ana', pickup: 'A', dropoff: 'B',
      category: 'local', passengers: 1, vehicleClass: 'suv', vehiclePlate: 'ABC123',
      terminalStatus: 'confirmed', budgetAmount: new Prisma.Decimal(1000), paymentMethod: null,
    },
    {
      reservationId: 'res-2', sequence: 2, reservationFolio: 'DIV-2',
      scheduledAt: new Date('2026-08-01T15:00:00Z'), passengerName: 'Ana', pickup: 'A', dropoff: 'B',
      category: 'local', passengers: 1, vehicleClass: 'suv', vehiclePlate: 'ABC123',
      terminalStatus: 'confirmed', budgetAmount: new Prisma.Decimal(500), paymentMethod: null,
    },
  ]
}

function acceptanceRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'quote-1', folio: 'COT-1', status: 'published', itineraryId: 'itin-1',
    itinerary: { folio: 'ITN-1', customerName: 'Cliente' }, clientId: 'client-1', currency: 'MXN',
    budgetTotal: new Prisma.Decimal(1500), version: 1,
    publishedAt: new Date('2026-08-01T10:00:00Z'), validUntil: new Date('2099-08-16T10:00:00Z'),
    snapshot: quoteSnapshot(), designFingerprint: null, lines: acceptanceLines(),
    ...overrides,
  }
}

describe('service-quotes.service', () => {
  afterEach(() => vi.unstubAllEnvs())
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('fetch', vi.fn())
    delete process.env.QUOTE_EMAIL_FROM
    delete process.env.EMAIL_FROM
    delete process.env.EMAIL_PROVIDER
    delete process.env.RESEND_API_KEY
    delete process.env.SENDGRID_API_KEY
    delete process.env.M365_TENANT_ID
    delete process.env.M365_CLIENT_ID
    delete process.env.M365_CLIENT_CERTIFICATE_PATH
    vi.mocked(prisma.itinerary.findUnique).mockResolvedValue({
      id: 'itin-1',
      folio: 'ITN-1',
      clientId: 'client-1',
      client: { name: 'Cliente' },
      quotePricing: quotePricing(),
      reservations: [segment(), segment({ id: 'res-2', folio: 'DIV-2', itinerarySequence: 2, budgetAmount: new Prisma.Decimal(500) })],
    } as never)
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ name: 'Ops' } as never)
  })

  it('uses the active segment sum as the base before saved quote taxes', async () => {
    const preview = await previewServiceQuote('itin-1')
    expect(preview.pricingBreakdown?.baseTariffCost).toBe('1500.00')
    expect(preview.budgetTotal).toBe('1740.00')
    expect(preview.lines).toHaveLength(2)
    expect(preview.lines[0]).toMatchObject({ reservationFolio: 'DIV-1', budgetAmount: '1000.00' })
  })

  it('uses the saved percentage exceptions as the emitted quote total', async () => {
    vi.mocked(prisma.itinerary.findUnique).mockResolvedValue({
      id: 'itin-1', folio: 'ITN-1', clientId: 'client-1', client: { name: 'Cliente' },
      quotePricing: {
        ...quotePricing(), servicePercent: 10, tolls: 100, floorFee: 50,
        pets: 25, additionalPurchases: 75, waitingTime: 250, vatPercent: 8,
      },
      reservations: [segment({
        service: { id: 'service-1' },
        events: [{ metadata: { waitingCostAtClose: '250.00' } }],
      })],
    } as never)

    const preview = await previewServiceQuote('itin-1')
    expect(preview.pricingBreakdown).toMatchObject({
      baseTariffCost: '1000.00', serviceAmount: '125.00', serviceSubtotal: '1375.00',
      additionalCostsSubtotal: '1250.00', preTaxSubtotal: '1625.00', vatAmount: '130.00',
    })
    expect(preview.budgetTotal).toBe('1755.00')
  })

  it('rejects a public itinerary header that contains a corporate tramo', async () => {
    vi.mocked(prisma.itinerary.findUnique).mockResolvedValue({
      id: 'itin-public',
      folio: 'ITN-PUBLIC',
      clientId: null,
      client: null,
      reservations: [segment({ clientId: 'client-1' })],
    } as never)

    await expect(previewServiceQuote('itin-public')).rejects.toMatchObject({
      statusCode: 422,
      message: 'Los tramos de público general no deben mezclar clientes corporativos',
    })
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

  it('blocks publishing a direct-payment segment until its method is defined', async () => {
    vi.mocked(prisma.itinerary.findUnique).mockResolvedValue({
      id: 'itin-1', folio: 'ITN-1', clientId: 'client-1', client: { name: 'Cliente' },
      quotePricing: quotePricing(),
      reservations: [segment({ paymentType: 'direct', authorizedPaymentMethod: null })],
    } as never)

    await expect(publishServiceQuote('itin-1', 'user-1', null)).rejects.toMatchObject({
      statusCode: 422,
      message: 'Defina la forma de pago del tramo DIV-1 antes de publicar la cotización',
    })
  })

  it('freezes the direct-payment method in the published quote line', async () => {
    vi.mocked(prisma.itinerary.findUnique).mockResolvedValue({
      id: 'itin-1', folio: 'ITN-1', clientId: 'client-1', client: { name: 'Cliente' },
      quotePricing: quotePricing(),
      reservations: [segment({ paymentType: 'direct', authorizedPaymentMethod: 'transfer' })],
    } as never)
    vi.mocked(prisma.serviceQuote.findFirst).mockResolvedValue(null)
    const create = vi.fn().mockResolvedValue(quoteRow())
    vi.mocked(prisma.$transaction).mockImplementation(async (callback: unknown) => (
      (callback as (tx: unknown) => Promise<unknown>)({
        serviceQuote: { create },
        quoteDelivery: { updateMany: vi.fn() },
        reservationRequest: { updateMany: vi.fn() },
        auditLog: { create: vi.fn() },
      })
    ))

    await publishServiceQuote('itin-1', 'user-1', null)

    expect(create.mock.calls[0]?.[0].data.lines.create[0]).toMatchObject({
      reservationId: 'res-1',
      paymentMethod: 'transfer',
    })
  })

  it.each(['', '   '])('prints saved policies when Docker supplies empty overrides (%j)', async empty => {
    vi.stubEnv('QUOTE_ADDITIONAL_CHARGES', empty)
    vi.stubEnv('QUOTE_CANCELLATION_POLICY', empty)
    vi.stubEnv('QUOTE_ISSUER_EMAIL', 'divocte@gmail.com')
    vi.mocked(prisma.quoteTermsTemplate.findFirst).mockResolvedValue({
      id: 'terms-1', version: 1, active: true, createdAt: new Date(), createdBy: { name: 'Admin' },
      inclusions: ['Traslado'], exclusions: ['Propinas'], additionalCharges: 'Espera con cargo.',
      cancellationPolicy: 'Cancelación seg?n acuerdo.', taxDisclosure: 'IVA desglosado.',
    } as never)
    vi.mocked(prisma.serviceQuote.findFirst).mockResolvedValue(null)
    const create = vi.fn().mockResolvedValue(quoteRow())
    vi.mocked(prisma.$transaction).mockImplementation(async (callback: unknown) => (
      (callback as (tx: unknown) => Promise<unknown>)({
        quoteTermsTemplate: prisma.quoteTermsTemplate, serviceQuote: { create },
        quoteDelivery: { updateMany: vi.fn() }, reservationRequest: { updateMany: vi.fn() }, auditLog: { create: vi.fn() },
      })
    ))
    await publishServiceQuote('itin-1', 'user-1', null)
    expect(create.mock.calls[0]?.[0].data.snapshot).toMatchObject({
      issuer: { email: 'reservaciones@cdivoc.com' },
      terms: { additionalCharges: 'Espera con cargo.', cancellationPolicy: 'Cancelación seg?n acuerdo.' },
    })
    vi.mocked(prisma.quoteTermsTemplate.findFirst).mockResolvedValue(null)
  })

  it('publishes immutable versions and records a portal delivery', async () => {
    vi.mocked(prisma.serviceQuote.findFirst).mockResolvedValue({ version: 1 } as never)
    const create = vi.fn().mockResolvedValue(quoteRow({ version: 2 }))
    vi.mocked(prisma.$transaction).mockImplementation(async (callback: unknown) => {
      const tx = {
        quoteTermsTemplate: prisma.quoteTermsTemplate,
        serviceQuote: { create },
        quoteDelivery: { updateMany: vi.fn() },
        reservationRequest: { updateMany: vi.fn() },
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
    const publishedData = create.mock.calls[0]?.[0].data
    if (!publishedData?.designFingerprint) throw new Error('Expected design fingerprint')
    vi.mocked(prisma.serviceQuote.findUnique).mockResolvedValue({
      designFingerprint: publishedData.designFingerprint,
      schemaVersion: 2,
    } as never)
    expect(await currentQuoteHasUnpublishedChanges('itin-1', quote)).toBe(false)
    vi.mocked(prisma.itinerary.findUnique).mockResolvedValue({
      id: 'itin-1', folio: 'ITN-1',
      reservations: [
        segment({
          stops: [{
            sequence: 1, address: 'Parada nueva', lat: null, lng: null, placeId: null,
            countryCode: 'MX', plannedAt: new Date('2026-08-01T15:10:00Z'),
          }],
        }),
        segment({ id: 'res-2', folio: 'DIV-2', itinerarySequence: 2, budgetAmount: new Prisma.Decimal(500) }),
      ],
    } as never)
    expect(await currentQuoteHasUnpublishedChanges('itin-1', quote)).toBe(true)
  })

  it('blocks publication until the financial structure is saved', async () => {
    vi.mocked(prisma.itinerary.findUnique).mockResolvedValue({
      id: 'itin-1', folio: 'ITN-1', clientId: 'client-1', client: { name: 'Cliente' },
      quotePricing: null, reservations: [segment()],
    } as never)

    await expect(publishServiceQuote('itin-1', 'user-1', null)).rejects.toMatchObject({
      statusCode: 422,
      message: 'Guarde la estructura financiera antes de publicar la cotización',
    })
  })

  it('freezes the discount in the document and detects reason or type changes with the same total', async () => {
    const draft = {
      id: 'itin-1', folio: 'ITN-1', clientId: 'client-1', client: { name: 'Cliente' },
      quotePricing: { ...quotePricing(), discount: { type: 'percentage', value: 10, reason: 'Convenio original' } },
      reservations: [segment()],
    }
    vi.mocked(prisma.itinerary.findUnique).mockResolvedValue(draft as never)
    vi.mocked(prisma.serviceQuote.findFirst).mockResolvedValue(null)
    const create = vi.fn().mockResolvedValue(quoteRow())
    vi.mocked(prisma.$transaction).mockImplementation(async (callback: unknown) => (callback as (tx: unknown) => Promise<unknown>)({
      serviceQuote: { create }, quoteDelivery: { updateMany: vi.fn() }, reservationRequest: { updateMany: vi.fn() }, auditLog: { create: vi.fn() },
    }))
    const quote = await publishServiceQuote('itin-1', 'user-1', null)
    const saved = create.mock.calls[0]![0].data
    expect(saved.snapshot.totals).toMatchObject({
      subtotal: '1000.00', discount: '100.00', total: '1044.00',
      financialBreakdown: { preDiscountSubtotal: '1000.00', preTaxSubtotal: '900.00', discount: { type: 'percentage', value: '10.00', amount: '100.00', reason: 'Convenio original' } },
    })
    vi.mocked(prisma.serviceQuote.findUnique).mockResolvedValue({ designFingerprint: saved.designFingerprint, schemaVersion: 2 } as never)
    expect(await currentQuoteHasUnpublishedChanges('itin-1', quote)).toBe(false)
    for (const discount of [
      { type: 'percentage', value: 10, reason: 'Motivo diferente' },
      { type: 'fixed', value: 100, reason: 'Convenio original' },
    ]) {
      vi.mocked(prisma.itinerary.findUnique).mockResolvedValue({ ...draft, quotePricing: { ...draft.quotePricing, discount } } as never)
      expect(await currentQuoteHasUnpublishedChanges('itin-1', quote)).toBe(true)
    }
  })

  it('accepts a client-owned published quote', async () => {
    vi.mocked(prisma.serviceQuote.findFirst).mockResolvedValue(acceptanceRow() as never)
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
        quoteTermsTemplate: prisma.quoteTermsTemplate,
        serviceQuote: {
          findFirst: vi.fn().mockResolvedValueOnce(acceptanceRow()).mockResolvedValueOnce(null),
          updateMany,
          findUniqueOrThrow: vi.fn().mockResolvedValue(quoteRow({ status: 'accepted', acceptedAt: new Date('2026-08-01T12:00:00Z'), acceptedBy: { name: 'Cliente' } })),
        },
        quoteDelivery: { updateMany: vi.fn() },
        itinerary: { findUnique: vi.fn().mockResolvedValue({
          id: 'itin-1', folio: 'ITN-1',
          reservations: [segment(), segment({ id: 'res-2', folio: 'DIV-2', itinerarySequence: 2, budgetAmount: new Prisma.Decimal(500) })],
        }), update: vi.fn() },
        auditLog: { create: vi.fn() },
        notification: { create: createNotification },
        reservationRequest: { updateMany: vi.fn() },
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
    expect(emitDashboardUpdate).toHaveBeenCalledWith('service_quote:accepted:client_portal')
  })

  it('does not emit acceptance events when the transaction rolls back', async () => {
    vi.mocked(prisma.serviceQuote.findFirst).mockResolvedValue({
      id: 'quote-1', folio: 'COT-1', status: 'published', itineraryId: 'itin-1',
      itinerary: { folio: 'ITN-1' }, clientId: 'client-1', currency: 'MXN',
      budgetTotal: new Prisma.Decimal(1500),
        version: 1, lines: [{ reservationId: 'res-1' }],
      validUntil: new Date('2099-08-16T10:00:00Z'), snapshot: quoteSnapshot(),
    } as never)
    vi.mocked(prisma.$transaction).mockRejectedValue(new Error('transaction rolled back'))

    await expect(acceptServiceQuoteForClient('quote-1', 'user-1', 'client-1', null))
      .rejects.toThrow('transaction rolled back')

    expect(emitToOps).not.toHaveBeenCalled()
    expect(emitDashboardUpdate).not.toHaveBeenCalled()
  })

  it('confirms guest reservation segments when the quote is accepted', async () => {
    const guestAcceptance = acceptanceRow({
      id: 'quote-guest', folio: 'COT-GUEST', clientId: null,
      itinerary: { folio: 'ITN-1', customerName: 'Ana' },
      lines: acceptanceLines().map(line => ({ ...line, terminalStatus: 'pending' })),
    })
    vi.mocked(prisma.serviceQuote.findFirst).mockResolvedValue(guestAcceptance as never)
    const updateMany = vi.fn().mockResolvedValue({ count: 1 })
    const updateItinerary = vi.fn()
    const confirmReservations = vi.fn().mockResolvedValue({ count: 2 })
    vi.mocked(prisma.$transaction).mockImplementation(async (callback: unknown) => {
      const tx = {
        quoteTermsTemplate: prisma.quoteTermsTemplate,
        serviceQuote: {
          findFirst: vi.fn()
            .mockResolvedValueOnce(guestAcceptance)
            .mockResolvedValueOnce(null),
          updateMany,
          findUniqueOrThrow: vi.fn().mockResolvedValue(quoteRow({
            id: 'quote-guest', clientId: null, client: null, status: 'accepted',
            acceptedAt: new Date('2026-08-01T12:00:00Z'), acceptedBy: { name: 'Reservaciones' },
            acceptanceSource: 'ops_manual', acceptanceChannel: 'whatsapp', acceptanceNote: 'Mensaje recibido',
          })),
        },
        quoteDelivery: { updateMany: vi.fn() },
        itinerary: {
          findUnique: vi.fn().mockResolvedValue({
            id: 'itin-1', folio: 'ITN-1',
            reservations: [
              segment({ status: 'pending' }),
              segment({ id: 'res-2', folio: 'DIV-2', status: 'pending', itinerarySequence: 2, budgetAmount: new Prisma.Decimal(500) }),
            ],
          }),
          update: updateItinerary,
        },
        reservation: { updateMany: confirmReservations },
        auditLog: { create: vi.fn() },
        notification: { create: vi.fn().mockResolvedValue({ id: 'notification-1' }) },
        reservationRequest: { updateMany: vi.fn() },
      }
      return (callback as (tx: unknown) => Promise<unknown>)(tx)
    })

    const quote = await acceptServiceQuoteManually(
      'quote-guest', {
        channel: 'whatsapp',
        note: 'Mensaje recibido',
        acceptedAt: '2026-08-01T12:00:00.000Z',
      }, 'user-1', null,
    )

    expect(quote.status).toBe('accepted')
    expect(confirmReservations).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ itineraryId: 'itin-1', status: 'pending' }),
      data: expect.objectContaining({ status: 'confirmed' }),
    }))
    expect(updateItinerary).toHaveBeenCalledWith({ where: { id: 'itin-1' }, data: { designStatus: 'confirmed' } })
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

  it('opens a public acceptance link without mutating the quote', async () => {
    vi.mocked(prisma.quoteDelivery.findUnique).mockResolvedValue({
      id: 'delivery-1', recipient: 'cliente@example.com', status: 'sent',
      acceptanceTokenExpiresAt: new Date('2099-08-16T10:00:00Z'),
      acceptanceTokenUsedAt: null, acceptanceTokenRevokedAt: null,
      quote: {
        id: 'quote-1', folio: 'COT-1', version: 1, status: 'published', itineraryId: 'itin-1',
        itinerary: { folio: 'ITN-1', customerName: 'Cliente' }, client: { name: 'Cliente' },
        currency: 'MXN', budgetTotal: new Prisma.Decimal(1500),
        publishedAt: new Date('2026-08-01T10:00:00Z'), validUntil: new Date('2099-08-16T10:00:00Z'),
        acceptedAt: null,
        lines: acceptanceLines().map(line => ({
          sequence: line.sequence, scheduledAt: line.scheduledAt, passengerName: line.passengerName,
          pickup: line.pickup, dropoff: line.dropoff, passengers: line.passengers, budgetAmount: line.budgetAmount,
        })),
      },
    } as never)
    vi.mocked(prisma.serviceQuote.findFirst).mockResolvedValue(null)

    const view = await getPublicQuoteAcceptance('selector123456789', 'secret12345678901234567890123456')

    expect(view).toMatchObject({ state: 'available', folio: 'COT-1', budgetTotal: '1500.00' })
    expect(prisma.$transaction).not.toHaveBeenCalled()
  })

  it('consumes the secure link and accepts all work in one transaction', async () => {
    const selector = 'selector123456789'
    const secret = 'secret12345678901234567890123456'
    const pendingAcceptance = acceptanceRow({
      lines: acceptanceLines().map(line => ({ ...line, terminalStatus: 'pending' })),
    })
    const publicDelivery = (status: 'published' | 'accepted') => ({
      id: 'delivery-1', recipient: 'cliente@example.com', status: 'sent',
      acceptanceTokenExpiresAt: new Date('2099-08-16T10:00:00Z'),
      acceptanceTokenUsedAt: status === 'accepted' ? new Date() : null,
      acceptanceTokenRevokedAt: null,
      quote: {
        id: 'quote-1', folio: 'COT-1', version: 1, status, itineraryId: 'itin-1',
        itinerary: { folio: 'ITN-1', customerName: 'Cliente' }, client: { name: 'Cliente' },
        currency: 'MXN', budgetTotal: new Prisma.Decimal(1500),
        publishedAt: new Date('2026-08-01T10:00:00Z'), validUntil: new Date('2099-08-16T10:00:00Z'),
        acceptedAt: status === 'accepted' ? new Date() : null,
        lines: acceptanceLines().map(line => ({
          sequence: line.sequence, scheduledAt: line.scheduledAt, passengerName: line.passengerName,
          pickup: line.pickup, dropoff: line.dropoff, passengers: line.passengers, budgetAmount: line.budgetAmount,
        })),
      },
    })
    vi.mocked(prisma.quoteDelivery.findUnique)
      .mockResolvedValueOnce(publicDelivery('published') as never)
      .mockResolvedValueOnce(publicDelivery('accepted') as never)
    vi.mocked(prisma.serviceQuote.findFirst)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(pendingAcceptance as never)
    const quoteClaim = vi.fn().mockResolvedValue({ count: 1 })
    const tokenClaim = vi.fn().mockResolvedValue({ count: 1 })
    const confirmReservations = vi.fn().mockResolvedValue({ count: 2 })
    vi.mocked(prisma.$transaction).mockImplementation(async (callback: unknown) => {
      const tx = {
        quoteTermsTemplate: prisma.quoteTermsTemplate,
        serviceQuote: {
          findFirst: vi.fn().mockResolvedValueOnce(pendingAcceptance).mockResolvedValueOnce(null),
          updateMany: quoteClaim,
          findUniqueOrThrow: vi.fn().mockResolvedValue(quoteRow({
            status: 'accepted', acceptedAt: new Date(), acceptedBy: null,
            acceptanceSource: 'email_link', acceptanceChannel: 'email',
            acceptanceRecipient: 'cliente@example.com',
          })),
        },
        quoteDelivery: { updateMany: tokenClaim },
        itinerary: {
          findUnique: vi.fn().mockResolvedValue({
            id: 'itin-1', folio: 'ITN-1',
            reservations: [
              segment({ status: 'pending' }),
              segment({ id: 'res-2', folio: 'DIV-2', status: 'pending', itinerarySequence: 2, budgetAmount: new Prisma.Decimal(500) }),
            ],
          }),
          update: vi.fn(),
        },
        reservation: { updateMany: confirmReservations },
        reservationRequest: { updateMany: vi.fn() },
        auditLog: { create: vi.fn() },
        notification: { create: vi.fn().mockResolvedValue({ id: 'notification-1' }) },
      }
      return (callback as (tx: unknown) => Promise<unknown>)(tx)
    })

    const result = await acceptServiceQuoteFromEmail(selector, secret, '127.0.0.1')

    expect(result.state).toBe('accepted')
    expect(tokenClaim).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: 'delivery-1', acceptanceTokenUsedAt: null }),
      data: expect.objectContaining({ acceptanceTokenUsedAt: expect.any(Date) }),
    }))
    expect(quoteClaim).toHaveBeenCalledTimes(1)
    expect(confirmReservations).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ itineraryId: 'itin-1', status: 'pending' }),
      data: expect.objectContaining({ status: 'confirmed', confirmedAt: expect.any(Date) }),
    }))
    expect(emitToOps).toHaveBeenCalledWith('reservation:status_changed', expect.objectContaining({
      id: 'res-1', from: 'pending', to: 'confirmed', source: 'quote_acceptance:email_link',
    }))
  })

  it('rejects a manual acceptance date before publication without opening a transaction', async () => {
    vi.mocked(prisma.serviceQuote.findFirst).mockResolvedValue(acceptanceRow() as never)
    await expect(acceptServiceQuoteManually('quote-1', {
      channel: 'phone', note: 'Confirmación telefónica', acceptedAt: '2026-07-31T23:00:00.000Z',
    }, 'user-1', null)).rejects.toMatchObject({ statusCode: 422 })
    expect(prisma.$transaction).not.toHaveBeenCalled()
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
      currency: 'MXN',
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
        quoteTermsTemplate: prisma.quoteTermsTemplate,
        quoteDelivery: { update: vi.fn(), updateMany: vi.fn() },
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

  it('sends quote email and PDF through the configured Microsoft 365 mailbox', async () => {
    process.env.EMAIL_PROVIDER = 'm365'
    process.env.M365_TENANT_ID = 'tenant-id'
    process.env.M365_CLIENT_ID = 'client-id'
    process.env.M365_CLIENT_CERTIFICATE_PATH = '/run/secrets/m365_graph_certificate'
    vi.mocked(prisma.serviceQuote.findUnique).mockResolvedValue({
      id: 'quote-1',
      folio: 'COT-1',
      status: 'published',
      itineraryId: 'itin-1',
      version: 1,
      validUntil: new Date('2099-08-16T10:00:00Z'),
      budgetTotal: new Prisma.Decimal(1500),
      currency: 'MXN',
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
        quoteTermsTemplate: prisma.quoteTermsTemplate,
        quoteDelivery: { update: vi.fn(), updateMany: vi.fn() },
        auditLog: { create: vi.fn() },
        itinerary: { update: vi.fn() },
        serviceQuote: { findUniqueOrThrow: vi.fn().mockResolvedValue(quoteRow()) },
      }
      return (callback as (tx: unknown) => Promise<unknown>)(tx)
    })

    await sendServiceQuoteEmail('quote-1', 'user-1', null)

    expect(sendMicrosoftGraphEmail).toHaveBeenCalledWith(expect.objectContaining({
      recipient: 'cliente@example.com',
      subject: 'DIVOC · Cotización COT-1 · $1,500.00 MXN',
      html: expect.stringContaining('Pendiente de aceptación'),
      replyTo: 'reservaciones@cdivoc.com',
      attachments: [expect.objectContaining({
        filename: 'cotizacion-COT-1.pdf',
        contentType: 'application/pdf',
        content: Buffer.from('%PDF-official'),
      }), expect.objectContaining({ contentId: 'divoc-quote-logo', contentType: 'image/png' })],
    }))
  })

  it.each(['resend', 'sendgrid'])('preserves the PDF, sender, reply-to and token through %s', async provider => {
    process.env.EMAIL_PROVIDER = provider
    process.env.RESEND_API_KEY = 'test-key'
    process.env.SENDGRID_API_KEY = 'test-key'
    vi.mocked(fetch).mockResolvedValue({ ok: true } as never)
    vi.mocked(prisma.serviceQuote.findUnique).mockResolvedValue({
      id: 'quote-1',
      folio: 'COT-1',
      status: 'published',
      itineraryId: 'itin-1',
      version: 1,
      validUntil: new Date('2099-08-16T10:00:00Z'),
      budgetTotal: new Prisma.Decimal(1500),
      currency: 'MXN',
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
        quoteTermsTemplate: prisma.quoteTermsTemplate,
        quoteDelivery: { update: vi.fn(), updateMany: vi.fn() },
        auditLog: { create: vi.fn() },
        itinerary: { update: vi.fn() },
        serviceQuote: { findUniqueOrThrow: vi.fn().mockResolvedValue(quoteRow()) },
      }
      return (callback as (tx: unknown) => Promise<unknown>)(tx)
    })

    await sendServiceQuoteEmail('quote-1', 'user-1', null)

    const body = JSON.parse(String(vi.mocked(fetch).mock.calls[0]?.[1]?.body))
    expect(body.from).toEqual(provider === 'resend' ? 'divocte@outlook.com' : { email: 'divocte@outlook.com' })
    expect(body.reply_to).toEqual(provider === 'resend' ? 'reservaciones@cdivoc.com' : { email: 'reservaciones@cdivoc.com' })
    expect(body.attachments[0]).toMatchObject({ filename: 'cotizacion-COT-1.pdf', content: Buffer.from('%PDF-official').toString('base64') })
    expect(body.attachments[1]).toMatchObject({ filename: 'divoc.png', content_id: 'divoc-quote-logo' })
    if (provider === 'sendgrid') expect(body.attachments[1].disposition).toBe('inline')
    const createData = vi.mocked(prisma.quoteDelivery.create).mock.calls[0]?.[0].data
    if (!createData) throw new Error('Expected quote delivery creation')
    expect(createData.acceptanceTokenHash).toMatch(/^[0-9a-f]{64}$/)
    expect(createData.acceptanceTokenExpiresAt).toEqual(new Date('2099-08-16T10:00:00Z'))
    const html = provider === 'resend' ? body.html : body.content[0].value
    const link = html.match(/https:\/\/clientes\.cdivoc\.com\/aceptar-cotizacion\/([^#"]+)#([^<"]+)/)
    expect(link).toBeTruthy()
    const expectedHash = crypto.createHash('sha256').update(`${link![1]}.${link![2]}`).digest('hex')
    expect(createData.acceptanceTokenHash).toBe(expectedHash)
    expect(JSON.stringify(createData)).not.toContain(link![2])
  })
})
