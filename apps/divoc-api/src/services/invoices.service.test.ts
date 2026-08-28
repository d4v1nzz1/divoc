import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: {
    client: { findUnique: vi.fn() },
    service: { findMany: vi.fn(), updateMany: vi.fn() },
    serviceNote: { findMany: vi.fn(), updateMany: vi.fn() },
    payment: { updateMany: vi.fn() },
    invoice: { findUnique: vi.fn(), findUniqueOrThrow: vi.fn(), create: vi.fn(), update: vi.fn() },
    invoiceReminder: { create: vi.fn() },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(),
  },
  Prisma: {
    Decimal: class Decimal {
      public value: number
      constructor(value: number | string | { value: number }) {
        this.value = typeof value === 'object' ? value.value : Number(value)
      }
      add(other: { value: number } | number) {
        const otherValue = typeof other === 'number' ? other : other.value
        return new Decimal(this.value + Number(otherValue))
      }
      equals(other: number | { value: number }) {
        return this.value === (typeof other === 'number' ? other : other.value)
      }
      toString() { return String(this.value) }
    },
  },
}))

import { prisma } from '@divoc/db'
import { addInvoiceReminder, createInvoice, listUninvoicedNotes, updateInvoice } from './invoices.service'

describe('createInvoice', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.$transaction).mockImplementation(async cb => (cb as never as (tx: unknown) => unknown)(prisma))
    vi.mocked(prisma.auditLog.create).mockResolvedValue({} as never)
    vi.mocked(prisma.serviceNote.findMany).mockResolvedValue([])
    vi.mocked(prisma.payment.updateMany).mockResolvedValue({ count: 0 })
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

  it('accepts an issued direct-payment Note and preserves its settled state', async () => {
    const paidAt = new Date('2026-08-28T19:15:50.797Z')
    vi.mocked(prisma.client.findUnique).mockResolvedValue({ id: 'client-1' } as never)
    vi.mocked(prisma.serviceNote.findMany).mockResolvedValue([{
      id: 'note-direct',
      total: 1069.20,
      lines: [{ serviceId: 'service-direct', service: { total: 1069.20, paidAt } }],
    }] as never)
    vi.mocked(prisma.service.findMany).mockResolvedValue([])
    vi.mocked(prisma.invoice.create).mockResolvedValue({
      id: 'invoice-direct', status: 'paid', dueAt: new Date('2026-08-28T19:00:00.000Z'),
    } as never)
    vi.mocked(prisma.invoice.findUniqueOrThrow).mockResolvedValue({
      id: 'invoice-direct', status: 'paid', dueAt: new Date('2026-08-28T19:00:00.000Z'),
    } as never)
    vi.mocked(prisma.service.updateMany).mockResolvedValue({ count: 1 } as never)
    vi.mocked(prisma.serviceNote.updateMany).mockResolvedValue({ count: 1 } as never)

    await createInvoice({
      clientId: 'client-1',
      noteIds: ['note-direct'],
      issuedAt: new Date('2026-08-28T19:20:00.000Z').toISOString(),
      dueAt: new Date('2026-08-28T19:20:00.000Z').toISOString(),
    }, 'user-1', null)

    expect(prisma.invoice.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        amount: expect.objectContaining({ value: 1069.20 }),
        amountPaid: expect.objectContaining({ value: 1069.20 }),
        status: 'paid',
      }),
    }))
    expect(prisma.payment.updateMany).toHaveBeenCalledWith({
      where: { serviceId: { in: ['service-direct'] }, invoiceId: null },
      data: { invoiceId: 'invoice-direct' },
    })
    expect(prisma.serviceNote.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['note-direct'] } },
      data: { invoiceId: 'invoice-direct' },
    })
  })
})

describe('listUninvoicedNotes', () => {
  it('does not exclude an issued Note because its service used direct payment', async () => {
    vi.mocked(prisma.serviceNote.findMany).mockResolvedValue([])

    await listUninvoicedNotes('client-1')

    expect(prisma.serviceNote.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        clientId: 'client-1',
        status: 'issued',
        invoiceId: null,
        lines: { some: { serviceId: { not: null } } },
      },
    }))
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
