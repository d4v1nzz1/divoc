import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', async importOriginal => {
  const actual = await importOriginal<typeof import('@divoc/db')>()
  return { ...actual, prisma: { user: { findUnique: vi.fn() }, $transaction: vi.fn() } }
})
vi.mock('../realtime/socket', () => ({ emitToOps: vi.fn(), emitDashboardUpdate: vi.fn() }))

import { Prisma, prisma } from '@divoc/db'
import type { UpdateQuotePricingPayload } from '@divoc/shared-types'
import { updateItineraryQuotePricing } from './quote-pricing.service'

const pricing = {
  servicePercent: 10, tolls: 100, floorFee: 50, pets: 25, additionalPurchases: 25,
  waitingTime: 130, vatPercent: 16, updatedAt: '2026-09-24T12:00:00Z', updatedByName: 'Ops',
  discount: { type: 'percentage' as const, value: 10, reason: 'Convenio comercial' },
}
const payload: UpdateQuotePricingPayload = {
  servicePercent: 10, tolls: 100, floorFee: 50, pets: 25, additionalPurchases: 25, vatPercent: 16,
}
const tx = {
  itinerary: { findUnique: vi.fn(), update: vi.fn() },
  auditLog: { create: vi.fn() },
}
const itinerary = () => ({
  id: 'itinerary-1', quotePricing: pricing, client: null, serviceQuotes: [],
  reservations: [{
    id: 'res-1', folio: 'RSV-1', budgetAmount: new Prisma.Decimal(1500), service: { id: 'service-1' },
    scheduledAt: new Date('2030-01-10T18:00:00Z'), category: 'local',
    events: [{ metadata: { waitingCostAtClose: '130.00' } }],
  }],
})

describe('saving manual quote discounts', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ name: 'Operadora' } as never)
    tx.itinerary.findUnique.mockResolvedValue(itinerary())
    vi.mocked(prisma.$transaction).mockImplementation(async (callback: unknown) => (callback as (tx: unknown) => Promise<unknown>)(tx))
  })

  it('persists the choice and audits its actor, timestamp, reason and calculated result', async () => {
    await updateItineraryQuotePricing('itinerary-1', { ...payload, discount: pricing.discount }, 'actor-1', '127.0.0.1')
    expect(tx.itinerary.update).toHaveBeenCalledWith({
      where: { id: 'itinerary-1' }, data: { quotePricing: expect.objectContaining({
        discount: pricing.discount, updatedByName: 'Operadora', updatedAt: expect.any(String),
      }) },
    })
    expect(tx.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      userId: 'actor-1', resource: 'itinerary_quote_pricing', resourceId: 'itinerary-1', ip: '127.0.0.1',
      payload: expect.objectContaining({ discount: pricing.discount, updatedAt: expect.any(String), calculated: expect.objectContaining({
        preDiscountSubtotal: '2013.00', preTaxSubtotal: '1811.70', vatAmount: '289.87', invoiceTotal: '2101.57',
      }) }),
    }) })
  })

  it('preserves an existing discount when an older tab omits it', async () => {
    await updateItineraryQuotePricing('itinerary-1', payload, 'actor-1', null)
    expect(tx.itinerary.update.mock.calls[0]![0].data.quotePricing.discount).toEqual(pricing.discount)
  })

  it('removes the discount only when explicitly selecting none', async () => {
    await updateItineraryQuotePricing('itinerary-1', { ...payload, discount: { type: 'none', value: 0, reason: '' } }, 'actor-1', null)
    expect(tx.itinerary.update.mock.calls[0]![0].data.quotePricing.discount.type).toBe('none')
    expect(tx.auditLog.create.mock.calls[0]![0].data.payload.calculated.invoiceTotal).toBe('2335.08')
  })

  it('blocks discounts on accepted quotes before writing', async () => {
    tx.itinerary.findUnique.mockResolvedValue({ ...itinerary(), serviceQuotes: [{ id: 'accepted-quote' }] })
    await expect(updateItineraryQuotePricing('itinerary-1', { ...payload, discount: pricing.discount }, 'actor-1', null)).rejects.toMatchObject({ statusCode: 409 })
    expect(tx.itinerary.update).not.toHaveBeenCalled()
    expect(tx.auditLog.create).not.toHaveBeenCalled()
  })

  it('rejects excessive fixed amounts before writing', async () => {
    await expect(updateItineraryQuotePricing('itinerary-1', { ...payload, discount: { type: 'fixed', value: 2013.01, reason: 'Convenio' } }, 'actor-1', null)).rejects.toMatchObject({ statusCode: 422 })
    expect(tx.itinerary.update).not.toHaveBeenCalled()
    expect(tx.auditLog.create).not.toHaveBeenCalled()
  })
})
