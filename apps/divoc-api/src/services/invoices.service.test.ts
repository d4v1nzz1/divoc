import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: {
    client: { findUnique: vi.fn() },
    passenger: { findUnique: vi.fn() },
    passengerServiceAllocation: { findMany: vi.fn() },
    passengerCharge: { updateMany: vi.fn(), count: vi.fn() },
    service: { findMany: vi.fn(), updateMany: vi.fn() },
    serviceNote: { findMany: vi.fn(), updateMany: vi.fn() },
    payment: { create: vi.fn(), findFirst: vi.fn(), updateMany: vi.fn() },
    paymentApplication: { create: vi.fn(), groupBy: vi.fn(), updateMany: vi.fn() },
    invoice: { findUnique: vi.fn(), findUniqueOrThrow: vi.fn(), create: vi.fn(), update: vi.fn() },
    invoiceLine: { findMany: vi.fn() },
    invoiceReminder: { create: vi.fn() },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(),
  },
  Prisma: {
    PrismaClientKnownRequestError: class extends Error { code = 'TEST' },
    TransactionIsolationLevel: { Serializable: 'Serializable' },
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
      sub(other: { value: number } | number) {
        const otherValue = typeof other === 'number' ? other : other.value
        return new Decimal(this.value - Number(otherValue))
      }
      lessThanOrEqualTo(other: { value: number } | number) {
        return this.value <= (typeof other === 'number' ? other : other.value)
      }
      greaterThanOrEqualTo(other: { value: number } | number) {
        return this.value >= (typeof other === 'number' ? other : other.value)
      }
      greaterThan(other: { value: number } | number) {
        return this.value > (typeof other === 'number' ? other : other.value)
      }
      toFixed(digits: number) { return this.value.toFixed(digits) }
      toString() { return String(this.value) }
    },
  },
}))

import { prisma, Prisma } from '@divoc/db'
import { addInvoiceReminder, createInvoice, listUninvoicedNotes, recordInvoicePayment, updateInvoice } from './invoices.service'

describe('createInvoice', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.$transaction).mockImplementation(async cb => (cb as never as (tx: unknown) => unknown)(prisma))
    vi.mocked(prisma.auditLog.create).mockResolvedValue({} as never)
    vi.mocked(prisma.serviceNote.findMany).mockResolvedValue([])
    vi.mocked(prisma.payment.updateMany).mockResolvedValue({ count: 0 })
    vi.mocked(prisma.paymentApplication.groupBy).mockResolvedValue([])
    vi.mocked(prisma.paymentApplication.updateMany).mockResolvedValue({ count: 0 })
    vi.mocked(prisma.passengerCharge.updateMany).mockResolvedValue({ count: 1 } as never)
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

  it('creates an invoice from only the selected tramo-passenger charges', async () => {
    const money = (value: number) => ({ value, toString: () => String(value) })
    vi.mocked(prisma.passengerServiceAllocation.findMany).mockResolvedValue([{
      id: 'allocation-1', subjectKey: 'itinerary:passenger-1', passengerId: 'passenger-1', passengerName: 'Ana',
      service: {
        id: 'service-1', paidAt: null, scheduledCollectionAt: new Date('2026-09-30T12:00:00Z'),
        reservation: {
          id: 'reservation-1', folio: 'RSV-1', status: 'completed', clientId: 'client-1',
          scheduledAt: new Date('2026-09-01T15:00:00Z'), pickup: 'A', dropoff: 'B', itinerary: { folio: 'ITN-1' },
        },
      },
      charges: [{
        id: 'charge-1', quoteSubtotal: money(100), waitingAmount: money(0), adjustmentAmount: money(0),
        fare: money(100), tip: money(0), serviceAmount: money(0), nightAmount: money(0), vatAmount: money(16), total: money(116),
      }],
    }] as never)
    vi.mocked(prisma.client.findUnique).mockResolvedValue({ id: 'client-1', name: 'Empresa' } as never)
    vi.mocked(prisma.invoice.create).mockResolvedValue({ id: 'invoice-1' } as never)
    vi.mocked(prisma.invoice.findUniqueOrThrow).mockResolvedValue({
      id: 'invoice-1', status: 'emitted', dueAt: new Date('2026-09-30T12:00:00Z'),
    } as never)

    await createInvoice({
      allocationIds: ['allocation-1'], documentType: 'invoice',
      recipient: { type: 'client', id: 'client-1' }, responsible: { type: 'client', id: 'client-1' },
      issuedAt: new Date('2026-09-01T12:00:00Z').toISOString(),
      dueAt: new Date('2026-09-30T12:00:00Z').toISOString(),
    }, 'user-1', null)

    expect(prisma.invoice.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        amount: expect.objectContaining({ value: 116 }), subjectKey: 'itinerary:passenger-1',
        lines: { create: [expect.objectContaining({ passengerChargeId: 'charge-1', reservationId: 'reservation-1', total: expect.objectContaining({ value: 116 }) })] },
      }),
    }))
    expect(prisma.passengerCharge.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['charge-1'] }, activeInvoiceId: null }, data: { activeInvoiceId: 'invoice-1' },
    })
    expect(prisma.service.updateMany).not.toHaveBeenCalled()
  })

  it('creates one company invoice from every passenger charge in a complete tramo', async () => {
    const money = (value: number) => ({ value, toString: () => String(value) })
    const service = {
      id: 'service-1', paidAt: null, scheduledCollectionAt: new Date('2026-09-30T12:00:00Z'),
      reservation: {
        id: 'reservation-1', folio: 'RSV-1', status: 'completed', clientId: 'client-1',
        scheduledAt: new Date('2026-09-01T15:00:00Z'), pickup: 'A', dropoff: 'B', itinerary: { folio: 'ITN-1' },
      },
    }
    vi.mocked(prisma.passengerServiceAllocation.findMany).mockResolvedValue([
      {
        id: 'allocation-1', subjectKey: 'itinerary:passenger-1', passengerId: 'passenger-1', passengerName: 'Ana', service,
        charges: [{ id: 'charge-1', quoteSubtotal: money(50), waitingAmount: money(0), adjustmentAmount: money(0), fare: money(50), tip: money(0), serviceAmount: money(0), nightAmount: money(0), vatAmount: money(8), total: money(58) }],
      },
      {
        id: 'allocation-2', subjectKey: 'itinerary:passenger-2', passengerId: 'passenger-2', passengerName: 'Beto', service,
        charges: [{ id: 'charge-2', quoteSubtotal: money(50), waitingAmount: money(0), adjustmentAmount: money(0), fare: money(50), tip: money(0), serviceAmount: money(0), nightAmount: money(0), vatAmount: money(8), total: money(58) }],
      },
    ] as never)
    vi.mocked(prisma.passengerCharge.count).mockResolvedValue(0)
    vi.mocked(prisma.passengerCharge.updateMany).mockResolvedValue({ count: 2 } as never)
    vi.mocked(prisma.client.findUnique).mockResolvedValue({ id: 'client-1', name: 'Empresa' } as never)
    vi.mocked(prisma.invoice.create).mockResolvedValue({ id: 'invoice-1' } as never)
    vi.mocked(prisma.invoice.findUniqueOrThrow).mockResolvedValue({
      id: 'invoice-1', status: 'draft', billingScope: 'segment', dueAt: new Date('2026-09-30T12:00:00Z'),
    } as never)

    await createInvoice({
      billingScope: 'segment', serviceIds: ['service-1'], documentType: 'invoice',
      clientId: 'client-1', recipient: { type: 'client', id: 'client-1' }, responsible: { type: 'client', id: 'client-1' },
      issuedAt: new Date('2026-09-01T12:00:00Z').toISOString(), dueAt: new Date('2026-09-30T12:00:00Z').toISOString(),
    }, 'user-1', null)

    expect(prisma.invoice.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        billingScope: 'segment', subjectKey: null, subjectPassengerName: null,
        clientId: 'client-1', amount: expect.objectContaining({ value: 116 }),
        lines: { create: expect.arrayContaining([
          expect.objectContaining({ passengerChargeId: 'charge-1' }),
          expect.objectContaining({ passengerChargeId: 'charge-2' }),
        ]) },
      }),
    }))
    expect(prisma.passengerCharge.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['charge-1', 'charge-2'] }, activeInvoiceId: null }, data: { activeInvoiceId: 'invoice-1' },
    })
  })

  it('rejects a complete-tramo invoice when any charge is already covered', async () => {
    vi.mocked(prisma.passengerServiceAllocation.findMany).mockResolvedValue([{
      id: 'allocation-1', subjectKey: 'p1', passengerName: 'Ana',
      service: { id: 'service-1', reservation: { itineraryId: 'itin-1' } }, charges: [{ id: 'charge-1' }],
    }] as never)
    vi.mocked(prisma.passengerCharge.count).mockResolvedValue(1)

    await expect(createInvoice({
      billingScope: 'segment', serviceIds: ['service-1'], documentType: 'invoice',
      clientId: 'client-1', recipient: { type: 'client', id: 'client-1' }, responsible: { type: 'client', id: 'client-1' },
      issuedAt: new Date().toISOString(), dueAt: new Date().toISOString(),
    }, 'user-1', null)).rejects.toMatchObject({ statusCode: 409 })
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
      dueDateReason: 'Fecha pactada para registros históricos sin vencimiento',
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
      dueDateReason: 'Documento de servicio ya liquidado',
      uuid: 'fiscal-uuid-1',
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
        passengerCharges: { none: {} },
      },
    }))
  })
})

describe('updateInvoice', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.$transaction).mockImplementation(async cb => (cb as never as (tx: unknown) => unknown)(prisma))
    vi.mocked(prisma.auditLog.create).mockResolvedValue({} as never)
    vi.mocked(prisma.invoiceLine.findMany).mockResolvedValue([] as never)
  })

  it('rejects modifying a cancelled invoice', async () => {
    vi.mocked(prisma.invoice.findUnique).mockResolvedValue({
      id: 'invoice-1', status: 'cancelled', amount: { value: 100 }, amountPaid: { value: 0 },
    } as never)

    await expect(updateInvoice('invoice-1', { status: 'paid' }, 'user-1', null))
      .rejects.toMatchObject({ statusCode: 422 })
    expect(prisma.invoice.update).not.toHaveBeenCalled()
  })

  it('rejects marking an invoice paid without a matching payment ledger', async () => {
    vi.mocked(prisma.invoice.findUnique).mockResolvedValue({
      id: 'invoice-1', status: 'emitted', documentType: 'invoice', uuid: 'fiscal-uuid-1',
      amount: { value: 1500, equals: () => false }, amountPaid: { value: 0, equals: () => false },
    } as never)

    await expect(updateInvoice('invoice-1', { status: 'paid' }, 'user-1', null))
      .rejects.toMatchObject({ statusCode: 422 })

    expect(prisma.invoice.update).not.toHaveBeenCalled()
  })

  it('settles a service only when every granular charge has a settled document', async () => {
    vi.mocked(prisma.invoice.findUnique).mockResolvedValue({
      id: 'invoice-1', status: 'emitted', documentType: 'invoice',
      uuid: 'fiscal-uuid-1', amount: { value: 100, equals: () => false },
      amountPaid: { value: 100, equals: (other: { value: number }) => other.value === 100 },
    } as never)
    vi.mocked(prisma.invoice.update).mockResolvedValue({ id: 'invoice-1', status: 'paid', dueAt: new Date() } as never)
    vi.mocked(prisma.invoiceLine.findMany).mockResolvedValue([{ serviceId: 'service-1' }] as never)
    vi.mocked(prisma.passengerCharge.count).mockResolvedValue(0)

    await updateInvoice('invoice-1', { status: 'paid' }, 'user-1', null)

    expect(prisma.service.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'service-1', paidAt: null }, data: { paidAt: expect.any(Date) },
    }))
  })
})

describe('recordInvoicePayment', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.$transaction).mockImplementation(async cb => (cb as never as (tx: unknown) => unknown)(prisma))
    vi.mocked(prisma.payment.create).mockResolvedValue({ id: 'payment-1' } as never)
    vi.mocked(prisma.payment.findFirst).mockResolvedValue(null)
    vi.mocked(prisma.paymentApplication.create).mockResolvedValue({ id: 'application-1' } as never)
    vi.mocked(prisma.auditLog.create).mockResolvedValue({} as never)
    vi.mocked(prisma.invoiceLine.findMany).mockResolvedValue([] as never)
    vi.mocked(prisma.service.updateMany).mockResolvedValue({ count: 0 } as never)
  })

  it('rejects a payment against a fiscal draft', async () => {
    vi.mocked(prisma.invoice.findUnique).mockResolvedValue({
      id: 'invoice-1', status: 'draft', documentType: 'invoice',
      amount: new Prisma.Decimal(100), amountPaid: new Prisma.Decimal(0), dueAt: new Date(),
    } as never)

    await expect(recordInvoicePayment('invoice-1', {
      idempotencyKey: '00000000-0000-4000-8000-000000000001',
      amount: 100, method: 'transfer', receivedAt: new Date().toISOString(),
    }, 'user-1', null)).rejects.toMatchObject({ statusCode: 422 })

    expect(prisma.payment.create).not.toHaveBeenCalled()
  })

  it('records a partial payment and preserves the outstanding balance', async () => {
    vi.mocked(prisma.invoice.findUnique).mockResolvedValue({
      id: 'invoice-1', status: 'emitted', documentType: 'invoice',
      amount: new Prisma.Decimal(100), amountPaid: new Prisma.Decimal(20),
      dueAt: new Date('2026-09-30T12:00:00.000Z'),
    } as never)
    vi.mocked(prisma.invoice.update).mockResolvedValue({
      id: 'invoice-1', status: 'emitted', amount: new Prisma.Decimal(100),
      amountPaid: new Prisma.Decimal(60), dueAt: new Date('2026-09-30T12:00:00.000Z'),
    } as never)

    await recordInvoicePayment('invoice-1', {
      idempotencyKey: '00000000-0000-4000-8000-000000000002',
      amount: 40, method: 'transfer', reference: 'SPEI-123',
      receivedAt: '2026-09-04T12:00:00.000Z',
    }, 'user-1', null)

    expect(prisma.payment.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      invoiceId: 'invoice-1', amount: expect.objectContaining({ value: 40 }), method: 'transfer', reference: 'SPEI-123',
      idempotencyKey: '00000000-0000-4000-8000-000000000002',
    }) })
    expect(prisma.invoice.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ amountPaid: expect.objectContaining({ value: 60 }), status: 'emitted' }),
    }))
    expect(prisma.service.updateMany).not.toHaveBeenCalled()
  })

  it('marks the invoice and its legacy services paid when the payment liquidates the balance', async () => {
    vi.mocked(prisma.invoice.findUnique).mockResolvedValue({
      id: 'invoice-1', status: 'emitted', documentType: 'invoice',
      amount: new Prisma.Decimal(100), amountPaid: new Prisma.Decimal(20),
      dueAt: new Date('2026-09-30T12:00:00.000Z'),
    } as never)
    vi.mocked(prisma.invoice.update).mockResolvedValue({
      id: 'invoice-1', status: 'paid', amount: new Prisma.Decimal(100),
      amountPaid: new Prisma.Decimal(100), dueAt: new Date('2026-09-30T12:00:00.000Z'),
    } as never)

    await recordInvoicePayment('invoice-1', {
      idempotencyKey: '00000000-0000-4000-8000-000000000003',
      amount: 80, method: 'cash', receivedAt: '2026-09-04T12:00:00.000Z',
    }, 'user-1', null)

    expect(prisma.invoice.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'paid', amountPaid: expect.objectContaining({ value: 100 }) }),
    }))
    expect(prisma.service.updateMany).toHaveBeenCalledWith({
      where: { invoiceId: 'invoice-1', paidAt: null }, data: { paidAt: new Date('2026-09-04T12:00:00.000Z') },
    })
  })

  it('rejects an amount above the outstanding balance', async () => {
    vi.mocked(prisma.invoice.findUnique).mockResolvedValue({
      id: 'invoice-1', status: 'emitted', documentType: 'invoice',
      amount: new Prisma.Decimal(100), amountPaid: new Prisma.Decimal(80), dueAt: new Date(),
    } as never)

    await expect(recordInvoicePayment('invoice-1', {
      idempotencyKey: '00000000-0000-4000-8000-000000000004',
      amount: 21, method: 'cash', receivedAt: new Date().toISOString(),
    }, 'user-1', null)).rejects.toMatchObject({ statusCode: 422 })
  })

  it('returns the existing result when the same payment request is retried', async () => {
    const receivedAt = new Date('2026-09-04T12:00:00.000Z')
    vi.mocked(prisma.invoice.findUnique).mockResolvedValue({
      id: 'invoice-1', status: 'paid', documentType: 'invoice',
      amount: new Prisma.Decimal(100), amountPaid: new Prisma.Decimal(100), dueAt: receivedAt,
    } as never)
    vi.mocked(prisma.payment.findFirst).mockResolvedValue({
      amount: new Prisma.Decimal(100), method: 'cash', reference: 'REC-1', receivedAt, notes: null,
    } as never)
    vi.mocked(prisma.invoice.findUniqueOrThrow).mockResolvedValue({
      id: 'invoice-1', status: 'paid', amount: new Prisma.Decimal(100), amountPaid: new Prisma.Decimal(100), dueAt: receivedAt,
    } as never)

    const result = await recordInvoicePayment('invoice-1', {
      idempotencyKey: '00000000-0000-4000-8000-000000000005',
      amount: 100, method: 'cash', reference: 'REC-1', receivedAt: receivedAt.toISOString(),
    }, 'user-1', null)

    expect(result.status).toBe('paid')
    expect(prisma.payment.create).not.toHaveBeenCalled()
    expect(prisma.invoice.update).not.toHaveBeenCalled()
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
