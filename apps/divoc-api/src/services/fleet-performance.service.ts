import { prisma, Prisma } from '@divoc/db'
import type {
  CreateFleetPerformanceEntryPayload,
  FleetPerformanceFilters,
} from '@divoc/shared-types'
import { businessDateKey, businessDateTimeToInstant } from '@divoc/shared-types'

const entrySelect = {
  id: true,
  vehicleId: true,
  driverId: true,
  driver: { select: { id: true, name: true } },
  liters: true,
  cost: true,
  odometer: true,
  filledAt: true,
  fuelLevelEighths: true,
  requestedAmount: true,
  previousOdometerKm: true,
  distanceKm: true,
  pricePerLiter: true,
  efficiencyKmL: true,
  estimatedKm: true,
  actualOperationalKm: true,
  varianceKm: true,
  status: true,
  justification: true,
  isInitialEntry: true,
  createdAt: true,
  createdBy: { select: { id: true, name: true } },
  services: {
    select: {
      reservation: {
        select: {
          id: true,
          folio: true,
          scheduledAt: true,
          status: true,
          pickup: true,
          dropoff: true,
          service: { select: { id: true, startOdometer: true, endOdometer: true } },
        },
      },
    },
  },
} satisfies Prisma.FuelLogSelect

type SelectedEntry = Prisma.FuelLogGetPayload<{ select: typeof entrySelect }>

export interface PerformanceMetrics {
  distanceKm: number
  pricePerLiter: Prisma.Decimal
  efficiencyKmL: Prisma.Decimal
  varianceKm: Prisma.Decimal | null
}

export function calculatePerformanceMetrics(input: {
  previousOdometerKm: number
  currentOdometerKm: number
  loadedAmount: Prisma.Decimal
  litersLoaded: Prisma.Decimal
  estimatedKm: Prisma.Decimal | null
  actualOperationalKm: Prisma.Decimal | null
}): PerformanceMetrics {
  if (input.currentOdometerKm < input.previousOdometerKm) {
    throw Object.assign(new Error('El odómetro actual no puede ser menor que el anterior'), { statusCode: 422 })
  }
  if (!input.loadedAmount.greaterThan(0)) {
    throw Object.assign(new Error('El monto cargado debe ser mayor que cero'), { statusCode: 422 })
  }
  if (!input.litersLoaded.greaterThan(0)) {
    throw Object.assign(new Error('Los litros cargados deben ser mayores que cero'), { statusCode: 422 })
  }

  const distanceKm = input.currentOdometerKm - input.previousOdometerKm
  return {
    distanceKm,
    pricePerLiter: input.loadedAmount.div(input.litersLoaded).toDecimalPlaces(2),
    efficiencyKmL: new Prisma.Decimal(distanceKm).div(input.litersLoaded).toDecimalPlaces(2),
    varianceKm: input.estimatedKm !== null && input.actualOperationalKm !== null
      ? input.actualOperationalKm.sub(input.estimatedKm).toDecimalPlaces(2)
      : null,
  }
}

function serializeEntry(entry: SelectedEntry) {
  return {
    ...entry,
    services: entry.services.map(link => ({
      id: link.reservation.id,
      folio: link.reservation.folio,
      scheduledAt: link.reservation.scheduledAt,
      status: link.reservation.status,
      pickup: link.reservation.pickup,
      dropoff: link.reservation.dropoff,
      financialServiceId: link.reservation.service?.id ?? null,
    })),
    evidence: [],
  }
}

function sameReplay(
  entry: SelectedEntry,
  vehicleId: string,
  data: CreateFleetPerformanceEntryPayload,
): boolean {
  const serviceIds = entry.services.map(link => link.reservation.id).sort()
  return entry.vehicleId === vehicleId
    && entry.driverId === data.driverId
    && entry.filledAt.getTime() === new Date(data.occurredAt).getTime()
    && entry.fuelLevelEighths === data.fuelLevelEighths
    && (data.requestedAmount === undefined
      ? entry.requestedAmount === null
      : entry.requestedAmount?.equals(new Prisma.Decimal(data.requestedAmount)) === true)
    && entry.cost.equals(new Prisma.Decimal(data.loadedAmount))
    && entry.liters.equals(new Prisma.Decimal(data.litersLoaded))
    && entry.previousOdometerKm === data.previousOdometerKm
    && entry.odometer === data.currentOdometerKm
    && (entry.justification ?? null) === (data.justification ?? null)
    && JSON.stringify(serviceIds) === JSON.stringify([...data.serviceIds].sort())
}

async function replayForKey(idempotencyKey: string) {
  return prisma.fuelLog.findUnique({ where: { idempotencyKey }, select: entrySelect })
}

export async function getPerformanceContext(vehicleId: string, occurredAtValue: string) {
  const occurredAt = new Date(occurredAtValue)
  const vehicle = await prisma.vehicle.findUnique({
    where: { id: vehicleId },
    select: { id: true, currentOdometerKm: true },
  })
  if (!vehicle) throw Object.assign(new Error('Unidad no encontrada'), { statusCode: 404 })

  const latestReading = await prisma.fuelLog.findFirst({
    where: { vehicleId, odometer: { not: null }, filledAt: { lte: occurredAt } },
    orderBy: [{ filledAt: 'desc' }, { createdAt: 'desc' }],
    select: { odometer: true, filledAt: true },
  })
  const occurredDateKey = businessDateKey(occurredAt)
  const intervalStart = latestReading?.filledAt
    ?? businessDateTimeToInstant(`${occurredDateKey.slice(0, 8)}01`, '00:00')
  const [drivers, services] = await Promise.all([
    prisma.driver.findMany({
      where: { status: { not: 'inactive' } },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, status: true },
    }),
    prisma.reservation.findMany({
      where: {
        vehicleId,
        requestDraft: false,
        consolidationId: null,
        status: { notIn: ['cancelled', 'no_show', 'merged'] },
        scheduledAt: { gte: intervalStart, lte: occurredAt },
      },
      orderBy: { scheduledAt: 'desc' },
      take: 100,
      select: {
        id: true,
        folio: true,
        scheduledAt: true,
        status: true,
        pickup: true,
        dropoff: true,
        service: { select: { id: true, startOdometer: true, endOdometer: true } },
      },
    }),
  ])

  return {
    previousOdometerKm: vehicle.currentOdometerKm ?? latestReading?.odometer ?? null,
    previousReadingAt: latestReading?.filledAt ?? null,
    isInitialEntry: latestReading === null,
    drivers,
    services: services.map(service => ({
      ...service,
      actualKm: service.service?.startOdometer !== null
        && service.service?.startOdometer !== undefined
        && service.service.endOdometer !== null
        && service.service.endOdometer !== undefined
        ? service.service.endOdometer - service.service.startOdometer
        : null,
    })),
  }
}

export async function createPerformanceEntry(
  vehicleId: string,
  data: CreateFleetPerformanceEntryPayload,
  userId: string,
  ip: string | null,
) {
  const existingReplay = await replayForKey(data.idempotencyKey)
  if (existingReplay) {
    if (!sameReplay(existingReplay, vehicleId, data)) {
      throw Object.assign(new Error('La clave de reintento ya fue utilizada para otro movimiento'), { statusCode: 409 })
    }
    return serializeEntry(existingReplay)
  }

  try {
    const created = await prisma.$transaction(async tx => {
      const replay = await tx.fuelLog.findUnique({ where: { idempotencyKey: data.idempotencyKey }, select: entrySelect })
      if (replay) {
        if (!sameReplay(replay, vehicleId, data)) {
          throw Object.assign(new Error('La clave de reintento ya fue utilizada para otro movimiento'), { statusCode: 409 })
        }
        return replay
      }

      const vehicle = await tx.vehicle.findUnique({
        where: { id: vehicleId },
        select: { id: true, currentOdometerKm: true },
      })
      if (!vehicle) throw Object.assign(new Error('Unidad no encontrada'), { statusCode: 404 })

      const latestReading = await tx.fuelLog.findFirst({
        where: { vehicleId, odometer: { not: null } },
        orderBy: [{ filledAt: 'desc' }, { createdAt: 'desc' }],
        select: { odometer: true, filledAt: true },
      })
      const occurredAt = new Date(data.occurredAt)
      if (latestReading && occurredAt < latestReading.filledAt) {
        throw Object.assign(new Error('La fecha del movimiento no puede ser anterior a la última lectura'), { statusCode: 409 })
      }
      const authoritativePrevious = vehicle.currentOdometerKm ?? latestReading?.odometer ?? null
      if (authoritativePrevious === null) {
        throw Object.assign(new Error('La unidad no tiene un odómetro vigente; regístrelo primero en sus datos'), { statusCode: 422 })
      }
      if (authoritativePrevious !== data.previousOdometerKm) {
        throw Object.assign(new Error('El odómetro anterior cambió. Actualice los datos antes de guardar'), { statusCode: 409 })
      }

      const driver = await tx.driver.findFirst({
        where: { id: data.driverId, status: { not: 'inactive' } },
        select: { id: true },
      })
      if (!driver) throw Object.assign(new Error('El chofer no existe o está inactivo'), { statusCode: 422 })

      const services = data.serviceIds.length > 0
        ? await tx.reservation.findMany({
            where: { id: { in: data.serviceIds } },
            select: {
              id: true,
              vehicleId: true,
              requestDraft: true,
              status: true,
              scheduledAt: true,
              service: { select: { startOdometer: true, endOdometer: true } },
            },
          })
        : []
      const occurredDateKey = businessDateKey(occurredAt)
      const compatibleFrom = latestReading?.filledAt
        ?? businessDateTimeToInstant(`${occurredDateKey.slice(0, 8)}01`, '00:00')
      if (services.length !== data.serviceIds.length
        || services.some(service => service.vehicleId !== vehicleId
          || service.requestDraft
          || ['cancelled', 'no_show', 'merged'].includes(service.status)
          || service.scheduledAt < compatibleFrom
          || service.scheduledAt > occurredAt)) {
        throw Object.assign(new Error('Uno o más servicios no son compatibles con la unidad'), { statusCode: 422 })
      }

      const actualOperationalKm = services.length > 0 && services.every(service => (
        service.service?.startOdometer !== null
        && service.service?.startOdometer !== undefined
        && service.service.endOdometer !== null
        && service.service.endOdometer !== undefined
        && service.service.endOdometer >= service.service.startOdometer
      ))
        ? services.reduce((total, service) => total.add(
            (service.service?.endOdometer ?? 0) - (service.service?.startOdometer ?? 0),
          ), new Prisma.Decimal(0)).toDecimalPlaces(2)
        : null

      // Planned distance is not persisted by the current routing model. Keep it
      // null instead of converting a transient Google route into authoritative data.
      const estimatedKm: Prisma.Decimal | null = null
      const loadedAmount = new Prisma.Decimal(data.loadedAmount).toDecimalPlaces(2)
      const litersLoaded = new Prisma.Decimal(data.litersLoaded).toDecimalPlaces(2)
      const metrics = calculatePerformanceMetrics({
        previousOdometerKm: data.previousOdometerKm,
        currentOdometerKm: data.currentOdometerKm,
        loadedAmount,
        litersLoaded,
        estimatedKm,
        actualOperationalKm,
      })
      const isInitialEntry = latestReading === null

      const entry = await tx.fuelLog.create({
        data: {
          vehicleId,
          driverId: data.driverId,
          liters: litersLoaded,
          cost: loadedAmount,
          odometer: data.currentOdometerKm,
          filledAt: occurredAt,
          fuelLevelEighths: data.fuelLevelEighths,
          requestedAmount: data.requestedAmount === undefined
            ? null
            : new Prisma.Decimal(data.requestedAmount).toDecimalPlaces(2),
          previousOdometerKm: data.previousOdometerKm,
          distanceKm: metrics.distanceKm,
          pricePerLiter: metrics.pricePerLiter,
          efficiencyKmL: metrics.efficiencyKmL,
          estimatedKm,
          actualOperationalKm,
          varianceKm: metrics.varianceKm,
          status: 'complete',
          justification: data.justification,
          isInitialEntry,
          idempotencyKey: data.idempotencyKey,
          createdById: userId,
          updatedById: userId,
          services: data.serviceIds.length > 0
            ? { create: data.serviceIds.map(reservationId => ({ reservationId })) }
            : undefined,
        },
        select: entrySelect,
      })
      await tx.vehicle.update({
        where: { id: vehicleId },
        data: { currentOdometerKm: data.currentOdometerKm },
      })
      await tx.auditLog.create({
        data: {
          action: 'CREATE',
          resource: 'fleet_performance_entry',
          resourceId: entry.id,
          userId,
          ip: ip ?? undefined,
          payload: {
            vehicleId,
            driverId: data.driverId,
            distanceKm: metrics.distanceKm,
            litersLoaded: litersLoaded.toFixed(2),
            loadedAmount: loadedAmount.toFixed(2),
            serviceIds: data.serviceIds,
          },
        },
      })
      return entry
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
    return serializeEntry(created)
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
      throw Object.assign(new Error('Otra persona actualizó la unidad. Refresque el odómetro e intente de nuevo'), { statusCode: 409 })
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const replay = await replayForKey(data.idempotencyKey)
      if (replay && sameReplay(replay, vehicleId, data)) return serializeEntry(replay)
      throw Object.assign(new Error('La clave de reintento ya fue utilizada para otro movimiento'), { statusCode: 409 })
    }
    throw error
  }
}

function periodWhere(vehicleId: string, filters: FleetPerformanceFilters): Prisma.FuelLogWhereInput {
  return {
    vehicleId,
    filledAt: { gte: new Date(filters.from), lte: new Date(filters.to) },
    ...(filters.status ? { status: filters.status } : {}),
  }
}

export async function listPerformanceEntries(vehicleId: string, filters: FleetPerformanceFilters) {
  const where = periodWhere(vehicleId, filters)
  const [total, entries] = await prisma.$transaction([
    prisma.fuelLog.count({ where }),
    prisma.fuelLog.findMany({
      where,
      select: entrySelect,
      orderBy: [{ filledAt: 'desc' }, { createdAt: 'desc' }],
      skip: (filters.page - 1) * filters.limit,
      take: filters.limit,
    }),
  ])
  return {
    data: entries.map(serializeEntry),
    meta: { page: filters.page, limit: filters.limit, total, totalPages: Math.ceil(total / filters.limit) },
  }
}

export async function getPerformanceSummary(vehicleId: string, filters: FleetPerformanceFilters) {
  const vehicle = await prisma.vehicle.findUnique({
    where: { id: vehicleId },
    select: { id: true, currentOdometerKm: true },
  })
  if (!vehicle) throw Object.assign(new Error('Unidad no encontrada'), { statusCode: 404 })
  const where = periodWhere(vehicleId, filters)
  const completeWhere: Prisma.FuelLogWhereInput = { ...where, status: 'complete' }
  const [allTotals, completeTotals, lastMovement, movementCount] = await prisma.$transaction([
    prisma.fuelLog.aggregate({ where, _sum: { liters: true, cost: true, requestedAmount: true } }),
    prisma.fuelLog.aggregate({ where: completeWhere, _sum: { liters: true, distanceKm: true, varianceKm: true } }),
    prisma.fuelLog.findFirst({ where: { vehicleId }, orderBy: [{ filledAt: 'desc' }, { createdAt: 'desc' }], select: entrySelect }),
    prisma.fuelLog.count({ where }),
  ])
  const distanceKm = completeTotals._sum.distanceKm ?? 0
  const completeLiters = completeTotals._sum.liters ?? new Prisma.Decimal(0)
  const averageEfficiencyKmL = completeLiters.greaterThan(0)
    ? new Prisma.Decimal(distanceKm).div(completeLiters).toDecimalPlaces(2)
    : null
  return {
    currentOdometerKm: vehicle.currentOdometerKm ?? lastMovement?.odometer ?? null,
    lastMovement: lastMovement ? serializeEntry(lastMovement) : null,
    period: {
      movementCount,
      requestedAmount: allTotals._sum.requestedAmount,
      loadedAmount: allTotals._sum.cost ?? new Prisma.Decimal(0),
      litersLoaded: allTotals._sum.liters ?? new Prisma.Decimal(0),
      distanceKm,
      averageEfficiencyKmL,
      varianceKm: completeTotals._sum.varianceKm,
    },
  }
}

export async function getPerformanceAnalytics(vehicleId: string, filters: FleetPerformanceFilters) {
  const where = periodWhere(vehicleId, filters)
  const [entries, fleetTotals] = await prisma.$transaction([
    prisma.fuelLog.findMany({
      where,
      orderBy: { filledAt: 'asc' },
      select: {
        id: true, filledAt: true, efficiencyKmL: true, cost: true, distanceKm: true,
        estimatedKm: true, actualOperationalKm: true, status: true,
      },
      take: 400,
    }),
    prisma.fuelLog.aggregate({
      where: {
        filledAt: { gte: new Date(filters.from), lte: new Date(filters.to) },
        status: 'complete',
      },
      _sum: { liters: true, distanceKm: true },
    }),
  ])
  const fleetLiters = fleetTotals._sum.liters ?? new Prisma.Decimal(0)
  const fleetAverageEfficiencyKmL = fleetLiters.greaterThan(0)
    ? new Prisma.Decimal(fleetTotals._sum.distanceKm ?? 0).div(fleetLiters).toDecimalPlaces(2)
    : null
  return { entries, fleetAverageEfficiencyKmL }
}
