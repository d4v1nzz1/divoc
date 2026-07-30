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
      reservationEvent: { findMany: vi.fn(), count: vi.fn() },
      tariffRate: { findFirst: vi.fn() },
      serviceNote: { findFirst: vi.fn(), findUnique: vi.fn() },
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
