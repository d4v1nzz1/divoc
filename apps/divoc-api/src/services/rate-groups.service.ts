import { prisma, Prisma } from '@divoc/db'
import {
  RATE_SERVICE_TYPES,
  RATE_VEHICLE_CLASSES,
  type CreateCorporateRateGroupPayload,
  type SetTariffRatePayload,
  type StandardTariffPreviewCell,
  type UpdateTariffRatePayload,
} from '@divoc/shared-types'

export const STANDARD_RATE_GROUP_KEY = 'STANDARD_PUBLIC'

async function writeAuditLog(
  action: 'CREATE' | 'UPDATE',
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
      systemKey: true,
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
      systemKey: true,
      rates: {
        select: { id: true, vehicleClass: true, serviceType: true, currency: true, amount: true },
        orderBy: [{ vehicleClass: 'asc' }, { serviceType: 'asc' }, { currency: 'asc' }],
      },
    },
  })
  if (!group) throw Object.assign(new Error('Rate group not found'), { statusCode: 404 })
  return group
}

export async function createCorporateRateGroup(
  data: CreateCorporateRateGroupPayload,
  userId: string,
  ip: string | null,
) {
  try {
    const group = await prisma.$transaction(async tx => {
      const created = await tx.rateGroup.create({
        data: {
          name: data.name,
          notes: data.notes || null,
          rates: {
            create: data.rates.map(rate => ({
              vehicleClass: rate.vehicleClass,
              serviceType: rate.serviceType,
              currency: rate.currency,
              amount: new Prisma.Decimal(rate.amount),
            })),
          },
        },
        select: { id: true },
      })

      await tx.auditLog.create({
        data: {
          action: 'CREATE',
          resource: 'rate_group',
          resourceId: created.id,
          userId,
          ip: ip ?? undefined,
          payload: {
            operation: 'create_corporate_rate_group',
            name: data.name,
            currencies: [...new Set(data.rates.map(rate => rate.currency))],
            populatedCellCount: data.rates.length,
          } satisfies Prisma.InputJsonObject,
        },
      })

      return created
    })

    return getRateGroup(group.id)
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw Object.assign(new Error(`Ya existe un tarifario llamado ${data.name}`), { statusCode: 409 })
    }
    throw error
  }
}

export async function previewStandardTariff(): Promise<StandardTariffPreviewCell[]> {
  const sourceRates = await prisma.tariffRate.findMany({
    where: {
      currency: 'MXN',
      rateGroup: {
        systemKey: null,
        clients: { some: { active: true } },
      },
    },
    select: { vehicleClass: true, serviceType: true, amount: true },
  })
  const standard = await prisma.rateGroup.findUnique({
    where: { systemKey: STANDARD_RATE_GROUP_KEY },
    select: { rates: { where: { currency: 'MXN' }, select: { vehicleClass: true, serviceType: true, amount: true } } },
  })
  const current = new Map((standard?.rates ?? []).map(rate => [
    `${rate.vehicleClass}:${rate.serviceType}`,
    rate.amount.toFixed(2),
  ]))

  return RATE_VEHICLE_CLASSES.flatMap(vehicleClass => RATE_SERVICE_TYPES.map(serviceType => {
    const matching = sourceRates.filter(rate => rate.vehicleClass === vehicleClass && rate.serviceType === serviceType)
    if (matching.length === 0) {
      throw Object.assign(new Error(`No hay tarifas fuente para ${vehicleClass}/${serviceType}`), { statusCode: 422 })
    }
    const average = matching
      .reduce((sum, rate) => sum.add(rate.amount), new Prisma.Decimal(0))
      .div(matching.length)
      .toDecimalPlaces(2)
    return {
      vehicleClass,
      serviceType,
      currency: 'MXN' as const,
      sourceCount: matching.length,
      currentAmount: current.get(`${vehicleClass}:${serviceType}`) ?? null,
      calculatedAmount: average.toFixed(2),
    }
  }))
}

export async function recalculateStandardTariff(userId: string, ip: string | null) {
  const cells = await previewStandardTariff()
  const group = await prisma.$transaction(async tx => {
    const standard = await tx.rateGroup.upsert({
      where: { systemKey: STANDARD_RATE_GROUP_KEY },
      update: {
        name: 'Tarifario estándar público general',
        notes: 'Promedio MXN de los tarifarios corporativos activos. Se regenera únicamente por Administración.',
      },
      create: {
        systemKey: STANDARD_RATE_GROUP_KEY,
        name: 'Tarifario estándar público general',
        notes: 'Promedio MXN de los tarifarios corporativos activos. Se regenera únicamente por Administración.',
      },
    })
    for (const cell of cells) {
      await tx.tariffRate.upsert({
        where: {
          rateGroupId_vehicleClass_serviceType_currency: {
            rateGroupId: standard.id,
            vehicleClass: cell.vehicleClass,
            serviceType: cell.serviceType,
            currency: 'MXN',
          },
        },
        update: { amount: new Prisma.Decimal(cell.calculatedAmount) },
        create: {
          rateGroupId: standard.id,
          vehicleClass: cell.vehicleClass,
          serviceType: cell.serviceType,
          currency: 'MXN',
          amount: new Prisma.Decimal(cell.calculatedAmount),
        },
      })
    }
    await tx.auditLog.create({
      data: {
        action: 'UPDATE',
        resource: 'rate_group',
        resourceId: standard.id,
        userId,
        ip: ip ?? undefined,
        payload: {
          operation: 'recalculate_standard_tariff',
          cellCount: cells.length,
          cells,
        } as unknown as Prisma.InputJsonObject,
      },
    })
    return standard
  })
  return { group: await getRateGroup(group.id), cells }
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

export async function setTariffRate(
  rateGroupId: string,
  data: SetTariffRatePayload,
  userId: string,
  ip: string | null,
) {
  const group = await prisma.rateGroup.findUnique({
    where: { id: rateGroupId },
    select: { id: true, systemKey: true },
  })
  if (!group) throw Object.assign(new Error('Rate group not found'), { statusCode: 404 })
  if (group.systemKey !== null) {
    throw Object.assign(new Error('Las celdas N/A sólo se habilitan en tarifarios corporativos'), { statusCode: 422 })
  }

  const key = {
    rateGroupId,
    vehicleClass: data.vehicleClass,
    serviceType: data.serviceType,
    currency: data.currency,
  }
  const existing = await prisma.tariffRate.findUnique({
    where: { rateGroupId_vehicleClass_serviceType_currency: key },
    select: { id: true },
  })
  const rate = await prisma.tariffRate.upsert({
    where: { rateGroupId_vehicleClass_serviceType_currency: key },
    update: { amount: new Prisma.Decimal(data.amount) },
    create: { ...key, amount: new Prisma.Decimal(data.amount) },
    select: { id: true, vehicleClass: true, serviceType: true, currency: true, amount: true },
  })

  await writeAuditLog(existing ? 'UPDATE' : 'CREATE', rate.id, userId, ip, {
    operation: existing ? 'update_tariff_rate' : 'enable_na_tariff_rate',
    rateGroupId,
    vehicleClass: data.vehicleClass,
    serviceType: data.serviceType,
    currency: data.currency,
    amount: data.amount,
  } satisfies Prisma.InputJsonObject)

  return rate
}
