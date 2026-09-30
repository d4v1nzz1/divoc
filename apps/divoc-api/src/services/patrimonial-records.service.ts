import { prisma, Prisma } from '@divoc/db'
import {
  ACTIVE_PATRIMONIAL_STATUSES,
  type CreatePatrimonialRecordPayload,
  type PatrimonialRecordFilters,
  type PatrimonialAvailabilityMode,
  type PatrimonialType,
  type ReleasePatrimonialRecordPayload,
  type UpdatePatrimonialRecordPayload,
} from '@divoc/shared-types'
import { verifyGeocodingSelection } from './geocoding-verification.service'
import {
  findDriverPatrimonialConflict,
  findReservationResourceConflict,
  formatResourceConflictTime,
  type TimeInterval,
} from '../lib/resource-availability'

const activeStatuses = [...ACTIVE_PATRIMONIAL_STATUSES]

const CLEANING_TYPES: readonly PatrimonialType[] = [
  'deep_cleaning', 'cleaning', 'full_wash',
]

// Cleaning-type interventions block the unit as `cleaning`, everything else as
// `maintenance` — keeps the client's requested 6-state vehicle status meaningful
// instead of collapsing every intervention into a single "maintenance" bucket.
function vehicleStatusForPatrimonialType(type: PatrimonialType): 'maintenance' | 'cleaning' {
  return CLEANING_TYPES.includes(type) ? 'cleaning' : 'maintenance'
}

const recordSelect = {
  id: true,
  type: true,
  status: true,
  priority: true,
  availabilityMode: true,
  startedAt: true,
  estimatedEndAt: true,
  completedAt: true,
  destination: true,
  destinationLat: true,
  destinationLng: true,
  destinationPlaceId: true,
  destinationCountryCode: true,
  dropoffDriverId: true,
  dropoffDurationMinutes: true,
  dropoffDriver: { select: { id: true, name: true, status: true } },
  pickupDriverId: true,
  pickupDurationMinutes: true,
  pickupDriver: { select: { id: true, name: true, status: true } },
  provider: true,
  responsible: true,
  estimatedCost: true,
  finalCost: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
  vehicle: {
    select: {
      id: true,
      plate: true,
      econNumber: true,
      brand: true,
      model: true,
      year: true,
      status: true,
    },
  },
} as const

export async function listPatrimonialRecords(filters: PatrimonialRecordFilters) {
  const where: Prisma.PatrimonialRecordWhereInput = {
    ...(filters.status && { status: filters.status as never }),
    ...(filters.type && { type: filters.type as never }),
    ...(filters.vehicleId && { vehicleId: filters.vehicleId }),
    ...(filters.active === true && { status: { in: activeStatuses as never[] } }),
    ...(filters.active === false && { status: { in: ['released', 'cancelled'] } }),
  }

  const [total, data] = await prisma.$transaction([
    prisma.patrimonialRecord.count({ where }),
    prisma.patrimonialRecord.findMany({
      where,
      select: recordSelect,
      orderBy: [{ status: 'asc' }, { startedAt: 'desc' }],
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

export async function createPatrimonialRecord(
  data: CreatePatrimonialRecordPayload,
  userId: string,
  ip: string | null,
) {
  try {
    return await prisma.$transaction(async tx => {
      const now = new Date()
      const historical = data.status === 'released'
      // Historical intake never enters the operational hold/release lifecycle.
      const availabilityMode = historical ? 'scheduled_window' : data.availabilityMode
      const startedAt = availabilityMode === 'immediate_hold' ? now : new Date(data.startedAt)
      const completedAt = historical && data.completedAt ? new Date(data.completedAt) : null
      const estimatedEndAt = historical ? completedAt : data.estimatedEndAt ? new Date(data.estimatedEndAt) : null
      if (historical) {
        if (!completedAt || !Number.isFinite(completedAt.getTime()) || !Number.isFinite(startedAt.getTime())) {
          throw statusError('Capture las fechas reales de ingreso y salida', 422)
        }
        if (completedAt < startedAt) throw statusError('La salida real no puede ser anterior al ingreso', 422)
        if (startedAt > now || completedAt > now) throw statusError('Las fechas reales no pueden estar en el futuro', 422)
      } else {
        validateSchedule(availabilityMode, startedAt, estimatedEndAt, data.pickupDriverId)
      }

      const vehicle = await tx.vehicle.findUnique({
        where: { id: data.vehicleId },
        select: { id: true, status: true },
      })
      if (!vehicle) throw statusError('Vehicle not found', 404)
      if (!historical && (vehicle.status === 'inactive'
        || (availabilityMode === 'immediate_hold' && vehicle.status === 'in_service'))) {
        throw statusError('Vehicle is not eligible for a patrimonial intervention', 409)
      }

      if (!historical) {
        if (!data.dropoffDriverId) throw statusError('Asigne el chofer que llevará la unidad', 422)
        await assertDriverEligible(tx, data.dropoffDriverId, availabilityMode === 'immediate_hold')
        if (data.pickupDriverId) await assertDriverEligible(tx, data.pickupDriverId, false)

        const activeRecord = await tx.patrimonialRecord.findFirst({
          where: {
            vehicleId: data.vehicleId,
            status: { in: activeStatuses as never[] },
          },
          select: { id: true },
        })
        if (activeRecord) throw statusError('Vehicle already has an active patrimonial record', 409)

        await assertPatrimonialResourceAvailability(tx, {
          vehicleId: data.vehicleId,
          availabilityMode: data.availabilityMode,
          startedAt,
          estimatedEndAt,
          dropoffDriverId: data.dropoffDriverId,
          dropoffDurationMinutes: data.dropoffDurationMinutes,
          pickupDriverId: data.pickupDriverId ?? null,
          pickupDurationMinutes: data.pickupDurationMinutes,
        })
      }
      const futureVehicleConflict = !historical && availabilityMode === 'immediate_hold'
        ? await findReservationResourceConflict(
            { vehicleId: data.vehicleId },
            { start: startedAt, end: new Date(startedAt.getTime() + 10 * 365 * 24 * 60 * 60 * 1000) },
            undefined,
            tx,
          )
        : null

      const verifiedDestination = verifyGeocodingSelection({
        label: data.destination,
        lat: data.destinationLat,
        lng: data.destinationLng,
        placeId: data.destinationPlaceId,
        countryCode: data.destinationCountryCode,
        verificationToken: data.destinationVerificationToken,
      })

      const record = await tx.patrimonialRecord.create({
        data: {
          vehicleId: data.vehicleId,
          type: data.type as never,
          status: data.status as never,
          priority: data.priority as never,
          availabilityMode: availabilityMode as never,
          startedAt,
          estimatedEndAt,
          completedAt,
          destination: data.destination.trim(),
          destinationLat: verifiedDestination && data.destinationLat !== null && data.destinationLat !== undefined
            ? new Prisma.Decimal(data.destinationLat)
            : undefined,
          destinationLng: verifiedDestination && data.destinationLng !== null && data.destinationLng !== undefined
            ? new Prisma.Decimal(data.destinationLng)
            : undefined,
          destinationPlaceId: verifiedDestination?.placeId,
          destinationCountryCode: verifiedDestination?.countryCode as never,
          dropoffDriverId: data.dropoffDriverId,
          dropoffDurationMinutes: data.dropoffDurationMinutes,
          pickupDriverId: data.pickupDriverId ?? undefined,
          pickupDurationMinutes: data.pickupDurationMinutes,
          provider: clean(data.provider),
          responsible: clean(data.responsible),
          estimatedCost: data.estimatedCost === undefined
            ? undefined
            : new Prisma.Decimal(data.estimatedCost),
          ...(historical && data.finalCost !== undefined && { finalCost: new Prisma.Decimal(data.finalCost) }),
          notes: clean(data.notes),
        },
        select: recordSelect,
      })

      if (!historical && availabilityMode === 'immediate_hold') {
        await tx.vehicle.update({
          where: { id: data.vehicleId },
          data: { status: vehicleStatusForPatrimonialType(data.type) },
        })
      }
      await tx.auditLog.create({
        data: {
          action: 'CREATE',
          resource: 'patrimonial_record',
          resourceId: record.id,
          userId,
          ip: ip ?? undefined,
          payload: {
            vehicleId: data.vehicleId,
            type: data.type,
            status: data.status,
            availabilityMode,
            ...(historical && {
              registrationMode: 'historical',
              startedAt: startedAt.toISOString(),
              completedAt: completedAt!.toISOString(),
              recordedAt: now.toISOString(),
            }),
            destination: data.destination,
            dropoffDriverId: data.dropoffDriverId,
            pickupDriverId: data.pickupDriverId ?? null,
          },
        },
      })
      if (futureVehicleConflict) {
        await tx.operationalNote.create({
          data: {
            reservationId: futureVehicleConflict.id,
            severity: 'urgent',
            createdById: userId,
            message: `Reasignar la unidad del servicio ${futureVehicleConflict.folio}: fue retirada a Patrimonial (${data.destination.trim()}).`,
          },
        })
      }

      return record
    })
  } catch (error) {
    handleKnownError(error)
  }
}

export async function updatePatrimonialRecord(
  id: string,
  data: UpdatePatrimonialRecordPayload,
  userId: string,
  ip: string | null,
) {
  try {
    return await prisma.$transaction(async tx => {
      const existing = await tx.patrimonialRecord.findUnique({
        where: { id },
        select: {
          id: true, vehicleId: true, status: true, type: true, availabilityMode: true,
          startedAt: true, estimatedEndAt: true, destination: true,
          destinationLat: true, destinationLng: true, destinationPlaceId: true,
          destinationCountryCode: true, dropoffDriverId: true, dropoffDurationMinutes: true,
          pickupDriverId: true, pickupDurationMinutes: true,
        },
      })
      if (!existing) throw statusError('Patrimonial record not found', 404)
      if (existing.status === 'released' || existing.status === 'cancelled') {
        throw statusError('Finalized patrimonial records cannot be modified', 422)
      }

      const completed = data.status === 'released' || data.status === 'cancelled'
      const availabilityMode = (data.availabilityMode ?? existing.availabilityMode) as PatrimonialAvailabilityMode
      const startedAt = availabilityMode === 'immediate_hold' && data.availabilityMode === 'immediate_hold'
        ? new Date()
        : data.startedAt ? new Date(data.startedAt) : existing.startedAt
      const estimatedEndAt = data.estimatedEndAt !== undefined
        ? data.estimatedEndAt ? new Date(data.estimatedEndAt) : null
        : existing.estimatedEndAt
      const dropoffDriverId = data.dropoffDriverId !== undefined ? data.dropoffDriverId : existing.dropoffDriverId
      const pickupDriverId = data.pickupDriverId !== undefined ? data.pickupDriverId : existing.pickupDriverId
      const dropoffDurationMinutes = data.dropoffDurationMinutes ?? existing.dropoffDurationMinutes
      const pickupDurationMinutes = data.pickupDurationMinutes ?? existing.pickupDurationMinutes

      if (data.status === 'ready_for_release' && (!estimatedEndAt || !pickupDriverId)) {
        throw statusError('Programe la recogida y asigne un chofer antes de marcar la unidad como lista', 422)
      }
      if (data.status === 'released') {
        if (!pickupDriverId) throw statusError('Asigne el chofer que recoge la unidad antes de liberarla', 422)
        await assertDriverEligible(tx, pickupDriverId, true)
        const pickupTime = estimatedEndAt ?? new Date()
        const pickupInterval = {
          start: pickupTime,
          end: new Date(pickupTime.getTime() + pickupDurationMinutes * 60_000),
        }
        const reservationConflict = await findReservationResourceConflict(
          { driverId: pickupDriverId }, pickupInterval, undefined, tx,
        )
        if (reservationConflict) {
          throw statusError(`El chofer de recogida tiene conflicto con ${reservationConflict.folio}`, 409)
        }
        const patrimonialConflict = await findDriverPatrimonialConflict(
          pickupDriverId, pickupInterval, id, tx,
        )
        if (patrimonialConflict) {
          throw statusError('El chofer de recogida ya tiene otro movimiento patrimonial en ese horario', 409)
        }
      }

      if (!completed) {
        validateSchedule(availabilityMode, startedAt, estimatedEndAt, pickupDriverId)
        if (!dropoffDriverId) throw statusError('Asigne el chofer que llevará la unidad', 422)
        await assertDriverEligible(tx, dropoffDriverId, false)
        if (pickupDriverId) await assertDriverEligible(tx, pickupDriverId, false)
        await assertPatrimonialResourceAvailability(tx, {
          vehicleId: existing.vehicleId,
          availabilityMode,
          startedAt,
          estimatedEndAt,
          dropoffDriverId,
          dropoffDurationMinutes,
          pickupDriverId,
          pickupDurationMinutes,
          excludeRecordId: id,
        })
      }

      let verifiedDestination: ReturnType<typeof verifyGeocodingSelection> | undefined
      if (data.destination !== undefined) {
        verifiedDestination = verifyGeocodingSelection({
          label: data.destination,
          lat: data.destinationLat,
          lng: data.destinationLng,
          placeId: data.destinationPlaceId,
          countryCode: data.destinationCountryCode,
          verificationToken: data.destinationVerificationToken,
        })
      }
      const record = await tx.patrimonialRecord.update({
        where: { id },
        data: {
          ...(data.type !== undefined && { type: data.type as never }),
          ...(data.status !== undefined && { status: data.status as never }),
          ...(data.priority !== undefined && { priority: data.priority as never }),
          ...(data.availabilityMode !== undefined && { availabilityMode: data.availabilityMode as never }),
          ...((data.startedAt !== undefined || data.availabilityMode === 'immediate_hold') && { startedAt }),
          ...(data.estimatedEndAt !== undefined && {
            estimatedEndAt,
          }),
          ...(data.destination !== undefined && {
            destination: data.destination.trim(),
            destinationLat: data.destination.trim() === existing.destination && !data.destinationVerificationToken
              ? existing.destinationLat
              : verifiedDestination && data.destinationLat != null ? new Prisma.Decimal(data.destinationLat) : null,
            destinationLng: data.destination.trim() === existing.destination && !data.destinationVerificationToken
              ? existing.destinationLng
              : verifiedDestination && data.destinationLng != null ? new Prisma.Decimal(data.destinationLng) : null,
            destinationPlaceId: data.destination.trim() === existing.destination && !data.destinationVerificationToken
              ? existing.destinationPlaceId
              : verifiedDestination?.placeId ?? null,
            destinationCountryCode: (data.destination.trim() === existing.destination && !data.destinationVerificationToken
              ? existing.destinationCountryCode
              : verifiedDestination?.countryCode ?? null) as never,
          }),
          ...(data.dropoffDriverId !== undefined && { dropoffDriverId: data.dropoffDriverId }),
          ...(data.dropoffDurationMinutes !== undefined && { dropoffDurationMinutes: data.dropoffDurationMinutes }),
          ...(data.pickupDriverId !== undefined && { pickupDriverId: data.pickupDriverId }),
          ...(data.pickupDurationMinutes !== undefined && { pickupDurationMinutes: data.pickupDurationMinutes }),
          ...(data.provider !== undefined && { provider: clean(data.provider) }),
          ...(data.responsible !== undefined && { responsible: clean(data.responsible) }),
          ...(data.estimatedCost !== undefined && {
            estimatedCost: data.estimatedCost === null ? null : new Prisma.Decimal(data.estimatedCost),
          }),
          ...(data.finalCost !== undefined && {
            finalCost: data.finalCost === null ? null : new Prisma.Decimal(data.finalCost),
          }),
          ...(data.notes !== undefined && { notes: clean(data.notes) }),
          ...(completed && { completedAt: new Date() }),
        },
        select: recordSelect,
      })

      if (completed) {
        await releaseVehicleIfUnblocked(tx, existing.vehicleId)
      } else if (availabilityMode === 'immediate_hold') {
        await tx.vehicle.update({
          where: { id: existing.vehicleId },
          data: { status: vehicleStatusForPatrimonialType((data.type ?? existing.type) as PatrimonialType) },
        })
      } else {
        await releaseVehicleIfUnblocked(tx, existing.vehicleId)
      }

      await tx.auditLog.create({
        data: {
          action: 'UPDATE',
          resource: 'patrimonial_record',
          resourceId: id,
          userId,
          ip: ip ?? undefined,
          payload: { fields: Object.keys(data), status: data.status },
        },
      })

      return record
    })
  } catch (error) {
    handleKnownError(error)
  }
}

export async function releasePatrimonialRecord(
  id: string,
  data: ReleasePatrimonialRecordPayload,
  userId: string,
  ip: string | null,
) {
  return updatePatrimonialRecord(id, {
    status: 'released',
    estimatedEndAt: new Date().toISOString(),
    finalCost: data.finalCost,
    notes: data.notes,
    pickupDriverId: data.pickupDriverId,
    pickupDurationMinutes: data.pickupDurationMinutes,
  }, userId, ip)
}

async function releaseVehicleIfUnblocked(
  tx: Prisma.TransactionClient,
  vehicleId: string,
): Promise<void> {
  const now = new Date()
  const remaining = await tx.patrimonialRecord.count({
    where: {
      vehicleId,
      status: { in: activeStatuses as never[] },
      startedAt: { lte: now },
      availabilityMode: 'immediate_hold' as never,
    },
  })
  if (remaining === 0) {
    await tx.vehicle.update({
      where: { id: vehicleId },
      data: { status: 'available' },
    })
  }
}

function validateSchedule(
  mode: PatrimonialAvailabilityMode,
  startedAt: Date,
  estimatedEndAt: Date | null,
  pickupDriverId?: string | null,
): void {
  if (estimatedEndAt && estimatedEndAt <= startedAt) {
    throw statusError('La salida debe ser posterior al ingreso', 422)
  }
  if (mode === 'scheduled_window' && !estimatedEndAt) {
    throw statusError('La salida es requerida para una intervención programada', 422)
  }
  if (mode === 'scheduled_window' && !pickupDriverId) {
    throw statusError('Asigne el chofer que recogerá la unidad', 422)
  }
}

async function assertDriverEligible(
  tx: Prisma.TransactionClient,
  driverId: string,
  requiresCurrentAvailability: boolean,
): Promise<void> {
  const driver = await tx.driver.findUnique({
    where: { id: driverId },
    select: { id: true, name: true, status: true, licenseExpiry: true },
  })
  if (!driver) throw statusError('Driver not found', 404)
  if (driver.status === 'inactive' || driver.status === 'vacation'
    || (requiresCurrentAvailability && driver.status !== 'available')) {
    throw statusError(`El chofer ${driver.name} no está disponible`, 409)
  }
  if (driver.licenseExpiry && driver.licenseExpiry < new Date()) {
    throw statusError(`La licencia de ${driver.name} está vencida`, 409)
  }
}

async function assertPatrimonialResourceAvailability(
  tx: Prisma.TransactionClient,
  input: {
    vehicleId: string
    availabilityMode: PatrimonialAvailabilityMode
    startedAt: Date
    estimatedEndAt: Date | null
    dropoffDriverId: string
    dropoffDurationMinutes: number
    pickupDriverId: string | null
    pickupDurationMinutes: number
    excludeRecordId?: string
  },
): Promise<void> {
  const dropoffInterval: TimeInterval = {
    start: input.startedAt,
    end: new Date(input.startedAt.getTime() + input.dropoffDurationMinutes * 60_000),
  }
  const dropoffReservation = await findReservationResourceConflict(
    { driverId: input.dropoffDriverId }, dropoffInterval, undefined, tx,
  )
  if (dropoffReservation) {
    throw statusError(
      `El chofer de entrega tiene conflicto con ${dropoffReservation.folio} (${formatResourceConflictTime(dropoffReservation.scheduledAt)})`,
      409,
    )
  }
  const dropoffPatrimonial = await findDriverPatrimonialConflict(
    input.dropoffDriverId, dropoffInterval, input.excludeRecordId, tx,
  )
  if (dropoffPatrimonial) {
    throw statusError('El chofer de entrega ya tiene otro movimiento patrimonial en ese horario', 409)
  }

  if (input.pickupDriverId && input.estimatedEndAt) {
    const pickupInterval: TimeInterval = {
      start: input.estimatedEndAt,
      end: new Date(input.estimatedEndAt.getTime() + input.pickupDurationMinutes * 60_000),
    }
    if (input.pickupDriverId === input.dropoffDriverId
      && dropoffInterval.start < pickupInterval.end
      && dropoffInterval.end > pickupInterval.start) {
      throw statusError('El mismo chofer no puede atender entrega y recogida al mismo tiempo', 409)
    }
    const pickupReservation = await findReservationResourceConflict(
      { driverId: input.pickupDriverId }, pickupInterval, undefined, tx,
    )
    if (pickupReservation) {
      throw statusError(
        `El chofer de recogida tiene conflicto con ${pickupReservation.folio} (${formatResourceConflictTime(pickupReservation.scheduledAt)})`,
        409,
      )
    }
    const pickupPatrimonial = await findDriverPatrimonialConflict(
      input.pickupDriverId, pickupInterval, input.excludeRecordId, tx,
    )
    if (pickupPatrimonial) {
      throw statusError('El chofer de recogida ya tiene otro movimiento patrimonial en ese horario', 409)
    }
  }

  if (input.availabilityMode === 'scheduled_window' && input.estimatedEndAt) {
    const vehicleReservation = await findReservationResourceConflict(
      { vehicleId: input.vehicleId },
      { start: input.startedAt, end: input.estimatedEndAt },
      undefined,
      tx,
    )
    if (vehicleReservation) {
      throw statusError(
        `La unidad tiene conflicto con ${vehicleReservation.folio} (${formatResourceConflictTime(vehicleReservation.scheduledAt)})`,
        409,
      )
    }
  }
}

function clean(value: string | null | undefined): string | null | undefined {
  if (value === undefined) return undefined
  return value?.trim() || null
}

function statusError(message: string, statusCode: number): Error & { statusCode: number } {
  return Object.assign(new Error(message), { statusCode })
}

function handleKnownError(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    throw statusError('Vehicle already has an active patrimonial record', 409)
  }
  throw error
}
