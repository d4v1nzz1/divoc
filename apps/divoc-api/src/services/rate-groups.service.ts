import { prisma, Prisma } from '@divoc/db'
import type { UpdateTariffRatePayload } from '@divoc/shared-types'

async function writeAuditLog(
  action: 'UPDATE',
  resourceId: string,
  userId: string,
  ip: string | null,
  payload?: Prisma.InputJsonValue,
): Promise<void> {
  await prisma.auditLog.create({
    data: {
      action,
      resource: 'tariff_rate',
      resourceId,
      userId,
      ip: ip ?? undefined,
      payload,
    },
  })
}

export async function listRateGroups() {
  return prisma.rateGroup.findMany({
    select: {
      id: true,
      name: true,
      notes: true,
      _count: { select: { clients: true } },
    },
    orderBy: { name: 'asc' },
  })
}

export async function getRateGroup(id: string) {
  const group = await prisma.rateGroup.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      notes: true,
      rates: {
        select: { id: true, vehicleClass: true, serviceType: true, currency: true, amount: true },
        orderBy: [{ vehicleClass: 'asc' }, { serviceType: 'asc' }, { currency: 'asc' }],
      },
    },
  })
  if (!group) throw Object.assign(new Error('Rate group not found'), { statusCode: 404 })
  return group
}

export async function updateTariffRate(
  id: string,
  data: UpdateTariffRatePayload,
  userId: string,
  ip: string | null,
) {
  const existing = await prisma.tariffRate.findUnique({ where: { id }, select: { id: true } })
  if (!existing) throw Object.assign(new Error('Tariff rate not found'), { statusCode: 404 })

  const rate = await prisma.tariffRate.update({
    where: { id },
    data: { amount: new Prisma.Decimal(data.amount) },
    select: { id: true, vehicleClass: true, serviceType: true, currency: true, amount: true },
  })

  await writeAuditLog('UPDATE', id, userId, ip, {
    amount: data.amount,
  } satisfies Prisma.InputJsonObject)

  return rate
}
