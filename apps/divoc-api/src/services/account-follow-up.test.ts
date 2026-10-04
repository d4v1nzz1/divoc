import { beforeEach, describe, expect, it, vi } from 'vitest'
vi.mock('@divoc/db', async original => ({ ...await original<typeof import('@divoc/db')>(), prisma: { $transaction: vi.fn() } }))
vi.mock('./account-collections.service', () => ({ accountInvoiceCollections: vi.fn() }))
vi.mock('./unbilled-collections.service', () => ({ getUnbilledCollections: vi.fn() }))
import { prisma, Prisma } from '@divoc/db'
import { accountInvoiceCollections } from './account-collections.service'
import { getUnbilledCollections } from './unbilled-collections.service'
import { listInvoiceAccounts } from './invoice-accounts.service'

describe('account follow-up before pagination', () => {
  const decimal = (n: number) => new Prisma.Decimal(n)
  let tx: Prisma.TransactionClient
  beforeEach(() => {
    vi.clearAllMocks()
    const rows = Array.from({ length: 202 }, (_, n) => ({
      id: String(n).padStart(3, '0'), folio: 'ACCOUNT-' + n, clientId: null, customerName: 'Test', client: null,
      serviceQuotes: [{ folio: 'Q-' + n, budgetTotal: decimal(100), currency: n === 201 ? 'USD' : 'MXN', acceptedAt: new Date('2026-01-01') }],
      reservations: [{ status: 'completed', operationalStatus: 'completed', service: { id: 'S-' + n, total: decimal(100), paidAt: null, createdAt: new Date('2026-01-01') } }],
    }))
    tx = { itinerary: { findMany: vi.fn().mockImplementation(({ cursor }) => Promise.resolve(!cursor ? rows.slice(0, 200) : cursor.id === '199' ? rows.slice(200) : [])) },
      passengerCharge: { findMany: vi.fn().mockResolvedValue([]) }, payment: { findMany: vi.fn().mockResolvedValue([]) },
    } as unknown as Prisma.TransactionClient
    vi.mocked(prisma.$transaction).mockImplementation(async callback => (callback as (db: Prisma.TransactionClient) => Promise<unknown>)(tx))
    vi.mocked(accountInvoiceCollections).mockImplementation(async (_db, ids) => new Map(ids.map(id => [id, { additionalPaid: decimal(0), sharedPartialInvoices: id === '200' ? 1 : 0 }])))
    vi.mocked(getUnbilledCollections).mockImplementation(async ({ itineraryIds } = {}) => (itineraryIds ?? []).filter(id => id === '200' || id === '201').map(id => ({
      id: 'R-' + id, serviceId: 'S-' + id, itineraryId: id, folio: id, client: 'Test', total: '100.00', scheduledCollectionAt: null, collectionStatus: 'undated',
    })))
  })
  it('finds unbilled accounts beyond the scan batch and totals each currency across all pages', async () => {
    const first = await listInvoiceAccounts({ view: 'unbilled', limit: 1 })
    expect(first).toMatchObject({ total: 2, data: [{ id: '200', unbilledCloses: 1 }], viewCounts: { all: 202, unbilled: 2, reconciliation: 1 } })
    expect(first.summary).toEqual(['MXN', 'USD'].map(currency => ({ currency, closed: '100.00', paid: '0.00', outstanding: '100.00', unappliedAdvances: '0.00' })))
    const second = await listInvoiceAccounts({ view: 'unbilled', limit: 1, page: 2 })
    expect(second.data.map(row => row.id)).toEqual(['201'])
    expect(second.summary).toEqual(first.summary)
    expect(getUnbilledCollections).toHaveBeenCalledWith({ itineraryIds: ['200', '201'] }, tx)
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: 'RepeatableRead', timeout: 30000 })
  })
  it('keeps reconciliation and unbilled reasons on one account without subtracting unassigned receipts', async () => {
    const result = await listInvoiceAccounts({ view: 'reconciliation' })
    expect(result).toMatchObject({ total: 1, data: [{ id: '200', unbilledCloses: 1, sharedPartialInvoices: 1, needsReconciliation: true, outstanding: '100.00', paid: '0.00' }] })
    expect(result.summary[0]?.outstanding).toBe('100.00')
  })
})
