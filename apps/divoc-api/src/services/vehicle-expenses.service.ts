import { prisma, Prisma } from '@divoc/db'
import type {
  CreateVehicleExpensePayload,
  UpdateVehicleExpensePayload,
  VehicleExpenseFilters,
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
      resource: 'vehicle_expense',
      resourceId,
      userId,
      ip: ip ?? undefined,
      payload,
    },
  })
}

const expenseSelect = {
  id: true,
  vehicleId: true,
  vehicle: { select: { id: true, plate: true, brand: true, model: true } },
  patrimonialRecordId: true,
  category: true,
  amount: true,
  incurredAt: true,
  description: true,
  receiptUrl: true,
  recordedById: true,
  recordedBy: { select: { id: true, name: true } },
  createdAt: true,
  updatedAt: true,
} as const

export async function listVehicleExpenses(filters: VehicleExpenseFilters) {
  const where: Prisma.VehicleExpenseWhereInput = {
    ...(filters.vehicleId && { vehicleId: filters.vehicleId }),
    ...(filters.category && { category: filters.category as never }),
    ...(filters.from || filters.to
      ? {
          incurredAt: {
            ...(filters.from && { gte: new Date(filters.from) }),
            ...(filters.to && { lte: new Date(filters.to) }),
          },
        }
      : {}),
  }

  const [total, data] = await prisma.$transaction([
    prisma.vehicleExpense.count({ where }),
    prisma.vehicleExpense.findMany({
      where,
      select: expenseSelect,
      orderBy: { incurredAt: 'desc' },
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

export async function createVehicleExpense(
  data: CreateVehicleExpensePayload,
  userId: string,
  ip: string | null,
) {
  const vehicle = await prisma.vehicle.findUnique({
    where: { id: data.vehicleId },
    select: { id: true },
  })
  if (!vehicle) throw Object.assign(new Error('Vehicle not found'), { statusCode: 404 })

  const expense = await prisma.vehicleExpense.create({
    data: {
      vehicleId: data.vehicleId,
      patrimonialRecordId: data.patrimonialRecordId,
      category: data.category as never,
      amount: new Prisma.Decimal(data.amount),
      incurredAt: new Date(data.incurredAt),
      description: data.description?.trim(),
      receiptUrl: data.receiptUrl,
      recordedById: userId,
    },
    select: expenseSelect,
  })

  await writeAuditLog('CREATE', expense.id, userId, ip, {
    vehicleId: expense.vehicleId,
    category: expense.category,
    amount: data.amount,
  } satisfies Prisma.InputJsonObject)

  return expense
}

export async function updateVehicleExpense(
  id: string,
  data: UpdateVehicleExpensePayload,
  userId: string,
  ip: string | null,
) {
  const existing = await prisma.vehicleExpense.findUnique({ where: { id }, select: { id: true } })
  if (!existing) throw Object.assign(new Error('Vehicle expense not found'), { statusCode: 404 })

  const expense = await prisma.vehicleExpense.update({
    where: { id },
    data: {
      ...(data.patrimonialRecordId !== undefined && { patrimonialRecordId: data.patrimonialRecordId || null }),
      ...(data.category !== undefined && { category: data.category as never }),
      ...(data.amount !== undefined && { amount: new Prisma.Decimal(data.amount) }),
      ...(data.incurredAt !== undefined && { incurredAt: new Date(data.incurredAt) }),
      ...(data.description !== undefined && { description: data.description?.trim() || null }),
      ...(data.receiptUrl !== undefined && { receiptUrl: data.receiptUrl || null }),
    },
    select: expenseSelect,
  })

  await writeAuditLog('UPDATE', id, userId, ip, {
    fields: Object.keys(data),
  } satisfies Prisma.InputJsonObject)

  return expense
}

export async function deleteVehicleExpense(id: string, userId: string, ip: string | null) {
  const existing = await prisma.vehicleExpense.findUnique({ where: { id }, select: { id: true } })
  if (!existing) throw Object.assign(new Error('Vehicle expense not found'), { statusCode: 404 })

  await prisma.vehicleExpense.delete({ where: { id } })
  await writeAuditLog('DELETE', id, userId, ip)
}
