import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => {
  class Decimal {
    value: number
    constructor(value: number | string | Decimal) { this.value = value instanceof Decimal ? value.value : Number(value) }
    add(value: number | string | Decimal) { return new Decimal(this.value + Number(value instanceof Decimal ? value.value : value)) }
    equals(value: number | string | Decimal) { return this.value === Number(value instanceof Decimal ? value.value : value) }
    toFixed(digits: number) { return this.value.toFixed(digits) }
    toString() { return String(this.value) }
  }
  return {
    prisma: {
      itinerary: { findUnique: vi.fn() },
      reservationEvent: { findMany: vi.fn(), count: vi.fn() },
      tariffRate: { findFirst: vi.fn() },
      serviceNote: { findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn() },
      passengerServiceAllocation: { findMany: vi.fn(), count: vi.fn() },
      passengerCharge: { count: vi.fn(), updateMany: vi.fn() },
      client: { findUnique: vi.fn() },
      passenger: { findUnique: vi.fn() },
      auditLog: { create: vi.fn() },
      $transaction: vi.fn(),
    },
    Prisma: {
      Decimal,
      TransactionIsolationLevel: { Serializable: 'Serializable' },
      PrismaClientKnownRequestError: class PrismaClientKnownRequestError extends Error {},
    },
  }
})

import { Prisma, prisma } from '@divoc/db'
import { cancelServiceNote, issueServiceNote, previewServiceNote } from './service-notes.service'

function reservation(overrides: Record<string, unknown> = {}) {
  return {
    id: 'res-1',
    folio: 'DIV-1',
    itinerarySequence: 1,
    scheduledAt: new Date('2026-07-29T15:00:00Z'),
    passengerName: 'Ana',
    pickup: 'A',
    dropoff: 'B',
    status: 'completed',
    paymentType: 'cxc',
    budgetAmount: new Prisma.Decimal(1000),
    category: 'local',
    clientId: 'client-1',
    client: { rateGroupId: null },
    driver: { name: 'Chofer' },
    vehicle: { capacity: 4 },
    service: {
      id: 'service-1',
      fare: new Prisma.Decimal(1200),
      tip: new Prisma.Decimal(100),
      total: new Prisma.Decimal(1300),
      paymentMethod: 'credit',
    },
    ...overrides,
  }
}

describe('service-notes.service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.itinerary.findUnique).mockResolvedValue({
      id: 'itin-1',
      folio: 'ITN-1',
      reservations: [reservation()],
    } as never)
    vi.mocked(prisma.reservationEvent.findMany).mockResolvedValue([{
      reservationId: 'res-1',
      metadata: { waitingCostAtClose: '150' },
    }] as never)
    vi.mocked(prisma.$transaction).mockImplementation(async cb => (cb as never as (tx: typeof prisma) => unknown)(prisma))
    vi.mocked(prisma.auditLog.create).mockResolvedValue({} as never)
    vi.mocked(prisma.passengerCharge.updateMany).mockResolvedValue({ count: 1 } as never)
    vi.mocked(prisma.passengerCharge.count).mockResolvedValue(0)
    vi.mocked(prisma.passengerServiceAllocation.count).mockResolvedValue(0)
  })

  it('emits selected completed tramos for one passenger without waiting for the full itinerary', async () => {
    const money = (value: number) => new Prisma.Decimal(value)
    vi.mocked(prisma.passengerServiceAllocation.findMany).mockResolvedValue([{
      id: 'alloc-1', subjectKey: 'itinerary:passenger-1', passengerId: 'passenger-1',
      itineraryPassengerId: 'manifest-1', passengerName: 'Ana',
      service: {
        id: 'service-1', paymentMethod: 'credit', tipPercent: money(0), servicePercent: money(0),
        nightPercent: money(0), vatRate: 'standard_16',
        reservation: {
          id: 'res-1', folio: 'RSV-1', itineraryId: 'itin-1', itinerarySequence: 1,
          scheduledAt: new Date('2026-07-29T15:00:00Z'), pickup: 'A', dropoff: 'B',
          status: 'completed', paymentType: 'cxc', clientId: 'client-1', driver: { name: 'Chofer' },
        },
      },
      charges: [{
        id: 'charge-1', quoteSubtotal: money(100), waitingAmount: money(0), adjustmentAmount: money(0),
        fare: money(100), tip: money(0), baseAmount: money(100), serviceAmount: money(0),
        nightAmount: money(0), taxBase: money(100), vatAmount: money(16), total: money(116),
      }],
    }] as never)
    vi.mocked(prisma.client.findUnique).mockResolvedValue({ id: 'client-1', name: 'Empresa' } as never)
    vi.mocked(prisma.serviceNote.findFirst).mockResolvedValue(null as never)
    vi.mocked(prisma.serviceNote.create).mockImplementation((async ({ data }: { data: Record<string, unknown> }) => ({
      ...data, id: 'note-1', status: 'issued', itinerary: { folio: 'ITN-1' }, client: { name: 'Empresa' },
      recipientClient: { name: 'Empresa' }, recipientPassenger: null, invoiceId: null,
      issuedAt: new Date('2026-07-29T16:00:00Z'), issuedBy: { name: 'Ops' },
      cancelledAt: null, cancellationReason: null,
      lines: (data.lines as { create: Array<Record<string, unknown>> }).create.map((line, index) => ({ id: `line-${index}`, ...line })),
    })) as never)

    const note = await issueServiceNote('itin-1', 'user-1', null, {
      allocationIds: ['alloc-1'], recipient: { type: 'client', id: 'client-1' },
    })

    expect(note).toMatchObject({ total: '116.00', passengerName: 'Ana', recipient: { type: 'client', name: 'Empresa' } })
    expect(note.lines[0]?.passengerChargeId).toBe('charge-1')
    expect(prisma.serviceNote.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        subjectKey: 'itinerary:passenger-1',
        lines: { create: [expect.objectContaining({ passengerChargeId: 'charge-1', reservationId: 'res-1' })] },
      }),
    }))
    expect(prisma.passengerCharge.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['charge-1'] }, activeNoteId: null }, data: { activeNoteId: 'note-1' },
    })
  })

  it('rejects mixing two passengers in one Nota', async () => {
    vi.mocked(prisma.passengerServiceAllocation.findMany).mockResolvedValue([
      { id: 'a1', subjectKey: 'p1', service: { reservation: { itineraryId: 'itin-1' } } },
      { id: 'a2', subjectKey: 'p2', service: { reservation: { itineraryId: 'itin-1' } } },
    ] as never)

    await expect(issueServiceNote('itin-1', 'user-1', null, {
      allocationIds: ['a1', 'a2'], recipient: { type: 'client', id: 'client-1' },
    })).rejects.toMatchObject({ statusCode: 422 })
    expect(prisma.$transaction).not.toHaveBeenCalled()
  })

  it('emits one company Note from every passenger charge in a complete tramo', async () => {
    const money = (value: number) => new Prisma.Decimal(value)
    const service = {
      id: 'service-1', paymentMethod: 'credit', tipPercent: money(0), servicePercent: money(0), nightPercent: money(0), vatRate: 'standard_16',
      reservation: {
        id: 'res-1', folio: 'RSV-1', itineraryId: 'itin-1', itinerarySequence: 1,
        scheduledAt: new Date('2026-07-29T15:00:00Z'), pickup: 'A', dropoff: 'B', status: 'completed',
        paymentType: 'cxc', clientId: 'client-1', driver: { name: 'Chofer' },
      },
    }
    const charge = (id: string) => ({
      id, quoteSubtotal: money(50), waitingAmount: money(0), adjustmentAmount: money(0), fare: money(50), tip: money(0),
      baseAmount: money(50), serviceAmount: money(0), nightAmount: money(0), taxBase: money(50), vatAmount: money(8), total: money(58),
    })
    vi.mocked(prisma.passengerServiceAllocation.findMany).mockResolvedValue([
      { id: 'alloc-1', subjectKey: 'p1', passengerId: 'passenger-1', itineraryPassengerId: 'manifest-1', passengerName: 'Ana', service, charges: [charge('charge-1')] },
      { id: 'alloc-2', subjectKey: 'p2', passengerId: 'passenger-2', itineraryPassengerId: 'manifest-2', passengerName: 'Beto', service, charges: [charge('charge-2')] },
    ] as never)
    vi.mocked(prisma.client.findUnique).mockResolvedValue({ id: 'client-1', name: 'Empresa' } as never)
    vi.mocked(prisma.serviceNote.findFirst).mockResolvedValue(null as never)
    vi.mocked(prisma.passengerCharge.updateMany).mockResolvedValue({ count: 2 } as never)
    vi.mocked(prisma.serviceNote.create).mockImplementation((async ({ data }: { data: Record<string, unknown> }) => ({
      ...data, id: 'note-1', status: 'issued', itinerary: { folio: 'ITN-1' }, client: { name: 'Empresa' },
      recipientClient: { name: 'Empresa' }, recipientPassenger: null, invoiceId: null,
      issuedAt: new Date('2026-07-29T16:00:00Z'), issuedBy: { name: 'Ops' }, cancelledAt: null, cancellationReason: null,
      lines: (data.lines as { create: Array<Record<string, unknown>> }).create.map((line, index) => ({ id: `line-${index}`, ...line })),
    })) as never)

    const note = await issueServiceNote('itin-1', 'user-1', null, {
      billingScope: 'segment', serviceIds: ['service-1'], recipient: { type: 'client', id: 'client-1' },
    })

    expect(note).toMatchObject({ total: '116.00', billingScope: 'segment', passengerName: null })
    expect(prisma.serviceNote.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ billingScope: 'segment', subjectKey: null, passengerName: null }),
    }))
    expect(prisma.passengerCharge.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['charge-1', 'charge-2'] }, activeNoteId: null }, data: { activeNoteId: 'note-1' },
    })
  })

  it('reconciles presupuesto + WT + ajuste + propina into the Nota total', async () => {
    const preview = await previewServiceNote('itin-1')
    expect(preview.budgetTotal).toBe('1000.00')
    expect(preview.waitingTotal).toBe('150.00')
    expect(preview.adjustmentTotal).toBe('50.00')
    expect(preview.fareTotal).toBe('1200.00')
    expect(preview.tipTotal).toBe('100.00')
    expect(preview.total).toBe('1300.00')
  })

  it('includes cancelled tramos as zero-value reference lines', async () => {
    vi.mocked(prisma.itinerary.findUnique).mockResolvedValue({
      id: 'itin-1',
      folio: 'ITN-1',
      reservations: [
        reservation(),
        reservation({
          id: 'res-2', folio: 'DIV-2', itinerarySequence: 2, status: 'cancelled',
          service: null, budgetAmount: new Prisma.Decimal(500),
        }),
      ],
    } as never)
    const preview = await previewServiceNote('itin-1')
    expect(preview.lines[1]).toMatchObject({ terminalStatus: 'cancelled', fare: '0.00', tip: '0.00', total: '0.00' })
    expect(preview.total).toBe('1300.00')
  })

  it('blocks emission while any tramo remains open', async () => {
    vi.mocked(prisma.itinerary.findUnique).mockResolvedValue({
      id: 'itin-1', folio: 'ITN-1', reservations: [reservation({ status: 'assigned', service: null })],
    } as never)
    await expect(previewServiceNote('itin-1')).rejects.toMatchObject({ statusCode: 422 })
  })

  it('blocks emission when completed tramos belong to different clients', async () => {
    vi.mocked(prisma.itinerary.findUnique).mockResolvedValue({
      id: 'itin-1',
      folio: 'ITN-1',
      reservations: [
        reservation(),
        reservation({ id: 'res-2', clientId: 'client-2' }),
      ],
    } as never)
    await expect(previewServiceNote('itin-1')).rejects.toMatchObject({ statusCode: 422 })
  })

  it('does not issue a second active Nota', async () => {
    vi.mocked(prisma.serviceNote.findFirst).mockResolvedValue({ id: 'note-1', version: 1, status: 'issued' } as never)
    await expect(issueServiceNote('itin-1', 'user-1', null)).rejects.toMatchObject({ statusCode: 409 })
    expect(prisma.$transaction).not.toHaveBeenCalled()
  })

  it('blocks the historical whole-itinerary path when granular allocations exist', async () => {
    vi.mocked(prisma.serviceNote.findFirst).mockResolvedValue(null as never)
    vi.mocked(prisma.passengerServiceAllocation.count).mockResolvedValue(1)

    await expect(issueServiceNote('itin-1', 'user-1', null)).rejects.toMatchObject({ statusCode: 409 })
    expect(prisma.serviceNote.create).not.toHaveBeenCalled()
  })

  it('requires cancelling an active invoice before cancelling its Nota', async () => {
    vi.mocked(prisma.serviceNote.findUnique).mockResolvedValue({
      id: 'note-1',
      status: 'issued',
      invoice: { id: 'invoice-1', status: 'emitted' },
    } as never)
    await expect(cancelServiceNote('note-1', 'Corrección', 'user-1', null))
      .rejects.toMatchObject({ statusCode: 422 })
  })
})
