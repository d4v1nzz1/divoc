import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import { prisma, Prisma } from '@divoc/db'
import { invoiceFiltersSchema } from '@divoc/shared-types'
import { listInvoices } from './invoices.service'

const database = process.env.RUN_DB_INTEGRATION === '1' ? describe : describe.skip
database('invoice follow-up queue on isolated PostgreSQL', () => {
  let clientId: string
  const filters = (extra = {}) => invoiceFiltersSchema.parse({ clientId, followUp: 'all', limit: 20, ...extra })
  beforeAll(async () => {
    const url = new URL(process.env.DATABASE_URL ?? '')
    if (!['localhost', '127.0.0.1'].includes(url.hostname) || !url.pathname.includes('followup_test')) throw new Error('Dedicated local followup_test database required')
    clientId = (await prisma.client.create({ data: { name: randomUUID(), rfc: randomUUID() } })).id
    const base = { clientId, recipientClientId: clientId, billingScope: 'segment' as const, recipientName: 'Queue test', amount: 100, amountPaid: 25, issuedAt: new Date('2020-01-01'), dueAt: new Date('2020-02-01'), status: 'emitted' as const }
    const parent = await prisma.invoice.create({ data: { ...base, status: 'paid', amountPaid: 100 } })
    const rows: Prisma.InvoiceCreateManyInput[] = Array.from({ length: 210 }, () => ({ ...base }))
    rows.push(
      { ...base, currency: 'USD', amountPaid: 20, dueAt: new Date('2099-01-01') },
      { ...base, currency: 'USD', amountPaid: 20, dueAt: new Date('2099-01-01') },
      { ...base, amount: 9999, amountPaid: 0, status: 'draft' },
      { ...base, status: 'overdue', dueAt: new Date('2099-01-01'), amountPaid: 50 },
      { ...base, status: 'paid', amountPaid: 100 },
      { ...base, status: 'cancelled' },
      { ...base, documentType: 'credit_note', amount: -10, amountPaid: 0, dueAt: null, relatedInvoiceId: parent.id },
      { ...base, purpose: 'advance' },
      { ...base, status: 'overdue', amountPaid: 100 },
      { ...base, status: 'paid', amountPaid: 0 },
    )
    await prisma.invoice.createMany({ data: rows })
  }, 30000)
  it('counts the complete result beyond batch/page boundaries and keeps currency balances separate', async () => {
    const result = await listInvoices(filters())
    expect(result.meta).toMatchObject({ total: 214, totalPages: 11 })
    expect(result.data).toHaveLength(20)
    expect('followUpSummary' in result && result.followUpSummary).toEqual({ counts: { draft: 1, overdue: 210, pending: 3, undated: 0 },
      balances: [{ currency: 'MXN', outstanding: '15800.00' }, { currency: 'USD', outstanding: '160.00' }] })
    const last = await listInvoices(filters({ page: 11 }))
    expect(last.data).toHaveLength(14)
    expect('followUpSummary' in last && last.followUpSummary).toEqual('followUpSummary' in result && result.followUpSummary)
    expect(new Set([...result.data, ...last.data].map(r => r.id)).size).toBe(34)
  })
  it('filters drafts before pagination without treating their amount as receivables', async () => {
    const result = await listInvoices(filters({ followUp: 'draft' }))
    expect(result.meta.total).toBe(1)
    expect(result.data[0]?.status).toBe('draft')
    expect('followUpSummary' in result && result.followUpSummary.balances).toEqual([])
  })
  it('uses stored dates and actual coverage rather than an outdated overdue flag', async () => {
    const result = await listInvoices(filters({ followUp: 'pending' }))
    expect(result.meta.total).toBe(3)
    expect(result.data.every(r => !r.isOverdue)).toBe(true)
    expect('followUpSummary' in result && result.followUpSummary.balances).toEqual([{ currency: 'MXN', outstanding: '50.00' }, { currency: 'USD', outstanding: '160.00' }])
    const undated = await listInvoices(filters({ followUp: 'undated' }))
    // Current DB constraints require dates for ordinary invoices. Missing-date
    // classification is covered by the indicator unit tests, not fabricated here.
    expect(undated.meta.total).toBe(0)
  })
  it('preserves base filters, zero results and the ordinary document listing', async () => {
    const empty = await listInvoices(filters({ clientId: randomUUID() }))
    expect(empty.meta.total).toBe(0)
    expect('followUpSummary' in empty && empty.followUpSummary.balances).toEqual([])
    const historical = await listInvoices(invoiceFiltersSchema.parse({ clientId, status: 'cancelled' }))
    expect(historical.meta.total).toBe(1); expect(historical).not.toHaveProperty('followUpSummary')
    const pageBeyond = await listInvoices(filters({ followUp: 'draft', page: 2 }))
    expect(pageBeyond.meta.total).toBe(1); expect(pageBeyond.data).toEqual([])
  })
  it('does not rewrite invoice state, money or maturity while querying', async () => {
    const read = () => prisma.invoice.findMany({ where: { clientId }, orderBy: { id: 'asc' } })
    const before = await read(); await listInvoices(filters()); expect(await read()).toEqual(before)
  })
})
