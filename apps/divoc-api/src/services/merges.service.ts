import { prisma, Prisma } from '@divoc/db'
import {
  AVERAGE_SERVICE_DURATION_MIN,
  resolveServiceType,
  resolveVehicleClass,
  type ExecuteMergePayload,
  type MergePairPreview,
  type MergePreviewPayload,
  type MergePreviewView,
} from '@divoc/shared-types'
import { getItinerary } from './itineraries.service'
import { findDriverPatrimonialConflict, findVehiclePatrimonialConflict } from '../lib/resource-availability'

const ELIGIBLE_STATUSES = ['pending', 'confirmed', 'assigned'] as const
const BLOCKING_NOTE_STATUS = 'issued'

const mergeReservationSelect = {
  consolidationId: true, operationOnly: true,
  id: true,
  folio: true,
  itineraryId: true,
  itinerarySequence: true,
  itinerary: { select: { rateGroupId: true } },
  status: true,
  operationalStatus: true,
  clientId: true,
  paymentType: true,
  category: true,
  dispositionHours: true,
  budgetAmount: true,
  foraneoPricing: true,
  foraneoFinalPricing: true,
  waitingHours: true,
  luggage: true,
  passengerId: true,
  passengerName: true,
  passengerPhone: true,
  passengerEmail: true,
  pickup: true,
  pickupLat: true,
  pickupLng: true,
  dropoff: true,
  dropoffLat: true,
  dropoffLng: true,
  scheduledAt: true,
  scheduledEndAt: true,
  driverId: true,
  vehicleId: true,
  mergedIntoId: true,
  mergedAt: true,
  service: { select: { id: true, invoiceId: true } },
  passengerAssignments: {
    select: {
      itineraryPassengerId: true,
      itineraryPassenger: {
        select: { id: true, passengerId: true, name: true, phone: true, email: true, sequence: true },
      },
      pickupStopId: true,
      dropoffStopId: true,
    },
  },
  stops: {
    orderBy: { sequence: 'asc' },
    select: {
      id: true, sequence: true, address: true, lat: true, lng: true,
      plannedAt: true, status: true, arrivedAt: true, completedAt: true,
    },
  },
} as const

type MergeReservation = Prisma.ReservationGetPayload<{ select: typeof mergeReservationSelect }>

function statusError(message: string, statusCode: number): Error & { statusCode: number } {
  return Object.assign(new Error(message), { statusCode })
}

function passengerIdentity(passenger: {
  passengerId: string | null
  name: string
  phone: string | null
  email: string | null
}): string {
  if (passenger.passengerId) return `id:${passenger.passengerId}`
  return `snapshot:${passenger.name.trim().toLocaleLowerCase('es-MX')}|${passenger.phone ?? ''}|${passenger.email ?? ''}`
}

function ensureEligible(reservation: MergeReservation): void {
  if (reservation.consolidationId || reservation.operationOnly) throw statusError('El tramo pertenece a una consolidaci?n', 409)
  if (!ELIGIBLE_STATUSES.includes(reservation.status as typeof ELIGIBLE_STATUSES[number])) {
    throw statusError(`El tramo ${reservation.folio} ya no puede fusionarse`, 409)
  }
  if (reservation.operationalStatus && reservation.operationalStatus !== 'assigned') {
    throw statusError(`El tramo ${reservation.folio} ya inició su operación`, 409)
  }
  if (reservation.service) throw statusError(`El tramo ${reservation.folio} ya tiene cierre financiero`, 409)
}

async function loadItineraryHeader(id: string) {
  const itinerary = await prisma.itinerary.findUnique({
    where: { id },
    select: {
      id: true,
      folio: true,
      mergedIntoId: true,
      directCollectionMode: true,
      reservations: { where: { requestDraft: false, archivedAt: null }, select: { id: true, clientId: true, paymentType: true } },
      serviceNotes: { where: { status: BLOCKING_NOTE_STATUS }, select: { id: true }, take: 1 },
    },
  })
  if (!itinerary) throw statusError('Servicio no encontrado', 404)
  if (itinerary.mergedIntoId) throw statusError(`El servicio ${itinerary.folio} ya fue fusionado`, 409)
  if (itinerary.serviceNotes.length > 0) throw statusError(`El servicio ${itinerary.folio} tiene una Nota emitida`, 409)
  return itinerary
}

async function loadPairReservations(targetId: string, sourceId: string): Promise<{
  target: MergeReservation
  source: MergeReservation
}> {
  if (targetId === sourceId) throw statusError('No puede fusionar un tramo consigo mismo', 400)
  const rows = await prisma.reservation.findMany({
    where: { id: { in: [targetId, sourceId] }, requestDraft: false, archivedAt: null },
    select: mergeReservationSelect,
  })
  const target = rows.find(row => row.id === targetId)
  const source = rows.find(row => row.id === sourceId)
  if (!target || !source) throw statusError('Uno de los tramos no existe', 404)
  ensureEligible(target)
  ensureEligible(source)
  return { target, source }
}

export function calculateMergeOccupancy(
  stops: MergePreviewPayload['pairs'][number]['stops'],
  journeys: Array<{ identity: string; name: string; pickupStopKey: string; dropoffStopKey: string }>,
) {
  const uniqueJourneys = new Map(journeys.map(journey => [journey.identity, journey]))
  let onboard = 0
  let peak = 0
  const stopViews = stops.map(stop => {
    const dropoffs = [...uniqueJourneys.values()].filter(journey => journey.dropoffStopKey === stop.key)
    const pickups = [...uniqueJourneys.values()].filter(journey => journey.pickupStopKey === stop.key)
    onboard -= dropoffs.length
    if (onboard < 0) throw statusError('La ruta intenta bajar pasajeros que aún no han subido', 400)
    onboard += pickups.length
    peak = Math.max(peak, onboard)
    return {
      key: stop.key,
      address: stop.address,
      plannedAt: stop.plannedAt,
      pickups: pickups.map(journey => journey.name),
      dropoffs: dropoffs.map(journey => journey.name),
      onboardAfter: onboard,
    }
  })
  if (onboard !== 0) throw statusError('Todos los pasajeros deben tener un descenso dentro de la ruta', 400)
  return { peak, stopViews, uniqueJourneys: [...uniqueJourneys.values()] }
}

async function previewPair(pair: MergePreviewPayload['pairs'][number]): Promise<MergePairPreview> {
  const { target, source } = await loadPairReservations(pair.targetReservationId, pair.sourceReservationId)
  if (target.clientId !== source.clientId || !target.clientId) {
    throw statusError('Los tramos deben pertenecer al mismo cliente corporativo', 409)
  }
  if (target.paymentType !== source.paymentType) {
    throw statusError('Los tramos deben tener el mismo tipo de pago', 409)
  }

  const assignmentByKey = new Map<string, MergeReservation['passengerAssignments'][number]>()
  for (const reservation of [target, source]) {
    for (const assignment of reservation.passengerAssignments) {
      assignmentByKey.set(`${reservation.id}:${assignment.itineraryPassengerId}`, assignment)
    }
  }
  const resolvedJourneys = pair.journeys.map(journey => {
    const assignment = assignmentByKey.get(`${journey.reservationId}:${journey.itineraryPassengerId}`)
    if (!assignment || ![target.id, source.id].includes(journey.reservationId)) {
      throw statusError('La ruta contiene un pasajero ajeno a los tramos seleccionados', 400)
    }
    return {
      identity: passengerIdentity(assignment.itineraryPassenger),
      name: assignment.itineraryPassenger.name,
      pickupStopKey: journey.pickupStopKey,
      dropoffStopKey: journey.dropoffStopKey,
    }
  })
  const expectedIdentities = new Set(
    [target, source].flatMap(reservation =>
      reservation.passengerAssignments.map(assignment => passengerIdentity(assignment.itineraryPassenger))),
  )
  const { peak, stopViews, uniqueJourneys } = calculateMergeOccupancy(pair.stops, resolvedJourneys)
  if (uniqueJourneys.length !== expectedIdentities.size
    || uniqueJourneys.some(journey => !expectedIdentities.has(journey.identity))) {
    throw statusError('Todos los pasajeros identificados de ambos tramos deben incluirse en la ruta', 400)
  }

  const vehicle = await prisma.vehicle.findUnique({
    where: { id: pair.vehicleId },
    select: {
      id: true, plate: true, capacity: true, status: true,
    },
  })
  if (!vehicle) throw statusError('Unidad no encontrada', 404)
  if (vehicle.capacity < peak) {
    throw statusError(`La unidad ${vehicle.plate} admite ${vehicle.capacity} pasajeros y la ruta requiere ${peak}`, 409)
  }
  if (vehicle.status !== 'available' && vehicle.id !== target.vehicleId) {
    throw statusError(`La unidad ${vehicle.plate} no está disponible`, 409)
  }
  const start = new Date(pair.stops[0]!.plannedAt)
  const end = new Date(pair.stops[pair.stops.length - 1]!.plannedAt)
  const windowStart = new Date(start.getTime() - AVERAGE_SERVICE_DURATION_MIN * 60_000)
  const patrimonialVehicleConflict = await findVehiclePatrimonialConflict(
    vehicle.id, { start: windowStart, end },
  )
  if (patrimonialVehicleConflict) {
    throw statusError(`La unidad ${vehicle.plate} tiene una intervención patrimonial en ese horario`, 409)
  }
  const conflict = await prisma.reservation.findFirst({
    where: {
      id: { notIn: [target.id, source.id] },
      vehicleId: vehicle.id,
      status: { notIn: ['completed', 'cancelled', 'no_show', 'merged'] as never[] },
      scheduledAt: { gte: windowStart, lte: end },
    },
    select: { folio: true },
  })
  if (conflict) throw statusError(`La unidad ${vehicle.plate} tiene conflicto con ${conflict.folio}`, 409)
  if (pair.driverId) {
    const driver = await prisma.driver.findUnique({
      where: { id: pair.driverId },
      select: { id: true, name: true, status: true },
    })
    if (!driver) throw statusError('Chofer no encontrado', 404)
    if (driver.status !== 'available' && driver.id !== target.driverId) {
      throw statusError(`El chofer ${driver.name} no está disponible`, 409)
    }
    const patrimonialDriverConflict = await findDriverPatrimonialConflict(
      driver.id, { start: windowStart, end },
    )
    if (patrimonialDriverConflict) {
      throw statusError(`El chofer ${driver.name} tiene un movimiento patrimonial en ese horario`, 409)
    }
    const driverConflict = await prisma.reservation.findFirst({
      where: {
        id: { notIn: [target.id, source.id] },
        driverId: driver.id,
        status: { notIn: ['completed', 'cancelled', 'no_show', 'merged'] as never[] },
        scheduledAt: { gte: windowStart, lte: end },
      },
      select: { folio: true },
    })
    if (driverConflict) throw statusError(`El chofer ${driver.name} tiene conflicto con ${driverConflict.folio}`, 409)
  }

  let suggestedBudget: Prisma.Decimal | null = null
  const vehicleClass = resolveVehicleClass(vehicle.capacity)
  const category = pair.category ?? target.category
  const serviceType = resolveServiceType(category, target.dispositionHours)
  if (target.itinerary.rateGroupId && vehicleClass && serviceType) {
    const tariff = await prisma.tariffRate.findUnique({
      where: {
        rateGroupId_vehicleClass_serviceType_currency: {
          rateGroupId: target.itinerary.rateGroupId,
          vehicleClass,
          serviceType,
          currency: 'MXN',
        },
      },
      select: { amount: true },
    })
    suggestedBudget = tariff?.amount ?? null
  }
  const originalBudgetTotal = target.budgetAmount != null && source.budgetAmount != null
    ? target.budgetAmount.add(source.budgetAmount)
    : null
  const warnings: string[] = []
  if (target.category !== source.category) warnings.push('Los tramos tienen categorías distintas; revise la categoría resultante.')
  if (target.driverId && source.driverId && target.driverId !== source.driverId) {
    warnings.push('Los tramos tienen choferes distintos; confirme cuál conservar.')
  }

  return {
    targetReservationId: target.id,
    sourceReservationId: source.id,
    targetFolio: target.folio,
    sourceFolio: source.folio,
    passengerCount: uniqueJourneys.length,
    peakOccupancy: peak,
    luggage: target.luggage + source.luggage,
    vehicle: { id: vehicle.id, plate: vehicle.plate, capacity: vehicle.capacity },
    originalBudgetTotal: originalBudgetTotal?.toFixed(2) ?? null,
    suggestedBudget: suggestedBudget?.toFixed(2) ?? originalBudgetTotal?.toFixed(2) ?? null,
    configuredBudget: pair.budgetAmount.toFixed(2),
    stops: stopViews,
    warnings,
  }
}

export async function previewMerge(payload: MergePreviewPayload): Promise<MergePreviewView> {
  if (payload.primaryItineraryId === payload.secondaryItineraryId) {
    throw statusError('Seleccione dos servicios diferentes', 400)
  }
  const [primary, secondary] = await Promise.all([
    loadItineraryHeader(payload.primaryItineraryId),
    loadItineraryHeader(payload.secondaryItineraryId),
  ])
  if ((primary.directCollectionMode ?? 'per_segment') !== (secondary.directCollectionMode ?? 'per_segment')) {
    throw statusError('Los servicios deben tener el mismo esquema de cobro directo para fusionarse', 409)
  }
  const targetIds = payload.pairs.map(pair => pair.targetReservationId)
  const sourceIds = payload.pairs.map(pair => pair.sourceReservationId)
  if (new Set(targetIds).size !== targetIds.length || new Set(sourceIds).size !== sourceIds.length) {
    throw statusError('Cada tramo sólo puede participar una vez en el mismo merge', 400)
  }
  if (payload.kind === 'segment' && (payload.pairs.length !== 1 || payload.unpairedSourceReservationIds.length > 0)) {
    throw statusError('Un merge de tramo debe contener exactamente una pareja', 400)
  }
  const pairs = await Promise.all(payload.pairs.map(previewPair))
  for (const pair of payload.pairs) {
    const reservations = await loadPairReservations(pair.targetReservationId, pair.sourceReservationId)
    if (reservations.target.itineraryId !== primary.id || reservations.source.itineraryId !== secondary.id) {
      throw statusError('Las parejas no corresponden a los servicios principal y secundario', 400)
    }
  }
  const usedSources = new Set(payload.pairs.map(pair => pair.sourceReservationId))
  if (payload.unpairedSourceReservationIds.some(id => usedSources.has(id))) {
    throw statusError('Un tramo secundario no puede estar emparejado y transferido a la vez', 400)
  }
  if (payload.kind === 'service') {
    const accounted = new Set([...sourceIds, ...payload.unpairedSourceReservationIds])
    const secondaryIds = secondary.reservations.map(reservation => reservation.id)
    if (accounted.size !== secondaryIds.length || secondaryIds.some(id => !accounted.has(id))) {
      throw statusError('El merge del servicio debe emparejar o transferir todos sus tramos', 400)
    }
    const unpairedRows = await prisma.reservation.findMany({
      where: { id: { in: payload.unpairedSourceReservationIds }, requestDraft: false, archivedAt: null },
      select: mergeReservationSelect,
    })
    if (unpairedRows.length !== payload.unpairedSourceReservationIds.length
      || unpairedRows.some(row => row.itineraryId !== secondary.id)) {
      throw statusError('La lista de tramos independientes no pertenece al servicio secundario', 400)
    }
    unpairedRows.forEach(ensureEligible)
  }
  const warnings = pairs.flatMap(pair => pair.warnings)
  return {
    valid: true,
    kind: payload.kind,
    primaryItinerary: { id: primary.id, folio: primary.folio },
    secondaryItinerary: { id: secondary.id, folio: secondary.folio },
    pairs,
    unpairedSourceReservationIds: payload.unpairedSourceReservationIds,
    warnings,
  }
}

async function captureSnapshot(primaryId: string, secondaryId: string): Promise<Prisma.InputJsonValue> {
  const itineraries = await prisma.itinerary.findMany({
    where: { id: { in: [primaryId, secondaryId] } },
    select: {
      id: true, mergedIntoId: true, mergedAt: true,
      passengers: {
        orderBy: { sequence: 'asc' },
        select: { id: true, passengerId: true, name: true, phone: true, email: true, sequence: true },
      },
      reservations: { select: mergeReservationSelect },
    },
  })
  return JSON.parse(JSON.stringify({ itineraries })) as Prisma.InputJsonValue
}

export async function executeMerge(payload: ExecuteMergePayload, userId: string, ip: string | null) {
  const existing = await prisma.mergeOperation.findUnique({ where: { idempotencyKey: payload.idempotencyKey } })
  if (existing) return { operationId: existing.id, itinerary: await getItinerary(existing.primaryItineraryId) }
  const preview = await previewMerge(payload)
  const snapshot = await captureSnapshot(payload.primaryItineraryId, payload.secondaryItineraryId)
  const now = new Date()

  const operation = await prisma.$transaction(async tx => {
    const createdOperation = await tx.mergeOperation.create({
      data: {
        idempotencyKey: payload.idempotencyKey,
        kind: payload.kind,
        primaryItineraryId: payload.primaryItineraryId,
        secondaryItineraryId: payload.secondaryItineraryId,
        snapshot,
        createdById: userId,
      },
    })
    let nextPassengerSequence = await tx.itineraryPassenger.count({
      where: { itineraryId: payload.primaryItineraryId },
    })
    const primaryRoster = await tx.itineraryPassenger.findMany({
      where: { itineraryId: payload.primaryItineraryId },
    })
    const rosterByIdentity = new Map(primaryRoster.map(passenger => [passengerIdentity(passenger), passenger]))

    for (const pair of payload.pairs) {
      const [target, source] = await Promise.all([
        tx.reservation.findUniqueOrThrow({ where: { id: pair.targetReservationId }, select: mergeReservationSelect }),
        tx.reservation.findUniqueOrThrow({ where: { id: pair.sourceReservationId }, select: mergeReservationSelect }),
      ])
      const assignmentByKey = new Map<string, typeof target.passengerAssignments[number]>()
      for (const reservation of [target, source]) {
        for (const assignment of reservation.passengerAssignments) {
          assignmentByKey.set(`${reservation.id}:${assignment.itineraryPassengerId}`, assignment)
        }
      }
      const stopIds = new Map<string, string>()
      await tx.reservationPassenger.deleteMany({ where: { reservationId: target.id } })
      await tx.reservationStop.deleteMany({ where: { reservationId: target.id } })
      for (const [index, stop] of pair.stops.entries()) {
        const createdStop = await tx.reservationStop.create({
          data: {
            reservationId: target.id,
            sequence: index + 1,
            address: stop.address,
            lat: stop.lat,
            lng: stop.lng,
            plannedAt: new Date(stop.plannedAt),
          },
        })
        stopIds.set(stop.key, createdStop.id)
      }
      const uniqueAssignments = new Map<string, {
        passenger: typeof target.passengerAssignments[number]['itineraryPassenger']
        pickupStopKey: string
        dropoffStopKey: string
      }>()
      for (const journey of pair.journeys) {
        const assignment = assignmentByKey.get(`${journey.reservationId}:${journey.itineraryPassengerId}`)!
        uniqueAssignments.set(passengerIdentity(assignment.itineraryPassenger), {
          passenger: assignment.itineraryPassenger,
          pickupStopKey: journey.pickupStopKey,
          dropoffStopKey: journey.dropoffStopKey,
        })
      }
      const targetAssignmentRows: Array<{
        itineraryPassengerId: string
        pickupStopId: string
        dropoffStopId: string
      }> = []
      for (const [identity, journey] of uniqueAssignments) {
        let primaryPassenger = rosterByIdentity.get(identity)
        if (!primaryPassenger) {
          nextPassengerSequence += 1
          primaryPassenger = await tx.itineraryPassenger.create({
            data: {
              itineraryId: payload.primaryItineraryId,
              passengerId: journey.passenger.passengerId,
              name: journey.passenger.name,
              phone: journey.passenger.phone,
              email: journey.passenger.email,
              sequence: nextPassengerSequence,
            },
          })
          rosterByIdentity.set(identity, primaryPassenger)
        }
        targetAssignmentRows.push({
          itineraryPassengerId: primaryPassenger.id,
          pickupStopId: stopIds.get(journey.pickupStopKey)!,
          dropoffStopId: stopIds.get(journey.dropoffStopKey)!,
        })
      }
      await tx.reservationPassenger.createMany({
        data: targetAssignmentRows.map(row => ({ reservationId: target.id, ...row })),
      })
      const firstPassenger = [...uniqueAssignments.values()][0]!.passenger
      const firstStop = pair.stops[0]!
      const lastStop = pair.stops[pair.stops.length - 1]!
      const targetStatus = pair.driverId ? 'assigned' : target.status === 'assigned' ? 'confirmed' : target.status
      await tx.reservation.update({
        where: { id: target.id },
        data: {
          budgetAmount: new Prisma.Decimal(pair.budgetAmount),
          category: pair.category as never,
          foraneoPricing: Prisma.DbNull, foraneoFinalPricing: Prisma.DbNull,
          vehicleId: pair.vehicleId,
          driverId: pair.driverId ?? null,
          status: targetStatus as never,
          operationalStatus: pair.driverId ? 'assigned' : null,
          passengers: targetAssignmentRows.length,
          luggage: target.luggage + source.luggage,
          passengerId: firstPassenger.passengerId,
          passengerName: firstPassenger.name,
          passengerPhone: firstPassenger.phone,
          passengerEmail: firstPassenger.email,
          pickup: firstStop.address,
          pickupLat: firstStop.lat,
          pickupLng: firstStop.lng,
          dropoff: lastStop.address,
          dropoffLat: lastStop.lat,
          dropoffLng: lastStop.lng,
          scheduledAt: new Date(firstStop.plannedAt),
          scheduledEndAt: new Date(lastStop.plannedAt),
        },
      })
      await tx.reservation.update({
        where: { id: source.id },
        data: { status: 'merged', operationalStatus: null, mergedIntoId: target.id, mergedAt: now },
      })
      await tx.reservationMerge.create({
        data: {
          operationId: createdOperation.id,
          targetReservationId: target.id,
          sourceReservationId: source.id,
          resultingBudget: new Prisma.Decimal(pair.budgetAmount),
          snapshot: { targetFolio: target.folio, sourceFolio: source.folio },
        },
      })
      for (const reservation of [target, source]) {
        await tx.reservationEvent.create({
          data: {
            reservationId: reservation.id,
            type: payload.kind === 'service' ? 'service_merged' : 'segment_merged',
            source: 'ops',
            actorUserId: userId,
            newValue: target.folio,
            metadata: { operationId: createdOperation.id, targetReservationId: target.id, sourceReservationId: source.id },
          },
        })
        await tx.auditLog.create({
          data: {
            action: 'UPDATE', resource: 'reservation', resourceId: reservation.id,
            userId, ip: ip ?? undefined,
            payload: { mergeOperationId: createdOperation.id, mergedIntoId: reservation.id === source.id ? target.id : null },
          },
        })
      }
    }

    for (const reservationId of payload.unpairedSourceReservationIds) {
      const source = await tx.reservation.findUniqueOrThrow({
        where: { id: reservationId },
        select: { itineraryId: true, passengerAssignments: { include: { itineraryPassenger: true } } },
      })
      if (source.itineraryId !== payload.secondaryItineraryId) throw statusError('Tramo independiente inválido', 400)
      for (const assignment of source.passengerAssignments) {
        const identity = passengerIdentity(assignment.itineraryPassenger)
        let primaryPassenger = rosterByIdentity.get(identity)
        if (!primaryPassenger) {
          nextPassengerSequence += 1
          primaryPassenger = await tx.itineraryPassenger.create({
            data: {
              itineraryId: payload.primaryItineraryId,
              passengerId: assignment.itineraryPassenger.passengerId,
              name: assignment.itineraryPassenger.name,
              phone: assignment.itineraryPassenger.phone,
              email: assignment.itineraryPassenger.email,
              sequence: nextPassengerSequence,
            },
          })
          rosterByIdentity.set(identity, primaryPassenger)
        }
        await tx.reservationPassenger.update({
          where: {
            reservationId_itineraryPassengerId: {
              reservationId,
              itineraryPassengerId: assignment.itineraryPassengerId,
            },
          },
          data: { itineraryPassengerId: primaryPassenger.id },
        })
      }
      await tx.reservation.update({
        where: { id: reservationId },
        data: { itineraryId: payload.primaryItineraryId, itinerarySequence: 1000 + nextPassengerSequence },
      })
    }

    const activePrimary = await tx.reservation.findMany({
      where: { itineraryId: payload.primaryItineraryId, status: { not: 'merged' } },
      orderBy: [{ scheduledAt: 'asc' }, { folio: 'asc' }],
      select: { id: true },
    })
    for (const [index, reservation] of activePrimary.entries()) {
      await tx.reservation.update({ where: { id: reservation.id }, data: { itinerarySequence: 2000 + index } })
    }
    for (const [index, reservation] of activePrimary.entries()) {
      await tx.reservation.update({ where: { id: reservation.id }, data: { itinerarySequence: index + 1 } })
    }
    if (payload.kind === 'service') {
      await tx.itinerary.update({
        where: { id: payload.secondaryItineraryId },
        data: { mergedIntoId: payload.primaryItineraryId, mergedAt: now },
      })
    }
    return createdOperation
  })

  return { operationId: operation.id, preview, itinerary: await getItinerary(payload.primaryItineraryId) }
}

interface SnapshotPassenger {
  id: string
  passengerId: string | null
  name: string
  phone: string | null
  email: string | null
  sequence: number
}

interface SnapshotReservation {
  id: string
  itineraryId: string
  itinerarySequence: number
  status: string
  operationalStatus: string | null
  foraneoPricing?: Prisma.InputJsonValue | null
  foraneoFinalPricing?: Prisma.InputJsonValue | null
  budgetAmount: string | null
  category: string | null
  luggage: number
  passengerId: string | null
  passengerName: string
  passengerPhone: string | null
  passengerEmail: string | null
  pickup: string
  pickupLat: string | null
  pickupLng: string | null
  dropoff: string
  dropoffLat: string | null
  dropoffLng: string | null
  scheduledAt: string
  scheduledEndAt: string | null
  driverId: string | null
  vehicleId: string | null
  mergedIntoId?: string | null
  mergedAt?: string | null
  passengerAssignments: Array<{
    itineraryPassengerId: string
    pickupStopId: string | null
    dropoffStopId: string | null
  }>
  stops: Array<{
    id: string
    sequence: number
    address: string
    lat: string | null
    lng: string | null
    plannedAt: string
    status: string
    arrivedAt: string | null
    completedAt: string | null
  }>
}

interface MergeSnapshot {
  itineraries: Array<{
    id: string
    mergedIntoId: string | null
    mergedAt: string | null
    passengers: SnapshotPassenger[]
    reservations: SnapshotReservation[]
  }>
}

export async function reverseMerge(operationId: string, userId: string, ip: string | null) {
  const operation = await prisma.mergeOperation.findUnique({
    where: { id: operationId },
    include: {
      reservations: { include: { targetReservation: { select: { status: true, operationalStatus: true, service: true } } } },
    },
  })
  if (!operation) throw statusError('Merge no encontrado', 404)
  if (operation.status !== 'active') throw statusError('Este merge ya fue revertido', 409)
  const newer = await prisma.mergeOperation.findFirst({
    where: { primaryItineraryId: operation.primaryItineraryId, status: 'active', createdAt: { gt: operation.createdAt } },
  })
  if (newer) throw statusError('Debe deshacer primero el merge más reciente', 409)
  if (operation.reservations.some(row => row.targetReservation.service
    || !ELIGIBLE_STATUSES.includes(row.targetReservation.status as typeof ELIGIBLE_STATUSES[number])
    || (row.targetReservation.operationalStatus && row.targetReservation.operationalStatus !== 'assigned'))) {
    throw statusError('El traslado resultante ya inició o tiene cierre financiero', 409)
  }
  const snapshot = operation.snapshot as unknown as MergeSnapshot
  const now = new Date()

  await prisma.$transaction(async tx => {
    const reservations = snapshot.itineraries.flatMap(itinerary => itinerary.reservations)
    const reservationIds = reservations.map(reservation => reservation.id)
    await tx.reservationPassenger.deleteMany({ where: { reservationId: { in: reservationIds } } })
    await tx.reservationStop.deleteMany({ where: { reservationId: { in: reservationIds } } })
    for (const [index, reservation] of reservations.entries()) {
      await tx.reservation.update({
        where: { id: reservation.id },
        data: { itinerarySequence: 5000 + index },
      })
    }
    for (const itinerary of snapshot.itineraries) {
      const originalPassengerIds = itinerary.passengers.map(passenger => passenger.id)
      await tx.itineraryPassenger.deleteMany({
        where: { itineraryId: itinerary.id, id: { notIn: originalPassengerIds } },
      })
      await tx.itinerary.update({
        where: { id: itinerary.id },
        data: {
          mergedIntoId: itinerary.mergedIntoId,
          mergedAt: itinerary.mergedAt ? new Date(itinerary.mergedAt) : null,
        },
      })
      for (const reservation of itinerary.reservations) {
        await tx.reservation.update({
          where: { id: reservation.id },
          data: {
            itineraryId: reservation.itineraryId,
            itinerarySequence: reservation.itinerarySequence,
            status: reservation.status as never,
            operationalStatus: reservation.operationalStatus as never,
            budgetAmount: reservation.budgetAmount,
            foraneoPricing: reservation.foraneoPricing ?? Prisma.DbNull,
            foraneoFinalPricing: reservation.foraneoFinalPricing ?? Prisma.DbNull,
            category: reservation.category as never,
            luggage: reservation.luggage,
            passengerId: reservation.passengerId,
            passengerName: reservation.passengerName,
            passengerPhone: reservation.passengerPhone,
            passengerEmail: reservation.passengerEmail,
            pickup: reservation.pickup,
            pickupLat: reservation.pickupLat,
            pickupLng: reservation.pickupLng,
            dropoff: reservation.dropoff,
            dropoffLat: reservation.dropoffLat,
            dropoffLng: reservation.dropoffLng,
            scheduledAt: new Date(reservation.scheduledAt),
            scheduledEndAt: reservation.scheduledEndAt ? new Date(reservation.scheduledEndAt) : null,
            driverId: reservation.driverId,
            vehicleId: reservation.vehicleId,
            mergedIntoId: reservation.mergedIntoId ?? null,
            mergedAt: reservation.mergedAt ? new Date(reservation.mergedAt) : null,
          },
        })
        for (const stop of reservation.stops) {
          await tx.reservationStop.create({
            data: {
              id: stop.id,
              reservationId: reservation.id,
              sequence: stop.sequence,
              address: stop.address,
              lat: stop.lat,
              lng: stop.lng,
              plannedAt: new Date(stop.plannedAt),
              status: stop.status as never,
              arrivedAt: stop.arrivedAt ? new Date(stop.arrivedAt) : null,
              completedAt: stop.completedAt ? new Date(stop.completedAt) : null,
            },
          })
        }
        await tx.reservationPassenger.createMany({
          data: reservation.passengerAssignments.map(assignment => ({
            reservationId: reservation.id,
            itineraryPassengerId: assignment.itineraryPassengerId,
            pickupStopId: assignment.pickupStopId,
            dropoffStopId: assignment.dropoffStopId,
          })),
        })
        await tx.reservationEvent.create({
          data: {
            reservationId: reservation.id,
            type: 'merge_reversed',
            source: 'ops',
            actorUserId: userId,
            newValue: operation.id,
          },
        })
        await tx.auditLog.create({
          data: {
            action: 'UPDATE', resource: 'reservation', resourceId: reservation.id,
            userId, ip: ip ?? undefined, payload: { reversedMergeOperationId: operation.id },
          },
        })
      }
    }
    await tx.mergeOperation.update({
      where: { id: operation.id },
      data: { status: 'reversed', reversedAt: now, reversedById: userId },
    })
  })
  return { operationId, itinerary: await getItinerary(operation.primaryItineraryId) }
}

export async function listMergeCandidates(itineraryId: string) {
  const source = await loadItineraryHeader(itineraryId)
  const anchor = source.reservations.find(reservation => reservation.clientId)
  if (!anchor) return []
  const rows = await prisma.itinerary.findMany({
    where: {
      id: { not: itineraryId },
      mergedIntoId: null,
      reservations: {
        some: {
          clientId: anchor.clientId,
          paymentType: anchor.paymentType,
          status: { in: [...ELIGIBLE_STATUSES] as never[] },
        },
      },
      serviceNotes: { none: { status: BLOCKING_NOTE_STATUS } },
    },
    select: {
      id: true,
      folio: true,
      reservations: {
        where: { status: { in: [...ELIGIBLE_STATUSES] as never[] } },
        orderBy: { scheduledAt: 'asc' },
        select: {
          id: true, folio: true, scheduledAt: true, pickup: true, dropoff: true,
          budgetAmount: true, passengers: true, luggage: true, category: true,
          driverId: true, vehicleId: true,
          passengerAssignments: {
            select: {
              itineraryPassenger: { select: { id: true, name: true } },
              pickupStopId: true, dropoffStopId: true,
            },
          },
          stops: { orderBy: { sequence: 'asc' }, select: { id: true, address: true, plannedAt: true, lat: true, lng: true } },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
    take: 20,
  })
  return rows.map(row => ({
    ...row,
    reservations: row.reservations.map(reservation => ({
      ...reservation,
      scheduledAt: reservation.scheduledAt.toISOString(),
      budgetAmount: reservation.budgetAmount?.toFixed(2) ?? null,
      stops: reservation.stops.map(stop => ({ ...stop, plannedAt: stop.plannedAt.toISOString() })),
    })),
  }))
}
