import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', async () => ({
  Prisma: (await vi.importActual<typeof import('@divoc/db')>('@divoc/db')).Prisma,
  prisma: {
    $transaction: vi.fn(),
    reservation: { findMany: vi.fn() },
    invoice: { findMany: vi.fn() },
    patrimonialRecord: { findMany: vi.fn() },
  },
}))

vi.mock('./unbilled-collections.service', () => ({ getUnbilledCollections: vi.fn() }))

import { prisma, Prisma } from '@divoc/db'
import { getUnbilledCollections } from './unbilled-collections.service'
import { getDashboardCalendar } from './dashboard-calendar.service'

describe('dashboard-calendar.service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.$transaction).mockImplementation(async (callback: any) => callback(prisma))
    vi.mocked(prisma.reservation.findMany).mockResolvedValue([])
    vi.mocked(prisma.invoice.findMany).mockResolvedValue([])
    vi.mocked(prisma.patrimonialRecord.findMany).mockResolvedValue([])
    vi.mocked(getUnbilledCollections).mockResolvedValue([])
  })

  it('combines the four business date sources and reports their visible counts', async () => {
    vi.mocked(prisma.reservation.findMany).mockResolvedValue([{
      id: 'reservation-1', folio: 'DIV-100', passengerName: 'Ana Ruiz',
      pickup: 'Aeropuerto CJS', dropoff: 'El Paso',
      scheduledAt: new Date('2026-09-15T15:00:00.000Z'), scheduledEndAt: null,
      status: 'confirmed', driver: { name: 'Carlos' }, vehicle: { plate: 'ABC-123' },
    }] as never)
    vi.mocked(prisma.invoice.findMany).mockResolvedValue([{
      id: 'invoice-1', folio: 'F-20', dueAt: new Date('2026-09-16T06:00:00.000Z'),
      amount: new Prisma.Decimal(1500), amountPaid: new Prisma.Decimal(400), status: 'emitted',
      documentType: 'invoice', purpose: 'standard', currency: 'USD',
      client: { name: 'Empresa Demo', commercialName: 'Demo' },
    }] as never)
    vi.mocked(getUnbilledCollections).mockResolvedValue([{
      id: 'reservation-2', serviceId: 'service-2', itineraryId: 'account-2', folio: 'DIV-101', client: 'Cliente CxC',
      total: '850.00', scheduledCollectionAt: new Date('2026-09-17T06:00:00.000Z'), collectionStatus: 'overdue',
    }] as never)
    vi.mocked(prisma.patrimonialRecord.findMany).mockResolvedValue([{
      id: 'patrimonial-1', type: 'mechanical_review', status: 'scheduled',
      startedAt: new Date('2026-09-18T14:00:00.000Z'),
      estimatedEndAt: new Date('2026-09-19T20:00:00.000Z'), completedAt: null,
      destination: 'Taller Central', provider: null,
      vehicle: { id: 'vehicle-1', plate: 'XYZ-789' },
    }] as never)

    const result = await getDashboardCalendar({ from: '2026-09-01', to: '2026-09-30' })

    expect(result.events.map(event => event.kind)).toEqual([
      'reservation', 'invoice_due', 'cxc_collection', 'patrimonial',
    ])
    expect(result.counts).toEqual({ reservation: 1, invoice_due: 1, cxc_collection: 1, patrimonial: 1 })
    expect(result.events[1]).toMatchObject({ amount: '1100.00', currency: 'USD', href: '/facturacion?invoice=invoice-1' })
    expect(result.events[2]).toMatchObject({ amount: '850.00', currency: 'MXN', status: 'overdue', href: '/invoice?account=account-2' })
    expect(result.events[3]).toMatchObject({ title: 'XYZ-789 · Revisión mecánica', endAt: '2026-09-19T20:00:00.000Z' })
  })

  it('requests only active calendar records that overlap the selected business range', async () => {
    await getDashboardCalendar({ from: '2026-09-01', to: '2026-09-30' })

    expect(prisma.reservation.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ requestDraft: false, archivedAt: null, status: { notIn: ['cancelled', 'merged'] } }),
    }))
    expect(prisma.invoice.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ status: { in: ['emitted', 'overdue'] } }),
    }))
    expect(prisma.patrimonialRecord.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ status: { not: 'cancelled' } }),
    }))
    expect(getUnbilledCollections).toHaveBeenCalledOnce()
    expect(getUnbilledCollections).toHaveBeenCalledWith({ from: expect.any(Date), to: expect.any(Date) }, prisma)
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: 'RepeatableRead', timeout: 30000 })
  })

  it('excludes zero and negative balances before counting, with exact remaining cents', async () => {
    vi.mocked(prisma.invoice.findMany).mockResolvedValue(['10.00', '10.01', '9.99'].map((paid, index) => ({
      id: String(index), folio: 'F-' + index, dueAt: new Date('2026-09-16T06:00:00Z'),
      amount: new Prisma.Decimal('10.00'), amountPaid: new Prisma.Decimal(paid), status: 'emitted',
      documentType: 'invoice', purpose: 'standard', currency: 'MXN', client: null,
    })) as never)
    const result = await getDashboardCalendar({ from: '2026-09-01', to: '2026-09-30' })
    expect(result.events).toHaveLength(1)
    expect(result.events[0]).toMatchObject({ id: 'invoice_due:2', amount: '0.01' })
    expect(result.counts.invoice_due).toBe(1)
  })

  it('uses the stored deadline for follow-up even when the document status is stale', async () => {
    const now = Date.now()
    vi.mocked(prisma.invoice.findMany).mockResolvedValue([-86400000, 86400000].map((offset, index) => ({
      id: String(index), dueAt: new Date(now + offset), amount: new Prisma.Decimal(100), amountPaid: new Prisma.Decimal(0),
      status: index ? 'overdue' : 'emitted', documentType: 'invoice', purpose: 'standard', currency: 'MXN', client: null,
    })) as never)
    const result = await getDashboardCalendar({ from: '2026-09-01', to: '2026-09-30' })
    expect(result.events.map(event => event.status)).toEqual(['overdue', 'pending'])
    expect(result.events.map(event => event.startAt)).toEqual([new Date(now - 86400000).toISOString(), new Date(now + 86400000).toISOString()])
  })
})
