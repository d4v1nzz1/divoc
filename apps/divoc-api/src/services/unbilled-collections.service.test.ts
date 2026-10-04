import { beforeEach, describe, expect, it, vi } from 'vitest'
vi.mock('@divoc/db', async importOriginal => {
  const actual = await importOriginal<typeof import('@divoc/db')>()
  return { ...actual, prisma: { service: { findMany: vi.fn() } } }
})
import { prisma, Prisma } from '@divoc/db'
import { getUnbilledCollections } from './unbilled-collections.service'
const decimal = (n: number) => new Prisma.Decimal(n)
const invoice = (status: string) => ({ status, documentType: 'invoice', purpose: 'standard' })
const charge = (total: number, paid = 0, activeInvoice: ReturnType<typeof invoice> | null = null) => ({
  total: decimal(total), activeInvoice, paymentApplications: paid ? [{ amount: decimal(paid) }] : [],
})
const service = (charges: ReturnType<typeof charge>[] | null, legacyInvoice: ReturnType<typeof invoice> | null = null) => ({
  id: 'service', total: decimal(1160), invoice: legacyInvoice, scheduledCollectionAt: new Date('2025-09-15T18:00:00Z'),
  passengerAllocations: charges === null ? [] : [{ charges }],
  reservation: { id: 'reservation', itineraryId: 'account', folio: 'RSV', client: null },
})
describe('unbilled collection reader', () => {
  beforeEach(() => { vi.clearAllMocks() })
  it('uses the caller snapshot and restricts account batches, including an empty batch', async () => {
    const findMany = vi.fn().mockResolvedValue([service([charge(100)])])
    const db = { service: { findMany } } as unknown as Pick<Prisma.TransactionClient, 'service'>
    expect(await getUnbilledCollections({ itineraryIds: ['account'] }, db)).toHaveLength(1)
    expect(findMany).toHaveBeenLastCalledWith(expect.objectContaining({ where: expect.objectContaining({ reservation: expect.objectContaining({ itineraryId: { in: ['account'] } }) }) }))
    findMany.mockResolvedValue([])
    expect(await getUnbilledCollections({ itineraryIds: [] }, db)).toEqual([])
    expect(findMany).toHaveBeenLastCalledWith(expect.objectContaining({ where: expect.objectContaining({ reservation: expect.objectContaining({ itineraryId: { in: [] } }) }) }))
    expect(prisma.service.findMany).not.toHaveBeenCalled()
  })
  it.each([
    [service([charge(1160, 290)]), '870.00'],
    [service([charge(1160, 290, invoice('draft'))]), '870.00'],
    [service([charge(580, 145, invoice('emitted')), charge(580, 145)]), '435.00'],
    [service([charge(1160, 290, invoice('cancelled'))]), '870.00'],
    [service([charge(1160, 1160)]), null],
    [service([charge(1160, 1200)]), null],
    [service([charge(1160, 0, invoice('paid'))]), null],
    [service([], null), null],
    [service(null), '1160.00'],
    [service(null, invoice('draft')), '1160.00'],
    [service(null, invoice('emitted')), null],
    [service(null, invoice('cancelled')), '1160.00'],
  ])('returns only the balance not represented by an emitted invoice', async (row, expected) => {
    vi.mocked(prisma.service.findMany).mockResolvedValue([row] as never)
    const before = JSON.stringify(row)
    const result = await getUnbilledCollections({ itineraryId: 'account' })
    expect(result.map(r => r.total)).toEqual(expected ? [expected] : [])
    expect(JSON.stringify(row)).toBe(before)
    expect(prisma.service.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ paidAt: null, reservation: expect.objectContaining({ itineraryId: 'account', archivedAt: null, requestDraft: false }) }) }))
  })
  it('keeps absent deadlines absent without admitting them to a date-ranged request', async () => {
    vi.mocked(prisma.service.findMany).mockResolvedValue([{ ...service([charge(1160)]), scheduledCollectionAt: null }] as never)
    expect((await getUnbilledCollections())[0]).toMatchObject({ scheduledCollectionAt: null, collectionStatus: 'undated' })
    await getUnbilledCollections({ from: new Date('2025-01-01'), to: new Date('2025-12-31') })
    expect(prisma.service.findMany).toHaveBeenLastCalledWith(expect.objectContaining({ where: expect.objectContaining({ scheduledCollectionAt: { gte: new Date('2025-01-01'), lte: new Date('2025-12-31') } }) }))
  })
  it('applies the visible limit after excluding already represented or covered balances', async () => {
    vi.mocked(prisma.service.findMany)
      .mockResolvedValueOnce(Array.from({ length: 200 }, (_, i) => ({ ...service([charge(1160, 1160)]), id: String(i) })) as never)
      .mockResolvedValueOnce([service([charge(1160)])] as never)
    expect(await getUnbilledCollections({ datedOnly: true, limit: 1 })).toHaveLength(1)
    expect(prisma.service.findMany).toHaveBeenCalledTimes(2)
    expect(prisma.service.findMany).toHaveBeenLastCalledWith(expect.objectContaining({ cursor: { id: '199' }, skip: 1 }))
  })
})
