import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Prisma, prisma } from '@divoc/db'
import {
  closeDeferredCollection,
  deferredCollectionPreview,
  getDeferredCollectionPosition,
  prepareDeferredCollection,
} from './deferred-direct-collection.service'
import { createFinancialCloseRecords, getFinancialCloseSnapshot } from './financial-close.service'

vi.mock('@divoc/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@divoc/db')>()),
  prisma: { reservation: { findMany: vi.fn(), findFirst: vi.fn() }, serviceQuote: { findFirst: vi.fn() } },
}))
vi.mock('./financial-close.service', () => ({
  createFinancialCloseRecords: vi.fn(),
  getFinancialCloseSnapshot: vi.fn(),
}))

const segment = (id: string, overrides = {}) => ({
  id,
  folio: id,
  paymentType: 'direct',
  service: null,
  operationalStatus: id === 'last' ? 'finishing' : 'completed',
  scheduledAt: new Date('2026-09-17T18:00:00Z'),
  contractTypeSnapshot: 'without_service',
  vatRateSnapshot: 'standard_16',
  tipAllowedSnapshot: true,
  budgetAmount: new Prisma.Decimal(100),
  category: 'local',
  authorizedPaymentMethod: null,
  itinerary: { rateGroupId: null },
  client: null,
  vehicle: { capacity: 4 },
  ...overrides,
})

describe('Todo al Final', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.reservation.findMany).mockResolvedValue([
      segment('first'),
      segment('middle'),
      segment('last'),
    ] as never)
    vi.mocked(prisma.reservation.findFirst).mockResolvedValue({ id: 'last' } as never)
    vi.mocked(prisma.serviceQuote.findFirst).mockResolvedValue({
      id: 'quote',
      folio: 'COT',
      lines: [{ budgetAmount: new Prisma.Decimal(100), paymentMethod: 'cash' }],
    } as never)
    vi.mocked(getFinancialCloseSnapshot).mockResolvedValue({
      budgetAmountAtClose: '100',
      waitingCostAtClose: '25',
      waitingMarksAtClose: 1,
    })
  })

  it('defers initial and intermediate segments and selects the last active segment by sequence', async () => {
    expect(await getDeferredCollectionPosition('itinerary', 'first')).toEqual({ deferred: true })
    expect(await getDeferredCollectionPosition('itinerary', 'middle')).toEqual({ deferred: true })
    expect(await getDeferredCollectionPosition('itinerary', 'last')).toEqual({ deferred: false })
    expect(prisma.reservation.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { itineraryId: 'itinerary', archivedAt: null, status: { notIn: ['cancelled', 'no_show', 'merged'] } },
        orderBy: { itinerarySequence: 'desc' },
      }),
    )
  })

  it('rejects collection from an intermediate segment', async () => {
    await expect(prepareDeferredCollection('itinerary', 'middle')).rejects.toThrow('último tramo')
    expect(createFinancialCloseRecords).not.toHaveBeenCalled()
  })

  it('rejects collection until every preceding segment is completed', async () => {
    vi.mocked(prisma.reservation.findMany).mockResolvedValue([
      segment('first', { operationalStatus: 'in_transit' }),
      segment('last'),
    ] as never)
    await expect(prepareDeferredCollection('itinerary', 'last')).rejects.toThrow('tramos anteriores')
  })

  it('does not create a partial close when a quote or waiting rate is missing', async () => {
    vi.mocked(prisma.serviceQuote.findFirst).mockResolvedValueOnce(null)
    await expect(prepareDeferredCollection('itinerary', 'last')).rejects.toThrow('cotización aceptada')
    vi.mocked(getFinancialCloseSnapshot).mockResolvedValueOnce({
      budgetAmountAtClose: '100',
      waitingCostAtClose: null,
      waitingMarksAtClose: 1,
    })
    await expect(prepareDeferredCollection('itinerary', 'last')).rejects.toThrow('Waiting Time')
    expect(createFinancialCloseRecords).not.toHaveBeenCalled()
  })

  it('prevents recollection of a previously closed segment', async () => {
    vi.mocked(prisma.reservation.findMany).mockResolvedValue([
      segment('first', { service: { id: 'paid' } }),
      segment('last'),
    ] as never)
    await expect(prepareDeferredCollection('itinerary', 'last')).rejects.toThrow('cierre financiero')
  })

  it('adds every quoted fare and waiting amount and records each segment once with the same receipt time', async () => {
    const lines = await prepareDeferredCollection('itinerary', 'last')
    const preview = deferredCollectionPreview(lines)
    expect(preview).toMatchObject({
      quotedAmount: '300.00',
      waitingAmount: '75.00',
      subtotal: '375.00',
      segmentCount: 3,
      totalsByTipPercent: { 0: '435.00', 10: '478.50', 20: '522.00' },
    })
    const paidAt = new Date()
    await closeDeferredCollection(prisma, lines, { userId: 'user', source: 'driver', ip: null, tipPercent: 10, paidAt })
    expect(createFinancialCloseRecords).toHaveBeenCalledTimes(3)
    const inputs = vi.mocked(createFinancialCloseRecords).mock.calls.map((call) => call[1])
    expect(inputs.map((input) => input.reservationId)).toEqual(['first', 'middle', 'last'])
    expect(inputs.every((input) => input.paidAt === paidAt && input.fare.equals(125) && input.tip.equals(12.5))).toBe(
      true,
    )
  })

  it('preserves night charges, VAT and contract terms per segment and splits the payment methods', async () => {
    vi.mocked(prisma.reservation.findMany).mockResolvedValue([
      segment('first', {
        scheduledAt: new Date('2026-09-17T06:00:00Z'),
        vatRateSnapshot: 'reduced_8',
        contractTypeSnapshot: 'service_included',
      }),
      segment('last'),
    ] as never)
    vi.mocked(prisma.serviceQuote.findFirst).mockResolvedValueOnce({
      id: 'quote',
      folio: 'COT',
      lines: [{ budgetAmount: new Prisma.Decimal(100), paymentMethod: 'card_zettle' }],
    } as never)
    const preview = deferredCollectionPreview(await prepareDeferredCollection('itinerary', 'last'))
    // Night/service leg: (125 + 12.50) * 1.15 + truncated 8% VAT = 170.76.
    // Day leg: 125 + 16% VAT = 145; with 10% tip it becomes 159.50.
    expect(preview.totalsByTipPercent[0]).toBe('315.76')
    expect(preview.totalsByTipPercent[10]).toBe('330.26')
    expect(preview.paymentBreakdown).toMatchObject([
      { paymentMethod: 'card_zettle', totalsByTipPercent: { 0: '170.76', 10: '170.76' } },
      { paymentMethod: 'cash', totalsByTipPercent: { 0: '145.00', 10: '159.50' } },
    ])
  })

  it('uses one actual method for all collected segments and retains each original method', async () => {
    vi.mocked(prisma.serviceQuote.findFirst).mockResolvedValueOnce({
      id: 'quote', folio: 'COT', lines: [{ budgetAmount: new Prisma.Decimal(100), paymentMethod: 'card_zettle' }],
    } as never)
    const lines = await prepareDeferredCollection('itinerary', 'last')
    await closeDeferredCollection(prisma, lines, {
      userId: 'user', source: 'driver', ip: null, paidAt: new Date(), paymentMethod: 'transfer',
      paymentMethodChangeReason: 'Solicitud del pasajero',
    })
    const inputs = vi.mocked(createFinancialCloseRecords).mock.calls.map(call => call[1])
    expect(inputs.map(input => input.paymentMethod)).toEqual(['transfer', 'transfer', 'transfer'])
    expect(inputs.map(input => input.snapshot.quotedPaymentMethodAtClose)).toEqual(['card_zettle', 'cash', 'cash'])
    expect(inputs.every(input => input.fare.equals(125))).toBe(true)
    expect(lines.map(line => line.paymentMethod)).toEqual(['card_zettle', 'cash', 'cash'])
  })
})
