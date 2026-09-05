import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => {
  class Decimal {
    value: number
    static ROUND_HALF_UP = 4
    constructor(value: number | string | Decimal) { this.value = value instanceof Decimal ? value.value : Number(value) }
    add(value: number | string | Decimal) { return new Decimal(this.value + Number(value instanceof Decimal ? value.value : value)) }
    sub(value: number | string | Decimal) { return new Decimal(this.value - Number(value instanceof Decimal ? value.value : value)) }
    mul(value: number | string | Decimal) { return new Decimal(this.value * Number(value instanceof Decimal ? value.value : value)) }
    div(value: number | string | Decimal) { return new Decimal(this.value / Number(value instanceof Decimal ? value.value : value)) }
    equals(value: number | string | Decimal) { return this.value === Number(value instanceof Decimal ? value.value : value) }
    greaterThan(value: number | string | Decimal) { return this.value > Number(value instanceof Decimal ? value.value : value) }
    lessThanOrEqualTo(value: number | string | Decimal) { return this.value <= Number(value instanceof Decimal ? value.value : value) }
    toDecimalPlaces(digits: number) { const scale = 10 ** digits; return new Decimal(Math.round(this.value * scale) / scale) }
    toFixed(digits: number) { return this.value.toFixed(digits) }
    toString() { return String(this.value) }
    static max(left: Decimal, right: Decimal | number) { return left.value >= Number(right instanceof Decimal ? right.value : right) ? left : new Decimal(right) }
    static min(left: Decimal, right: Decimal | number) { return left.value <= Number(right instanceof Decimal ? right.value : right) ? left : new Decimal(right) }
  }
  return {
    prisma: {
      reservation: { findUnique: vi.fn(), update: vi.fn() },
      paymentRequest: { findFirst: vi.fn(), findUnique: vi.fn(), findUniqueOrThrow: vi.fn(), create: vi.fn(), update: vi.fn() },
      payment: { aggregate: vi.fn(), create: vi.fn() },
      serviceQuote: { findFirst: vi.fn() },
      folioSequence: { upsert: vi.fn() },
      auditLog: { create: vi.fn() },
      invoice: { create: vi.fn() },
      $transaction: vi.fn(),
    },
    Prisma: { Decimal, TransactionIsolationLevel: { Serializable: 'Serializable' } },
  }
})

vi.mock('../realtime/socket', () => ({ emitToOps: vi.fn(), emitDashboardUpdate: vi.fn() }))
vi.mock('./reservation-events.service', () => ({ createReservationEvent: vi.fn() }))

import { Prisma, prisma } from '@divoc/db'
import { createReservationEvent } from './reservation-events.service'
import {
  applyAdvancePaymentsAtClose,
  recordAdvancePayment,
  syncPaymentRequestForReservation,
} from './advance-payments.service'

const money = (value: number) => new Prisma.Decimal(value)
const requestRow = (overrides: Record<string, unknown> = {}) => ({
  id: 'request-1',
  folio: 'ANT-202609-000001',
  reservationId: 'reservation-1',
  version: 1,
  percentage: 50,
  baseAmount: money(1000),
  requiredAmount: money(500),
  currency: 'MXN',
  dueAt: new Date('2026-09-10T15:00:00.000Z'),
  fiscalTreatment: 'partial_payment',
  status: 'pending',
  createdAt: new Date('2026-09-05T12:00:00.000Z'),
  payments: [],
  fiscalDocuments: [],
  ...overrides,
})

describe('advance-payments.service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.$transaction).mockImplementation(async callback => callback(prisma as never))
    vi.mocked(prisma.auditLog.create).mockResolvedValue({} as never)
    vi.mocked(createReservationEvent).mockResolvedValue({} as never)
  })

  it('creates a 50% commercial request from the frozen reservation budget', async () => {
    vi.mocked(prisma.reservation.findUnique).mockResolvedValue({
      id: 'reservation-1', requestDraft: false, paymentType: 'prepaid_50', budgetAmount: money(1000),
      scheduledAt: new Date('2026-09-10T15:00:00.000Z'), clientId: 'client-1', itineraryId: 'itinerary-1',
    } as never)
    vi.mocked(prisma.paymentRequest.findFirst)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
    vi.mocked(prisma.folioSequence.upsert).mockResolvedValue({ lastValue: 1 } as never)
    vi.mocked(prisma.serviceQuote.findFirst).mockResolvedValue({ id: 'quote-1' } as never)
    vi.mocked(prisma.paymentRequest.create).mockResolvedValue({ id: 'request-1' } as never)
    vi.mocked(prisma.paymentRequest.findUniqueOrThrow).mockResolvedValue(requestRow() as never)

    const result = await syncPaymentRequestForReservation('reservation-1', 'user-1', null)

    expect(result).toMatchObject({ percentage: 50, baseAmount: '1000.00', requiredAmount: '500.00', balance: '500.00' })
    expect(prisma.paymentRequest.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ quoteId: 'quote-1', percentage: 50 }),
    }))
  })

  it('records a partial receipt idempotently and updates the request status', async () => {
    const receivedAt = new Date('2026-09-01T12:00:00.000Z')
    vi.mocked(prisma.paymentRequest.findUnique).mockResolvedValue({
      id: 'request-1', status: 'pending', requiredAmount: money(500), payments: [],
      reservation: { id: 'reservation-1', service: null },
    } as never)
    vi.mocked(prisma.payment.create).mockResolvedValue({ id: 'payment-1' } as never)
    vi.mocked(prisma.paymentRequest.update).mockResolvedValue({} as never)
    vi.mocked(prisma.paymentRequest.findUniqueOrThrow).mockResolvedValue(requestRow({
      status: 'partially_paid',
      payments: [{ id: 'payment-1', amount: money(200), method: 'transfer', reference: 'SPEI-1', receivedAt, notes: null, applications: [] }],
    }) as never)

    const result = await recordAdvancePayment('request-1', {
      idempotencyKey: '00000000-0000-4000-8000-000000000001',
      amount: 200,
      method: 'transfer',
      reference: 'SPEI-1',
      receivedAt: receivedAt.toISOString(),
    }, 'user-1', null)

    expect(result).toMatchObject({ status: 'partially_paid', paidAmount: '200.00', balance: '300.00' })
    expect(prisma.payment.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ kind: 'advance' }) }))
    expect(createReservationEvent).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ type: 'advance_payment_recorded' }))
  })

  it('preserves a paid request as historical evidence when the trip is rescheduled', async () => {
    vi.mocked(prisma.reservation.findUnique).mockResolvedValue({
      id: 'reservation-1', requestDraft: false, status: 'confirmed', paymentType: 'prepaid_50',
      budgetAmount: money(1000), scheduledAt: new Date('2026-09-20T15:00:00.000Z'),
      clientId: 'client-1', itineraryId: 'itinerary-1',
    } as never)
    vi.mocked(prisma.paymentRequest.findFirst).mockResolvedValue({
      id: 'request-1', percentage: 50, baseAmount: money(1000), clientId: 'client-1',
      dueAt: new Date('2026-09-10T15:00:00.000Z'), payments: [{ amount: money(500) }],
    } as never)
    vi.mocked(prisma.paymentRequest.findUniqueOrThrow).mockResolvedValue(requestRow({
      status: 'paid', payments: [{
        id: 'payment-1', amount: money(500), method: 'transfer', reference: null,
        receivedAt: new Date('2026-09-01T12:00:00.000Z'), notes: null, applications: [],
      }],
    }) as never)

    const result = await syncPaymentRequestForReservation('reservation-1', 'user-1', null)

    expect(result?.status).toBe('paid')
    expect(prisma.paymentRequest.create).not.toHaveBeenCalled()
    expect(prisma.paymentRequest.update).not.toHaveBeenCalled()
  })

  it('applies advance cents to final passenger charges and leaves an immediate residual', async () => {
    const createApplication = vi.fn().mockResolvedValue({})
    const tx = {
      paymentRequest: { findFirst: vi.fn().mockResolvedValue({
        id: 'request-1',
        payments: [{ id: 'payment-1', amount: money(500), receivedAt: new Date('2026-09-06T12:00:00.000Z'), applications: [] }],
      }) },
      paymentApplication: { create: createApplication },
    }
    const closedAt = new Date('2026-09-10T18:00:00.000Z')

    const result = await applyAdvancePaymentsAtClose(tx as never, {
      reservationId: 'reservation-1', serviceId: 'service-1', paymentType: 'prepaid_50',
      serviceTotal: money(600), charges: [{ id: 'charge-1', total: money(300) }, { id: 'charge-2', total: money(300) }],
      userId: 'user-1', closedAt,
    })

    expect(result.appliedAmount.toFixed(2)).toBe('500.00')
    expect(result.paidAt).toBeNull()
    expect(result.scheduledCollectionAt).toEqual(closedAt)
    expect(createApplication).toHaveBeenCalledTimes(2)
    expect(createApplication.mock.calls.map(call => call[0].data.amount.toFixed(2))).toEqual(['250.00', '250.00'])
  })
})
