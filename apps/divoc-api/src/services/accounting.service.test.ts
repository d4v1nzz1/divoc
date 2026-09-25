import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: {
    accountingEntry: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    service: { findMany: vi.fn(), findUnique: vi.fn() },
    payment: { findMany: vi.fn() },
    passengerCharge: { findMany: vi.fn().mockResolvedValue([]) },
    vehicleExpense: { findMany: vi.fn() },
    fuelLog: { findMany: vi.fn() },
    patrimonialRecord: { findMany: vi.fn() },
    invoice: { findMany: vi.fn() },
    tipSettlement: { findMany: vi.fn(), create: vi.fn() },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(),
  },
  Prisma: {
    Decimal: class Decimal {
      constructor(public value: number) {}
      lte(other: number) { return this.value <= other }
      toString() { return String(this.value) }
    },
  },
}))

import { Prisma, prisma } from '@divoc/db'
import {
  createAccountingEntry,
  updateAccountingEntry,
  deleteAccountingEntry,
  getIncomeStatement,
  getBalanceSheet,
  getCashFlowStatement,
  settleTip,
} from './accounting.service'

const entry = {
  id: 'entry-1',
  type: 'expense',
  category: 'payroll',
  amount: { toString: () => '5000' },
  currency: 'MXN',
  description: 'Nómina julio',
  occurredAt: new Date(),
  paymentMethod: 'transfer',
  receiptUrl: null,
  vehicleId: null,
  vehicle: null,
  driverId: null,
  driver: null,
  recordedById: 'user-1',
  recordedBy: { id: 'user-1', name: 'Ops Admin' },
  createdAt: new Date(),
  updatedAt: new Date(),
}

describe('accounting.service — CRUD', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.auditLog.create).mockResolvedValue({} as never)
  })

  it('creates an entry tagged to the recording user and writes an audit log', async () => {
    vi.mocked(prisma.accountingEntry.create).mockResolvedValue(entry as never)

    const result = await createAccountingEntry({
      type: 'expense',
      category: 'payroll',
      amount: 5000,
      description: 'Nómina julio',
      occurredAt: new Date().toISOString(),
    }, 'user-1', null)

    expect(result).toEqual(entry)
    expect(prisma.accountingEntry.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ type: 'expense', category: 'payroll', recordedById: 'user-1' }),
      }),
    )
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ resource: 'accounting_entry' }) }),
    )
  })

  it('rejects updating an entry that does not exist', async () => {
    vi.mocked(prisma.accountingEntry.findUnique).mockResolvedValue(null)
    await expect(updateAccountingEntry('missing', { amount: 100 }, 'user-1', null))
      .rejects.toMatchObject({ statusCode: 404 })
  })

  it('rejects deleting an entry that does not exist', async () => {
    vi.mocked(prisma.accountingEntry.findUnique).mockResolvedValue(null)
    await expect(deleteAccountingEntry('missing', 'user-1', null))
      .rejects.toMatchObject({ statusCode: 404 })
    expect(prisma.accountingEntry.delete).not.toHaveBeenCalled()
  })
})

describe('getIncomeStatement', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.$transaction).mockImplementation(async value => Promise.all(value as never))
  })

  it('computes net income from trip revenue, general entries and operating costs', async () => {
    vi.mocked(prisma.service.findMany).mockResolvedValue([{ fare: 1000, tip: 100 }, { fare: 500, tip: 50 }] as never)
    vi.mocked(prisma.accountingEntry.findMany)
      .mockResolvedValueOnce([{ amount: 200, category: 'non_operational_income' }] as never) // income entries
      .mockResolvedValueOnce([{ amount: 300, category: 'payroll' }] as never) // expense entries
    vi.mocked(prisma.vehicleExpense.findMany).mockResolvedValue([{ amount: 100 }] as never)
    vi.mocked(prisma.fuelLog.findMany).mockResolvedValue([{ cost: 50 }] as never)
    vi.mocked(prisma.patrimonialRecord.findMany).mockResolvedValue([{ finalCost: 75 }] as never)

    const statement = await getIncomeStatement(new Date('2026-07-01'), new Date('2026-07-31'))

    expect(statement.income.trips).toBe(1500)
    expect(statement.income.tips).toBe(150)
    expect(statement.income.other).toBe(200)
    expect(statement.income.total).toBe(1700)
    expect(statement.expenses.operating.total).toBe(225)
    expect(statement.expenses.general.total).toBe(300)
    expect(statement.expenses.total).toBe(525)
    expect(statement.netIncome).toBe(1175)
  })
})

describe('settleTip', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.$transaction).mockImplementation(async callback => callback(prisma as never))
    vi.mocked(prisma.auditLog.create).mockResolvedValue({} as never)
  })

  it('creates one auditable driver settlement for a collected tip', async () => {
    vi.mocked(prisma.service.findUnique).mockResolvedValue({
      id: 'service-1',
      tip: new (Prisma.Decimal as never as new (value: number) => { value: number; lte: (other: number) => boolean; toString: () => string })(125),
      paidAt: new Date(),
      tipSettlement: null,
      reservation: { driverId: 'driver-1' },
    } as never)
    vi.mocked(prisma.tipSettlement.create).mockResolvedValue({
      id: 'settlement-1', serviceId: 'service-1',
    } as never)

    await settleTip({
      serviceId: 'service-1',
      settledAt: new Date().toISOString(),
      notes: 'Transferencia',
    }, 'user-1', '1.2.3.4')

    expect(prisma.tipSettlement.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        serviceId: 'service-1',
        driverId: 'driver-1',
        recordedById: 'user-1',
      }),
    }))
    expect(prisma.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ resource: 'tip_settlement' }),
    }))
  })

  it('does not settle a tip before the client payment is collected', async () => {
    vi.mocked(prisma.service.findUnique).mockResolvedValue({
      id: 'service-1',
      tip: new (Prisma.Decimal as never as new (value: number) => { value: number; lte: (other: number) => boolean; toString: () => string })(125),
      paidAt: null,
      tipSettlement: null,
      reservation: { driverId: 'driver-1' },
    } as never)

    await expect(settleTip({
      serviceId: 'service-1',
      settledAt: new Date().toISOString(),
    }, 'user-1', null)).rejects.toMatchObject({ statusCode: 422 })
    expect(prisma.tipSettlement.create).not.toHaveBeenCalled()
  })
})

describe('getBalanceSheet', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.$transaction).mockImplementation(async value => Promise.all(value as never))
  })

  it('derives an approximate cash position and marks fixed assets/liabilities as uncaptured', async () => {
    vi.mocked(prisma.payment.findMany).mockResolvedValue([{ amount: 2000, kind: 'invoice' }] as never)
    vi.mocked(prisma.service.findMany)
      .mockResolvedValueOnce([] as never)
      .mockResolvedValueOnce([{ tip: 0 }] as never)
    vi.mocked(prisma.tipSettlement.findMany).mockResolvedValue([] as never)
    vi.mocked(prisma.accountingEntry.findMany)
      .mockResolvedValueOnce([{ amount: 100 }] as never) // income entries
      .mockResolvedValueOnce([{ amount: 400 }] as never) // expense entries
    vi.mocked(prisma.vehicleExpense.findMany).mockResolvedValue([{ amount: 150 }] as never)
    vi.mocked(prisma.fuelLog.findMany).mockResolvedValue([{ cost: 50 }] as never)
    vi.mocked(prisma.patrimonialRecord.findMany).mockResolvedValue([{ finalCost: 0 }] as never)
    vi.mocked(prisma.invoice.findMany).mockResolvedValue([{ amount: 1000, amountPaid: 400 }] as never)

    const balanceSheet = await getBalanceSheet(new Date('2026-07-31'))

    // cash = (2000 + 100) - (150 + 50 + 0 + 400) = 1500
    expect(balanceSheet.assets.cash).toBe(1500)
    expect(balanceSheet.assets.accountsReceivable).toBe(600)
    expect(balanceSheet.assets.fixedAssets).toBe(0)
    expect(balanceSheet.assets.total).toBe(2100)
    expect(balanceSheet.liabilities.total).toBe(0)
    expect(balanceSheet.equity.total).toBe(2100)
    expect(balanceSheet.notes.length).toBeGreaterThan(0)
  })
})

describe('getCashFlowStatement', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.$transaction).mockImplementation(async value => Promise.all(value as never))
  })

  it('nets cash inflows against outflows for the period', async () => {
    vi.mocked(prisma.payment.findMany).mockResolvedValue([{ amount: 800, kind: 'advance' }] as never)
    vi.mocked(prisma.service.findMany).mockResolvedValue([] as never)
    vi.mocked(prisma.tipSettlement.findMany).mockResolvedValue([] as never)
    vi.mocked(prisma.accountingEntry.findMany)
      .mockResolvedValueOnce([{ amount: 50 }] as never) // income entries
      .mockResolvedValueOnce([{ amount: 120 }] as never) // expense entries
    vi.mocked(prisma.vehicleExpense.findMany).mockResolvedValue([{ amount: 30 }] as never)
    vi.mocked(prisma.fuelLog.findMany).mockResolvedValue([{ cost: 20 }] as never)
    vi.mocked(prisma.patrimonialRecord.findMany).mockResolvedValue([] as never)

    const cashFlow = await getCashFlowStatement(new Date('2026-07-01'), new Date('2026-07-31'))

    expect(cashFlow.operating.in.total).toBe(850)
    expect(cashFlow.operating.out.total).toBe(170)
    expect(cashFlow.netCashFlow).toBe(680)
  })
})
