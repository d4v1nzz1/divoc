import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Prisma } from '@divoc/db'

vi.mock('@divoc/db', async importOriginal => {
  const actual = await importOriginal<typeof import('@divoc/db')>()
  return {
    ...actual,
    prisma: {
      invoice: { findMany: vi.fn() },
      passengerCharge: { findMany: vi.fn() },
      service: { findMany: vi.fn() },
      reservation: { findMany: vi.fn() },
      notification: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
    },
  }
})

vi.mock('../realtime/socket', () => ({ emitToOps: vi.fn() }))

import { prisma } from '@divoc/db'
import { emitToOps } from '../realtime/socket'
import { calculateCreditExposure, evaluateCreditForReservations } from './credit-alerts.service'

describe('credit-alerts.service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.passengerCharge.findMany).mockResolvedValue([] as never)
  })

  it('sums unpaid invoice balances, unbilled CxC services and open budgets', async () => {
    vi.mocked(prisma.invoice.findMany).mockResolvedValue([
      { amount: new Prisma.Decimal(1000), amountPaid: new Prisma.Decimal(250) },
    ] as never)
    vi.mocked(prisma.passengerCharge.findMany).mockResolvedValue([
      { total: new Prisma.Decimal(300) },
    ] as never)
    vi.mocked(prisma.service.findMany).mockResolvedValue([] as never)
    vi.mocked(prisma.reservation.findMany).mockResolvedValue([
      { budgetAmount: new Prisma.Decimal(200) },
    ] as never)

    const exposure = await calculateCreditExposure('client-1')

    expect(exposure.invoiceBalance.toFixed(2)).toBe('750.00')
    expect(exposure.unbilledBalance.toFixed(2)).toBe('300.00')
    expect(exposure.openBudgetBalance.toFixed(2)).toBe('200.00')
    expect(exposure.total.toFixed(2)).toBe('1250.00')
    expect(prisma.invoice.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { clientId: 'client-1', purpose: { in: ['standard', 'final'] }, status: { in: ['draft', 'emitted', 'overdue'] } },
    }))
    expect(prisma.service.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        paidAt: null,
        invoiceId: null,
        reservation: { clientId: 'client-1', paymentType: 'cxc' },
        passengerAllocations: { none: {} },
      }),
    }))
  })

  it('does not alert at the exact limit and alerts once when a tramo exceeds it', async () => {
    vi.mocked(prisma.reservation.findMany)
      .mockResolvedValueOnce([
        {
          id: 'res-1',
          folio: 'DIV-1',
          itinerarySequence: 1,
          budgetAmount: new Prisma.Decimal(100),
          paymentType: 'cxc',
          status: 'pending',
          service: null,
          client: {
            id: 'client-1',
            name: 'Cliente',
            commercialName: null,
            creditLimit: new Prisma.Decimal(100),
          },
        },
      ] as never)
      .mockResolvedValueOnce([{ budgetAmount: new Prisma.Decimal(100) }] as never)
    vi.mocked(prisma.invoice.findMany).mockResolvedValue([] as never)
    vi.mocked(prisma.passengerCharge.findMany).mockResolvedValue([] as never)
    vi.mocked(prisma.service.findMany).mockResolvedValue([] as never)

    await evaluateCreditForReservations(['res-1'])
    expect(prisma.notification.create).not.toHaveBeenCalled()

    vi.mocked(prisma.reservation.findMany)
      .mockResolvedValueOnce([
        {
          id: 'res-2',
          folio: 'DIV-2',
          itinerarySequence: 1,
          budgetAmount: new Prisma.Decimal(101),
          paymentType: 'cxc',
          status: 'pending',
          service: null,
          client: {
            id: 'client-1',
            name: 'Cliente',
            commercialName: null,
            creditLimit: new Prisma.Decimal(100),
          },
        },
      ] as never)
      .mockResolvedValueOnce([{ budgetAmount: new Prisma.Decimal(101) }] as never)
    vi.mocked(prisma.notification.findUnique).mockResolvedValue(null)
    vi.mocked(prisma.notification.create).mockResolvedValue({
      id: 'notification-1',
      status: 'pending',
    } as never)

    await evaluateCreditForReservations(['res-2'])

    expect(prisma.notification.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        dedupeKey: 'credit-limit:res-2',
        reservationId: 'res-2',
      }),
    }))
    expect(emitToOps).toHaveBeenCalledWith('notification:created', expect.anything())
  })

  it('ignores clients without a configured limit and non-CxC reservations', async () => {
    vi.mocked(prisma.reservation.findMany).mockResolvedValue([
      {
        id: 'no-limit',
        paymentType: 'cxc',
        status: 'pending',
        client: { id: 'client-1', creditLimit: null },
      },
      {
        id: 'direct',
        paymentType: 'direct',
        status: 'pending',
        client: { id: 'client-2', creditLimit: new Prisma.Decimal(0) },
      },
    ] as never)

    await evaluateCreditForReservations(['no-limit', 'direct'])

    expect(prisma.invoice.findMany).not.toHaveBeenCalled()
    expect(prisma.notification.create).not.toHaveBeenCalled()
  })

  it('treats a configured zero credit limit as valid', async () => {
    vi.mocked(prisma.reservation.findMany)
      .mockResolvedValueOnce([
        {
          id: 'zero-limit',
          folio: 'DIV-ZERO',
          itinerarySequence: 1,
          budgetAmount: new Prisma.Decimal(1),
          paymentType: 'cxc',
          status: 'pending',
          service: null,
          client: {
            id: 'client-zero',
            name: 'Sin crédito',
            commercialName: null,
            creditLimit: new Prisma.Decimal(0),
          },
        },
      ] as never)
      .mockResolvedValueOnce([{ budgetAmount: new Prisma.Decimal(1) }] as never)
    vi.mocked(prisma.invoice.findMany).mockResolvedValue([] as never)
    vi.mocked(prisma.service.findMany).mockResolvedValue([] as never)
    vi.mocked(prisma.notification.findUnique).mockResolvedValue(null)
    vi.mocked(prisma.notification.create).mockResolvedValue({ id: 'notification-zero' } as never)

    await evaluateCreditForReservations(['zero-limit'])

    expect(prisma.notification.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        dedupeKey: 'credit-limit:zero-limit',
        data: expect.objectContaining({ creditLimit: '0.00', exceededBy: '1.00' }),
      }),
    }))
  })
})
