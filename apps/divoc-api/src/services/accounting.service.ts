import { prisma, Prisma } from '@divoc/db'
import type {
  CreateAccountingEntryPayload,
  UpdateAccountingEntryPayload,
  AccountingEntryFilters,
  SettleTipPayload,
} from '@divoc/shared-types'

async function writeAuditLog(
  action: 'CREATE' | 'UPDATE' | 'DELETE',
  resourceId: string,
  userId: string,
  ip: string | null,
  payload?: Prisma.InputJsonValue,
): Promise<void> {
  await prisma.auditLog.create({
    data: {
      action,
      resource: 'accounting_entry',
      resourceId,
      userId,
      ip: ip ?? undefined,
      payload,
    },
  })
}

const entrySelect = {
  id: true,
  type: true,
  category: true,
  amount: true,
  currency: true,
  description: true,
  occurredAt: true,
  paymentMethod: true,
  receiptUrl: true,
  vehicleId: true,
  vehicle: { select: { id: true, plate: true, brand: true, model: true } },
  driverId: true,
  driver: { select: { id: true, name: true } },
  recordedById: true,
  recordedBy: { select: { id: true, name: true } },
  createdAt: true,
  updatedAt: true,
} as const

export async function listAccountingEntries(filters: AccountingEntryFilters) {
  const where: Prisma.AccountingEntryWhereInput = {
    ...(filters.type && { type: filters.type as never }),
    ...(filters.category && { category: filters.category as never }),
    ...(filters.vehicleId && { vehicleId: filters.vehicleId }),
    ...(filters.driverId && { driverId: filters.driverId }),
    ...(filters.from || filters.to
      ? {
          occurredAt: {
            ...(filters.from && { gte: new Date(filters.from) }),
            ...(filters.to && { lte: new Date(filters.to) }),
          },
        }
      : {}),
  }

  const [total, data] = await prisma.$transaction([
    prisma.accountingEntry.count({ where }),
    prisma.accountingEntry.findMany({
      where,
      select: entrySelect,
      orderBy: { occurredAt: 'desc' },
      skip: (filters.page - 1) * filters.limit,
      take: filters.limit,
    }),
  ])

  return {
    data,
    meta: {
      page: filters.page,
      limit: filters.limit,
      total,
      totalPages: Math.ceil(total / filters.limit),
    },
  }
}

export async function createAccountingEntry(
  data: CreateAccountingEntryPayload,
  userId: string,
  ip: string | null,
) {
  const entry = await prisma.accountingEntry.create({
    data: {
      type: data.type as never,
      category: data.category as never,
      amount: new Prisma.Decimal(data.amount),
      currency: data.currency ?? 'MXN',
      description: data.description.trim(),
      occurredAt: new Date(data.occurredAt),
      paymentMethod: data.paymentMethod as never,
      receiptUrl: data.receiptUrl,
      vehicleId: data.vehicleId,
      driverId: data.driverId,
      recordedById: userId,
    },
    select: entrySelect,
  })

  await writeAuditLog('CREATE', entry.id, userId, ip, {
    type: entry.type,
    category: entry.category,
    amount: data.amount,
  } satisfies Prisma.InputJsonObject)

  return entry
}

export async function updateAccountingEntry(
  id: string,
  data: UpdateAccountingEntryPayload,
  userId: string,
  ip: string | null,
) {
  const existing = await prisma.accountingEntry.findUnique({ where: { id }, select: { id: true } })
  if (!existing) throw Object.assign(new Error('Accounting entry not found'), { statusCode: 404 })

  const entry = await prisma.accountingEntry.update({
    where: { id },
    data: {
      ...(data.type !== undefined && { type: data.type as never }),
      ...(data.category !== undefined && { category: data.category as never }),
      ...(data.amount !== undefined && { amount: new Prisma.Decimal(data.amount) }),
      ...(data.currency !== undefined && { currency: data.currency }),
      ...(data.description !== undefined && { description: data.description.trim() }),
      ...(data.occurredAt !== undefined && { occurredAt: new Date(data.occurredAt) }),
      ...(data.paymentMethod !== undefined && { paymentMethod: data.paymentMethod as never }),
      ...(data.receiptUrl !== undefined && { receiptUrl: data.receiptUrl || null }),
      ...(data.vehicleId !== undefined && { vehicleId: data.vehicleId || null }),
      ...(data.driverId !== undefined && { driverId: data.driverId || null }),
    },
    select: entrySelect,
  })

  await writeAuditLog('UPDATE', id, userId, ip, {
    fields: Object.keys(data),
  } satisfies Prisma.InputJsonObject)

  return entry
}

export async function deleteAccountingEntry(id: string, userId: string, ip: string | null) {
  const existing = await prisma.accountingEntry.findUnique({ where: { id }, select: { id: true } })
  if (!existing) throw Object.assign(new Error('Accounting entry not found'), { statusCode: 404 })

  await prisma.accountingEntry.delete({ where: { id } })
  await writeAuditLog('DELETE', id, userId, ip)
}

export async function listPendingTips() {
  return prisma.service.findMany({
    where: { paidAt: { not: null }, tip: { gt: 0 }, tipSettlement: null },
    select: {
      id: true,
      tip: true,
      paidAt: true,
      reservation: {
        select: {
          folio: true,
          scheduledAt: true,
          passengerName: true,
          driver: { select: { id: true, name: true } },
        },
      },
    },
    orderBy: { paidAt: 'asc' },
  })
}

export async function settleTip(data: SettleTipPayload, userId: string, ip: string | null) {
  const service = await prisma.service.findUnique({
    where: { id: data.serviceId },
    select: {
      id: true,
      tip: true,
      paidAt: true,
      tipSettlement: { select: { id: true } },
      reservation: { select: { driverId: true } },
    },
  })
  if (!service) throw Object.assign(new Error('Servicio no encontrado'), { statusCode: 404 })
  if (!service.paidAt) throw Object.assign(new Error('La propina todavía no ha sido cobrada'), { statusCode: 422 })
  if (service.tip.lte(0)) throw Object.assign(new Error('El servicio no tiene propina'), { statusCode: 422 })
  if (service.tipSettlement) throw Object.assign(new Error('La propina ya fue conciliada'), { statusCode: 409 })

  return prisma.$transaction(async tx => {
    const settlement = await tx.tipSettlement.create({
      data: {
        serviceId: service.id,
        driverId: service.reservation.driverId,
        amount: service.tip,
        settledAt: new Date(data.settledAt),
        recordedById: userId,
        notes: data.notes,
      },
      select: {
        id: true,
        serviceId: true,
        amount: true,
        settledAt: true,
        notes: true,
        driver: { select: { id: true, name: true } },
        recordedBy: { select: { id: true, name: true } },
      },
    })
    await tx.auditLog.create({
      data: {
        action: 'CREATE',
        resource: 'tip_settlement',
        resourceId: settlement.id,
        userId,
        ip: ip ?? undefined,
        payload: { serviceId: service.id, amount: service.tip.toString() },
      },
    })
    return settlement
  })
}

// ============================================================
// Estado de Resultados / Balance General / Flujo de Efectivo
//
// Contabilidad gerencial derivada de los datos operativos ya existentes
// (Service, VehicleExpense, FuelLog, PatrimonialRecord, Invoice) más los
// movimientos generales de AccountingEntry. NO es un mayor de partida
// doble: no hay cuentas contables formales ni cierre de períodos. Ver
// diagnóstico de integración contable (docs/plan aprobado 2026-07-24).
// ============================================================

function sumDecimal(values: (Prisma.Decimal | null)[]): number {
  return values.reduce((s, v) => s + Number(v ?? 0), 0)
}

function groupSum<T>(rows: T[], keyOf: (row: T) => string, amountOf: (row: T) => Prisma.Decimal): Record<string, number> {
  return rows.reduce<Record<string, number>>((acc, row) => {
    const key = keyOf(row)
    acc[key] = (acc[key] ?? 0) + Number(amountOf(row))
    return acc
  }, {})
}

export interface IncomeStatement {
  period: { from: string; to: string }
  income: { trips: number; tips: number; other: number; otherByCategory: Record<string, number>; total: number }
  expenses: {
    operating: { vehicleExpenses: number; fuel: number; patrimonial: number; total: number }
    general: { byCategory: Record<string, number>; total: number }
    total: number
  }
  netIncome: number
}

export async function getIncomeStatement(from: Date, to: Date): Promise<IncomeStatement> {
  const dateRange = { gte: from, lte: to }

  const [services, incomeEntries, expenseEntries, vehicleExpenses, fuelLogs, patrimonialRecords] =
    await prisma.$transaction([
      prisma.service.findMany({
        where: { reservation: { status: 'completed', completedAt: dateRange } },
        select: { fare: true, tip: true },
      }),
      prisma.accountingEntry.findMany({
        where: { type: 'income', occurredAt: dateRange },
        select: { amount: true, category: true },
      }),
      prisma.accountingEntry.findMany({
        where: { type: 'expense', occurredAt: dateRange },
        select: { amount: true, category: true },
      }),
      prisma.vehicleExpense.findMany({
        where: { incurredAt: dateRange },
        select: { amount: true },
      }),
      prisma.fuelLog.findMany({
        where: { filledAt: dateRange },
        select: { cost: true },
      }),
      prisma.patrimonialRecord.findMany({
        where: { completedAt: dateRange, finalCost: { not: null } },
        select: { finalCost: true },
      }),
    ])

  const tripsIncome = sumDecimal(services.map(s => s.fare))
  const tips = sumDecimal(services.map(s => s.tip))
  const otherIncome = sumDecimal(incomeEntries.map(e => e.amount))
  const otherIncomeByCategory = groupSum(incomeEntries, e => e.category, e => e.amount)
  const totalIncome = tripsIncome + otherIncome

  const vehicleExpensesCost = sumDecimal(vehicleExpenses.map(e => e.amount))
  const fuelCost = sumDecimal(fuelLogs.map(f => f.cost))
  const patrimonialCost = sumDecimal(patrimonialRecords.map(p => p.finalCost))
  const operatingTotal = vehicleExpensesCost + fuelCost + patrimonialCost

  const generalExpensesTotal = sumDecimal(expenseEntries.map(e => e.amount))
  const generalExpensesByCategory = groupSum(expenseEntries, e => e.category, e => e.amount)

  const totalExpenses = operatingTotal + generalExpensesTotal

  return {
    period: { from: from.toISOString(), to: to.toISOString() },
    income: {
      trips: tripsIncome,
      tips,
      other: otherIncome,
      otherByCategory: otherIncomeByCategory,
      total: totalIncome,
    },
    expenses: {
      operating: {
        vehicleExpenses: vehicleExpensesCost,
        fuel: fuelCost,
        patrimonial: patrimonialCost,
        total: operatingTotal,
      },
      general: { byCategory: generalExpensesByCategory, total: generalExpensesTotal },
      total: totalExpenses,
    },
    netIncome: totalIncome - totalExpenses,
  }
}

export interface BalanceSheet {
  asOf: string
  assets: { cash: number; accountsReceivable: number; fixedAssets: number; total: number }
  liabilities: { accountsPayable: number; tipsPayable: number; total: number }
  equity: { total: number }
  notes: string[]
}

// paidAt is only a fallback for legacy services with no receipt evidence.
// Invoice receipts (including invoice-only originals) already enter cash via Payment.
const withoutRecordedReceipts: Prisma.ServiceWhereInput = {
  payment: null,
  NOT: [
    { invoice: { payments: { some: {} } } },
    { invoice: { paymentApplications: { some: {} } } },
    { passengerAllocations: { some: { charges: { some: { paymentApplications: { some: {} } } } } } },
    { passengerAllocations: { some: { charges: { some: { activeInvoice: { payments: { some: {} } } } } } } },
    { passengerAllocations: { some: { charges: { some: { activeInvoice: { paymentApplications: { some: {} } } } } } } },
  ],
}

export async function getBalanceSheet(asOf: Date): Promise<BalanceSheet> {
  const upTo = { lte: asOf }

  const [
    receivedPayments,
    legacyPaidServices,
    incomeEntries,
    vehicleExpenses,
    fuelLogs,
    patrimonialRecords,
    expenseEntries,
    openInvoices,
    collectedTips,
    settledTips,
    historicalUnbilled,
  ] = await prisma.$transaction([
    prisma.payment.findMany({ where: { receivedAt: upTo }, select: { amount: true, kind: true } }),
    prisma.service.findMany({
      where: { ...withoutRecordedReceipts, paidAt: { not: null, lte: asOf }, reservation: { registrationMode: 'regular', manuallyRegularizedAt: null } },
      select: { total: true },
    }),
    prisma.accountingEntry.findMany({ where: { type: 'income', occurredAt: upTo }, select: { amount: true } }),
    prisma.vehicleExpense.findMany({ where: { incurredAt: upTo }, select: { amount: true } }),
    prisma.fuelLog.findMany({ where: { filledAt: upTo }, select: { cost: true } }),
    prisma.patrimonialRecord.findMany({ where: { completedAt: upTo, finalCost: { not: null } }, select: { finalCost: true } }),
    prisma.accountingEntry.findMany({ where: { type: 'expense', occurredAt: upTo }, select: { amount: true } }),
    prisma.invoice.findMany({
      where: { purpose: { in: ['standard', 'final'] }, status: { in: ['emitted', 'overdue'] }, issuedAt: upTo },
      select: { amount: true, amountPaid: true },
    }),
    prisma.service.findMany({ where: { paidAt: { not: null, lte: asOf }, tip: { gt: 0 } }, select: { tip: true } }),
    prisma.tipSettlement.findMany({ where: { settledAt: upTo }, select: { amount: true } }),
    prisma.passengerCharge.findMany({
      where: { allocation: { service: { reservation: { OR: [{ registrationMode: 'historical' }, { manuallyRegularizedAt: { not: null } }], completedAt: upTo } } },
        OR: [{ activeInvoiceId: null }, { activeInvoice: { issuedAt: { gt: asOf } } }] },
      select: { total: true, paymentApplications: { where: { payment: { receivedAt: upTo } }, select: { amount: true } } },
    }),
  ])

  const paymentCash = receivedPayments.reduce(
    (sum, payment) => sum + (payment.kind === 'refund' ? -Number(payment.amount) : Number(payment.amount)),
    0,
  )
  const cashIn = paymentCash
    + sumDecimal(legacyPaidServices.map(service => service.total))
    + sumDecimal(incomeEntries.map(entry => entry.amount))
  const cashOut =
    sumDecimal(vehicleExpenses.map(e => e.amount)) +
    sumDecimal(fuelLogs.map(f => f.cost)) +
    sumDecimal(patrimonialRecords.map(p => p.finalCost)) +
    sumDecimal(expenseEntries.map(e => e.amount)) +
    sumDecimal(settledTips.map(s => s.amount))
  const cash = cashIn - cashOut

  const accountsReceivable = openInvoices.reduce(
    (sum, inv) => sum + (Number(inv.amount) - Number(inv.amountPaid)),
    0,
  ) + historicalUnbilled.reduce((sum, charge) => sum + Number(charge.total)
    - charge.paymentApplications.reduce((paid, a) => paid + Number(a.amount), 0), 0)

  const fixedAssets = 0 // DIVOC no captura valor de adquisición ni depreciación de la flota
  const totalAssets = cash + accountsReceivable + fixedAssets

  const accountsPayable = 0 // sin registro de cuentas por pagar a proveedores hoy
  const tipsPayable = sumDecimal(collectedTips.map(s => s.tip)) - sumDecimal(settledTips.map(s => s.amount))
  const totalLiabilities = accountsPayable + tipsPayable

  const equity = totalAssets - totalLiabilities

  return {
    asOf: asOf.toISOString(),
    assets: { cash, accountsReceivable, fixedAssets, total: totalAssets },
    liabilities: { accountsPayable, tipsPayable, total: totalLiabilities },
    equity: { total: equity },
    notes: [
      'Balance gerencial aproximado, no auditado: sin partida doble no se puede garantizar Activo = Pasivo + Capital de forma verificada.',
      'La caja/banco es una estimación acumulada de cobros menos pagos registrados en el sistema, no una cifra conciliada contra estados de cuenta bancarios reales.',
      'Activo fijo en $0: DIVOC no registra hoy valor de adquisición ni depreciación de la flota.',
      'Cuentas por pagar a proveedores en $0: no existe hoy un registro de facturas de proveedores pendientes de pago. Las propinas cobradas pendientes de entregar sí se reconocen como pasivo.',
    ],
  }
}

export interface CashFlowStatement {
  period: { from: string; to: string }
  operating: {
    in: { tripCollections: number; tipCollections: number; otherIncome: number; total: number }
    out: { vehicleExpenses: number; fuel: number; patrimonial: number; generalExpenses: number; tipSettlements: number; total: number }
    net: number
  }
  netCashFlow: number
  note: string
}

export async function getCashFlowStatement(from: Date, to: Date): Promise<CashFlowStatement> {
  const dateRangePaid = { gte: from, lte: to }

  const [receivedPayments, legacyPaidServices, incomeEntries, vehicleExpenses, fuelLogs, patrimonialRecords, expenseEntries, tipSettlements] =
    await prisma.$transaction([
      prisma.payment.findMany({ where: { receivedAt: dateRangePaid }, select: { amount: true, kind: true } }),
      prisma.service.findMany({
        where: { ...withoutRecordedReceipts, paidAt: dateRangePaid, reservation: { registrationMode: 'regular', manuallyRegularizedAt: null } },
        select: { total: true },
      }),
      prisma.accountingEntry.findMany({ where: { type: 'income', occurredAt: dateRangePaid }, select: { amount: true } }),
      prisma.vehicleExpense.findMany({ where: { incurredAt: dateRangePaid }, select: { amount: true } }),
      prisma.fuelLog.findMany({ where: { filledAt: dateRangePaid }, select: { cost: true } }),
      prisma.patrimonialRecord.findMany({ where: { completedAt: dateRangePaid, finalCost: { not: null } }, select: { finalCost: true } }),
      prisma.accountingEntry.findMany({ where: { type: 'expense', occurredAt: dateRangePaid }, select: { amount: true } }),
      prisma.tipSettlement.findMany({ where: { settledAt: dateRangePaid }, select: { amount: true } }),
    ])

  const tripCollections = receivedPayments.reduce(
    (sum, payment) => sum + (payment.kind === 'refund' ? -Number(payment.amount) : Number(payment.amount)),
    0,
  ) + sumDecimal(legacyPaidServices.map(service => service.total))
  const tipCollections = 0
  const otherIncome = sumDecimal(incomeEntries.map(e => e.amount))
  const totalIn = tripCollections + tipCollections + otherIncome

  const vehicleExpensesCost = sumDecimal(vehicleExpenses.map(e => e.amount))
  const fuelCost = sumDecimal(fuelLogs.map(f => f.cost))
  const patrimonialCost = sumDecimal(patrimonialRecords.map(p => p.finalCost))
  const generalExpensesCost = sumDecimal(expenseEntries.map(e => e.amount))
  const tipSettlementsCost = sumDecimal(tipSettlements.map(s => s.amount))
  const totalOut = vehicleExpensesCost + fuelCost + patrimonialCost + generalExpensesCost + tipSettlementsCost

  return {
    period: { from: from.toISOString(), to: to.toISOString() },
    operating: {
    in: { tripCollections, tipCollections, otherIncome, total: totalIn },
      out: {
        vehicleExpenses: vehicleExpensesCost,
        fuel: fuelCost,
        patrimonial: patrimonialCost,
        generalExpenses: generalExpensesCost,
        tipSettlements: tipSettlementsCost,
        total: totalOut,
      },
      net: totalIn - totalOut,
    },
    netCashFlow: totalIn - totalOut,
    note: 'Todo el flujo se clasifica como operativo — DIVOC no financia flota ni tiene actividades de inversión/financiamiento modeladas hoy.',
  }
}
