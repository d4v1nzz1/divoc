import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: {
    client: { findUnique: vi.fn() },
    service: { findMany: vi.fn(), updateMany: vi.fn() },
    invoice: { findUnique: vi.fn(), findUniqueOrThrow: vi.fn(), create: vi.fn(), update: vi.fn() },
    invoiceReminder: { create: vi.fn() },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(),
  },
  Prisma: {
    Decimal: class Decimal {
      constructor(public value: number) {}
      add(other: { value: number } | number) {
        const otherValue = typeof other === 'number' ? other : other.value
        return new Decimal(this.value + Number(otherValue))
      }
      equals(other: number) { return this.value === other }
      toString() { return String(this.value) }
    },
  },
}))

import { prisma } from '@divoc/db'
import { addInvoiceReminder, createInvoice, updateInvoice } from './invoices.service'

describe('createInvoice', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.$transaction).mockImplementation(async cb => (cb as never as (tx: unknown) => unknown)(prisma))
    vi.mocked(prisma.auditLog.create).mockResolvedValue({} as never)
  })

  it('rejects an unknown client', async () => {
    vi.mocked(prisma.client.findUnique).mockResolvedValue(null)

    await expect(createInvoice({
      clientId: 'missing',
      serviceIds: ['s1'],
      issuedAt: new Date().toISOString(),
      dueAt: new Date().toISOString(),
    }, 'user-1', null)).rejects.toMatchObject({ statusCode: 404 })
  })

  it('rejects when a requested service is not eligible (already invoiced or wrong client)', async () => {
    vi.mocked(prisma.client.findUnique).mockResolvedValue({ id: 'client-1' } as never)
    vi.mocked(prisma.service.findMany).mockResolvedValue([{ id: 's1', total: { toString: () => '100' } }] as never)

    await expect(createInvoice({
      clientId: 'client-1',
      serviceIds: ['s1', 's2'],
      issuedAt: new Date().toISOString(),
      dueAt: new Date().toISOString(),
    }, 'user-1', null)).rejects.toMatchObject({ statusCode: 422 })

    expect(prisma.invoice.create).not.toHaveBeenCalled()
  })

  it('sums service totals into the invoice amount and links the services', async () => {
    vi.mocked(prisma.client.findUnique).mockResolvedValue({ id: 'client-1' } as never)
    vi.mocked(prisma.service.findMany).mockResolvedValue([
      { id: 's1', total: 1000 },
      { id: 's2', total: 500 },
    ] as never)
    vi.mocked(prisma.invoice.create).mockResolvedValue({
      id: 'invoice-1', status: 'emitted', dueAt: new Date(Date.now() + 86_400_000),
    } as never)
    vi.mocked(prisma.invoice.findUniqueOrThrow).mockResolvedValue({
      id: 'invoice-1', status: 'emitted', dueAt: new Date(Date.now() + 86_400_000),
    } as never)
    vi.mocked(prisma.service.updateMany).mockResolvedValue({ count: 2 } as never)

    const result = await createInvoice({
      clientId: 'client-1',
      serviceIds: ['s1', 's2'],
      issuedAt: new Date().toISOString(),
      dueAt: new Date().toISOString(),
    }, 'user-1', null)

    expect(prisma.invoice.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ clientId: 'client-1', amount: expect.objectContaining({ value: 1500 }) }),
      }),
    )
    expect(prisma.service.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['s1', 's2'] } },
      data: { invoiceId: 'invoice-1' },
    })
    expect(result.isOverdue).toBe(false)
  })
})

describe('updateInvoice', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('rejects modifying a cancelled invoice', async () => {
    vi.mocked(prisma.invoice.findUnique).mockResolvedValue({
      id: 'invoice-1', status: 'cancelled', amount: { value: 100 }, amountPaid: { value: 0 },
    } as never)

    await expect(updateInvoice('invoice-1', { status: 'paid' }, 'user-1', null))
      .rejects.toMatchObject({ statusCode: 422 })
    expect(prisma.invoice.update).not.toHaveBeenCalled()
  })

  it('settles the full amount when marking an unpaid invoice as paid', async () => {
    vi.mocked(prisma.invoice.findUnique).mockResolvedValue({
      id: 'invoice-1', status: 'emitted', amount: { value: 1500, equals: () => false }, amountPaid: { value: 0, equals: (n: number) => n === 0 },
    } as never)
    vi.mocked(prisma.invoice.update).mockResolvedValue({
      id: 'invoice-1', status: 'paid', dueAt: new Date(Date.now() + 86_400_000),
    } as never)

    await updateInvoice('invoice-1', { status: 'paid' }, 'user-1', null)

    expect(prisma.invoice.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'paid', amountPaid: { value: 1500, equals: expect.any(Function) } }),
      }),
    )
  })
})

describe('addInvoiceReminder', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.$transaction).mockImplementation(async cb => (cb as never as (tx: unknown) => unknown)(prisma))
    vi.mocked(prisma.auditLog.create).mockResolvedValue({} as never)
  })

  it('rejects a reminder for a missing invoice', async () => {
    vi.mocked(prisma.invoice.findUnique).mockResolvedValue(null)

    await expect(addInvoiceReminder('missing', {
      channel: 'email', sentAt: new Date().toISOString(),
    }, 'user-1', null)).rejects.toMatchObject({ statusCode: 404 })
  })

  it('logs the reminder and updates the invoice reminder fields', async () => {
    vi.mocked(prisma.invoice.findUnique).mockResolvedValue({ id: 'invoice-1' } as never)
    vi.mocked(prisma.invoiceReminder.create).mockResolvedValue({ id: 'reminder-1', channel: 'email' } as never)
    vi.mocked(prisma.invoice.update).mockResolvedValue({} as never)

    await addInvoiceReminder('invoice-1', {
      channel: 'email', sentAt: '2026-07-03T12:00:00.000Z',
    }, 'user-1', null)

    expect(prisma.invoice.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'invoice-1' },
        data: expect.objectContaining({ lastReminderChannel: 'email' }),
      }),
    )
  })
})
