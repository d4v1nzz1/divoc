import { describe, expect, it } from 'vitest'
import { Prisma } from '@divoc/db'
import { invoiceAccountCollectionStatus } from './invoice-account-document'

const now = new Date('2026-10-04T06:00:00Z')
const base = { documentType: 'invoice', purpose: 'standard', status: 'emitted',
  dueAt: new Date(now.getTime() - 1), amount: new Prisma.Decimal(1160), amountPaid: new Prisma.Decimal(290) }
describe('document deadline indicators', () => {
  it.each([
    [{}, 'overdue'],
    [{ dueAt: now }, 'pending'],
    [{ dueAt: new Date(now.getTime() + 1) }, 'pending'],
    [{ dueAt: null }, 'undated'],
    [{ status: 'draft' }, 'draft'],
    [{ status: 'cancelled' }, 'cancelled'],
    [{ amountPaid: new Prisma.Decimal(1160) }, 'paid'],
    [{ amountPaid: new Prisma.Decimal(1200), status: 'overdue' }, 'paid'],
    [{ documentType: 'credit_note' }, 'other'],
    [{ purpose: 'advance' }, 'other'],
    [{ purpose: 'final' }, 'overdue'],
    [{ status: 'paid' }, 'other'],
    [{ status: 'overdue', dueAt: null }, 'undated'],
  ] as const)('classifies %j without changing source data', (patch, expected) => {
    const invoice = { ...base, ...patch }, before = JSON.stringify(invoice)
    expect(invoiceAccountCollectionStatus(invoice, now)).toBe(expected)
    expect(JSON.stringify(invoice)).toBe(before)
  })
})
