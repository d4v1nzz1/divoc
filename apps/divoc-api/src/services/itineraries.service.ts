import { readForaneoPricing } from '@divoc/shared-types'
import crypto from 'crypto'
import { prisma, Prisma } from '@divoc/db'
import type {
  ItinerarySegmentView,
  ItineraryView,
  PassengerAllocationView,
  UpdateItineraryManifestPayload,
} from '@divoc/shared-types'
import { businessDateKey } from '@divoc/shared-types'
import { getEstimatedWaitingCost, getTotalWaitingMarksCount } from './waiting-time.service'
import { getLatestNoteForItinerary, listNotesForItinerary } from './service-notes.service'
import { listItineraryBillingAllocations } from './passenger-billing.service'
import { acceptServiceQuoteManually, currentQuoteHasUnpublishedChanges, getLatestQuoteForItinerary, publishServiceQuote } from './service-quotes.service'
import { emitDashboardUpdate, emitToOps } from '../realtime/socket'
import { resolveQuoteContractTerms, resolveQuotePricing } from './quote-pricing.service'

export async function generateItineraryFolio(): Promise<string> {
  const ymd = businessDateKey().replace(/-/g, '')
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase()
  return `ITN-${ymd}-${suffix}`
}

export async function createItinerary(
  tx: Prisma.TransactionClient,
  folio: string,
  createdById: string | null,
  design?: {
    directCollectionMode?: 'per_segment' | 'at_end'
    clientId?: string | null
    customerName?: string | null
    customerEmail?: string | null
    customerPhone?: string | null
    customerCompany?: string | null
    rateGroupId?: string | null
    quoteTermsAddendum?: Prisma.InputJsonValue
  },
): Promise<{ id: string; folio: string }> {
  return tx.itinerary.create({
    data: {
      folio,
      directCollectionMode: design?.directCollectionMode,
      createdById: createdById ?? undefined,
      designStatus: 'in_design',
      clientId: design?.clientId ?? undefined,
      customerName: design?.customerName ?? undefined,
      customerEmail: design?.customerEmail?.toLowerCase() ?? undefined,
      customerPhone: design?.customerPhone ?? undefined,
      customerCompany: design?.customerCompany ?? undefined,
      rateGroupId: design?.rateGroupId ?? undefined,
      quoteTermsAddendum: design?.quoteTermsAddendum,
    },
    select: { id: true, folio: true },
  })
}

const TERMINAL_RESERVATION_STATUSES = ['completed', 'cancelled', 'no_show', 'merged']

const itinerarySegmentSelect = {
  id: true,
  folio: true,
  itinerarySequence: true,
  originalScheduledAt: true, originalScheduleSource: true, actualServiceAt: true,
  scheduledAt: true,
  status: true,
  manuallyRegularizedAt: true,
  operationalStatus: true,
  pickup: true,
  dropoff: true,
  passengers: true,
  luggage: true,
  budgetAmount: true,
  foraneoPricing: true,
  foraneoFinalPricing: true,
  category: true,
  paymentType: true,
  authorizedPaymentMethod: true,
  client: { select: { id: true, rateGroupId: true } },
  driver: { select: { id: true, name: true } },
  vehicle: { select: { id: true, plate: true, capacity: true } },
  service: { select: { fare: true, tip: true, serviceAmount: true, nightAmount: true, vatAmount: true, total: true, paidAt: true } },
  passengerAssignments: {
    orderBy: { itineraryPassenger: { sequence: 'asc' } },
    select: {
      pickupStopId: true,
      dropoffStopId: true,
      itineraryPassenger: {
        select: { id: true, passengerId: true, name: true, phone: true, email: true, sequence: true },
      },
    },
  },
  stops: {
    orderBy: { sequence: 'asc' },
    select: { id: true, sequence: true, address: true, lat: true, lng: true, plannedAt: true, status: true },
  },
  mergedInto: { select: { id: true, folio: true } },
} as const

type ClosedCloseMetadata = { waitingCostAtClose?: string | null }

function splitAmount(amount: Prisma.Decimal | null, count: number): Array<string | null> {
  if (amount == null || count < 1) return Array.from({ length: count }, () => null)
  const cents = Math.round(Number(amount.toString()) * 100)
  const base = Math.floor(cents / count)
  const remainder = cents % count
  return Array.from({ length: count }, (_, index) => ((base + (index < remainder ? 1 : 0)) / 100).toFixed(2))
}

async function buildItineraryView(
  itinerary: {
    id: string
    folio: string
    createdAt: Date
    directCollectionMode?: 'per_segment' | 'at_end'
    designStatus: 'in_design' | 'quote_sent' | 'quote_approved' | 'confirmed'
    clientId: string | null
    customerName: string | null
    customerEmail: string | null
    customerPhone: string | null
    customerCompany: string | null
    quoteTermsAddendum: Prisma.JsonValue | null
    quotePricing: Prisma.JsonValue | null
    commercialDraft?: Prisma.JsonValue | null
    client: { contractType: 'service_included' | 'without_service'; vatRate: 'reduced_8' | 'standard_16' } | null
    rateGroup: { id: string; name: string } | null
    mergedInto?: { id: string; folio: string } | null
  },
  db: Prisma.TransactionClient = prisma,
): Promise<ItineraryView> {
  const rows = await db.reservation.findMany({
    where: { itineraryId: itinerary.id, ...(itinerary.commercialDraft ? { archivedAt: null } : {}) },
    orderBy: { itinerarySequence: 'asc' },
    select: itinerarySegmentSelect,
  })
  const roster = await db.itineraryPassenger.findMany({
    where: { itineraryId: itinerary.id },
    orderBy: { sequence: 'asc' },
    select: { id: true, passengerId: true, name: true, phone: true, email: true, sequence: true },
  })

  const closedIds = rows.filter(r => r.service != null).map(r => r.id)
  const closeEvents = closedIds.length > 0
    ? await db.reservationEvent.findMany({
        where: { reservationId: { in: closedIds }, type: 'financial_closed' },
        orderBy: { createdAt: 'desc' },
        select: { reservationId: true, metadata: true },
      })
    : []
  // Guard against `completeReservation` ever being retried/duplicated for the
  // same tramo — keep only the most recent close event per reservation.
  const closeMetaByReservation = new Map<string, ClosedCloseMetadata>()
  for (const e of closeEvents) {
    if (!closeMetaByReservation.has(e.reservationId)) {
      closeMetaByReservation.set(e.reservationId, (e.metadata ?? {}) as unknown as ClosedCloseMetadata)
    }
  }

  const segments: ItinerarySegmentView[] = await Promise.all(rows.map(async row => {
    const isClosed = row.service != null
    let waitingCost: Prisma.Decimal | null

    if (isClosed) {
      // The tramo's fare may have been hand-edited by ops at close time — the
      // financial_closed event snapshot is the only reliable source of the WT
      // cost that was actually used, not a live recomputation.
      const meta = closeMetaByReservation.get(row.id)
      waitingCost = meta?.waitingCostAtClose != null ? new Prisma.Decimal(meta.waitingCostAtClose) : null
    } else {
      const marks = await getTotalWaitingMarksCount(row.id, db)
      waitingCost = await getEstimatedWaitingCost({
        category: row.category,
        rateGroupId: itinerary.rateGroup?.id ?? row.client?.rateGroupId,
        vehicleCapacity: row.vehicle?.capacity,
        marksCount: marks,
      }, db)
    }

    const finalAmount = isClosed
      ? row.service!.fare
      : row.budgetAmount != null
        ? row.budgetAmount.add(waitingCost ?? new Prisma.Decimal(0))
        : null
    const expectedFare = row.budgetAmount != null
      ? row.budgetAmount.add(waitingCost ?? new Prisma.Decimal(0))
      : null
    const adjustment = isClosed && expectedFare != null
      ? new Prisma.Decimal(Number(row.service!.fare.toString()) - Number(expectedFare.toString()))
      : null

    const assigned = row.passengerAssignments.map(assignment => assignment.itineraryPassenger)
    const budgetShares = splitAmount(row.budgetAmount, assigned.length)
    const finalShares = splitAmount(isClosed ? row.service!.total : null, assigned.length)
    const passengerAllocations: PassengerAllocationView[] = row.passengerAssignments.map((assignment, index) => ({
      itineraryPassengerId: assignment.itineraryPassenger.id,
      name: assignment.itineraryPassenger.name,
      budgetAmount: budgetShares[index] ?? null,
      finalAmount: finalShares[index] ?? null,
      pickupStopId: assignment.pickupStopId,
      dropoffStopId: assignment.dropoffStopId,
    }))
    let onboard = 0
    const stopViews = row.stops.map(stop => {
      const dropoffs = row.passengerAssignments
        .filter(assignment => assignment.dropoffStopId === stop.id)
        .map(assignment => assignment.itineraryPassenger.name)
      const pickups = row.passengerAssignments
        .filter(assignment => assignment.pickupStopId === stop.id)
        .map(assignment => assignment.itineraryPassenger.name)
      onboard -= dropoffs.length
      onboard += pickups.length
      return {
        id: stop.id,
        sequence: stop.sequence,
        address: stop.address,
        lat: stop.lat?.toString() ?? null,
        lng: stop.lng?.toString() ?? null,
        plannedAt: stop.plannedAt.toISOString(),
        status: stop.status,
        pickups,
        dropoffs,
        onboardAfter: onboard,
      }
    })

    return {
      id: row.id,
      folio: row.folio,
      sequence: row.itinerarySequence,
      originalScheduledAt: row.originalScheduledAt.toISOString(),
      originalScheduleSource: row.originalScheduleSource,
      actualServiceAt: row.actualServiceAt?.toISOString() ?? null,
      scheduledAt: row.scheduledAt.toISOString(),
      status: row.status,
      manuallyRegularizedAt: row.manuallyRegularizedAt?.toISOString() ?? null,
      operationalStatus: row.operationalStatus,
      pickup: row.pickup,
      dropoff: row.dropoff,
      passengers: row.passengers,
      luggage: row.luggage,
      category: row.category,
      paymentType: row.paymentType,
      directPaymentMethod: row.paymentType === 'direct' && row.authorizedPaymentMethod !== 'credit'
        ? row.authorizedPaymentMethod
        : null,
      foraneoPricing: readForaneoPricing(row.foraneoPricing),
      foraneoFinalPricing: readForaneoPricing(row.foraneoFinalPricing),
      budgetAmount: row.budgetAmount?.toString() ?? null,
      waitingCost: waitingCost?.toString() ?? null,
      adjustment: adjustment?.toString() ?? null,
      finalAmount: finalAmount?.toString() ?? null,
      isClosed,
      service: row.service ? {
        fare: row.service.fare.toString(),
        tip: row.service.tip.toString(),
        total: row.service.total.toString(),
        paidAt: row.service.paidAt?.toISOString() ?? null,
      } : null,
      manifestComplete: assigned.length > 0 && assigned.length === row.passengers,
      passengerAllocations,
      stops: stopViews,
      mergedInto: row.mergedInto,
      driver: row.driver,
      vehicle: row.vehicle,
    }
  }))

  const closedSegmentCount = segments.filter(s => s.isClosed).length
  const executedSegments = segments.filter(s => s.isClosed)
  const budgetSegments = segments.filter(s => !['cancelled', 'no_show', 'merged'].includes(s.status))
  const hasFullBudget = budgetSegments.length > 0
    && budgetSegments.every(s => s.budgetAmount != null)
  const budgetTotal = hasFullBudget
    ? budgetSegments.reduce((sum, s) => sum.add(s.budgetAmount as string), new Prisma.Decimal(0))
    : null
  const waitingCostTotal = executedSegments.reduce((sum, s) => sum.add(s.waitingCost ?? '0'), new Prisma.Decimal(0))
  const finalAmountAccumulated = segments
    .filter(s => s.isClosed)
    .reduce((sum, s) => sum.add(s.finalAmount ?? '0'), new Prisma.Decimal(0))
  const fareTotal = segments.reduce((sum, s) => sum.add(s.service?.fare ?? '0'), new Prisma.Decimal(0))
  const tipTotal = segments.reduce((sum, s) => sum.add(s.service?.tip ?? '0'), new Prisma.Decimal(0))
  const serviceTotal = rows.reduce((sum, row) => sum.add(row.service?.serviceAmount ?? 0), new Prisma.Decimal(0))
  const nightTotal = rows.reduce((sum, row) => sum.add(row.service?.nightAmount ?? 0), new Prisma.Decimal(0))
  const vatTotal = rows.reduce((sum, row) => sum.add(row.service?.vatAmount ?? 0), new Prisma.Decimal(0))
  const noteTotal = rows.reduce((sum, row) => sum.add(row.service?.total ?? 0), new Prisma.Decimal(0))
  const hasFullAdjustment = executedSegments.length > 0
    && executedSegments.every(s => s.adjustment != null)
  const adjustmentTotal = hasFullAdjustment
    ? executedSegments.reduce((sum, s) => sum.add(s.adjustment ?? '0'), new Prisma.Decimal(0))
    : null

  const nextPending = rows.find(r => !TERMINAL_RESERVATION_STATUSES.includes(r.status))
  const allTerminal = rows.every(r => TERMINAL_RESERVATION_STATUSES.includes(r.status))
  const completedHaveClose = rows.every(r => r.status !== 'completed' || r.service != null)
  const completedRows = rows.filter(r => r.status === 'completed')
  const clientIds = new Set(completedRows.map(r => r.client?.id).filter(Boolean))
  const clientEligible = completedRows.length > 0
    && completedRows.every(r => r.client != null)
    && clientIds.size === 1
  const paymentTypes = new Set(completedRows.map(r => r.paymentType))
  const paymentEligible = paymentTypes.size === 1
  const note = await getLatestNoteForItinerary(itinerary.id, db)
  const notes = await listNotesForItinerary(itinerary.id, db)
  const billingAllocations = await listItineraryBillingAllocations(itinerary.id, db)
  const quote = await getLatestQuoteForItinerary(itinerary.id, db)
  const quoteHasUnpublishedChanges = await currentQuoteHasUnpublishedChanges(itinerary.id, quote, db)
  const activeMergeRow = await db.mergeOperation.findFirst({
    where: { primaryItineraryId: itinerary.id, status: 'active' },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true, kind: true, createdAt: true,
      reservations: {
        select: {
          targetReservation: { select: { status: true, operationalStatus: true, service: { select: { id: true } } } },
        },
      },
    },
  })
  const activeMerge = activeMergeRow ? {
    id: activeMergeRow.id,
    kind: activeMergeRow.kind,
    createdAt: activeMergeRow.createdAt.toISOString(),
    canReverse: activeMergeRow.reservations.every(row =>
      ['pending', 'confirmed', 'assigned'].includes(row.targetReservation.status)
      && (!row.targetReservation.operationalStatus || row.targetReservation.operationalStatus === 'assigned')
      && !row.targetReservation.service),
  } : null
  const manifestLocked = notes.some(item => item.status === 'issued')
  const passengerTotals = roster.map(passenger => {
    const applicable = segments.filter(segment =>
      !['cancelled', 'no_show'].includes(segment.status)
      && segment.passengerAllocations.some(allocation => allocation.itineraryPassengerId === passenger.id))
    const budgetComplete = applicable.length > 0
      && applicable.every(segment => segment.budgetAmount != null)
    const passengerBudget = budgetComplete
      ? applicable.reduce((sum, segment) => {
          const allocation = segment.passengerAllocations.find(item => item.itineraryPassengerId === passenger.id)
          return sum.add(allocation?.budgetAmount ?? '0')
        }, new Prisma.Decimal(0))
      : null
    const finalTotal = segments
      .filter(segment => segment.status === 'completed' && segment.isClosed)
      .reduce((sum, segment) => {
        const allocation = segment.passengerAllocations.find(item => item.itineraryPassengerId === passenger.id)
        return sum.add(allocation?.finalAmount ?? '0')
      }, new Prisma.Decimal(0))
    return {
      itineraryPassengerId: passenger.id,
      name: passenger.name,
      segmentCount: applicable.length,
      budgetTotal: passengerBudget?.toFixed(2) ?? null,
      finalTotal: finalTotal.toFixed(2),
    }
  })
  const eligibleForNote = billingAllocations.some(allocation => Math.abs(Number(allocation.notePending)) >= 0.005)
  const noteBlockReason = billingAllocations.length === 0
    ? (completedHaveClose ? 'Aún no hay tramos ejecutados con cierre financiero' : 'Falta el cierre financiero de los tramos ejecutados')
    : !eligibleForNote
      ? 'Todos los cargos ejecutados ya están documentados'
      : null
  const quoteContractTerms = resolveQuoteContractTerms(itinerary.client)
  const quoteContractTermsIssue: string | null = null

  return {
    id: itinerary.id,
    folio: itinerary.folio,
    designStatus: itinerary.designStatus,
    commercialQuotation: Boolean(itinerary.commercialDraft),
    directCollectionMode: itinerary.directCollectionMode ?? 'per_segment',
    customer: {
      clientId: itinerary.clientId,
      name: itinerary.customerName,
      email: itinerary.customerEmail,
      phone: itinerary.customerPhone,
      company: itinerary.customerCompany,
      rateGroupId: itinerary.rateGroup?.id ?? null,
      rateGroupName: itinerary.rateGroup?.name ?? null,
    },
    quoteTermsAddendum: itinerary.quoteTermsAddendum as ItineraryView['quoteTermsAddendum'],
    createdAt: itinerary.createdAt.toISOString(),
    segmentCount: segments.length,
    isMultiSegment: segments.length > 1,
    closedSegmentCount,
    readyForFinalReceipt: completedRows.length > 0 && allTerminal && completedHaveClose,
    eligibleForNote,
    noteBlockReason,
    note,
    notes,
    billingAllocations,
    quote,
    quoteContractTerms,
    quoteContractTermsIssue,
    quotePricing: budgetTotal == null || rows.some(row => row.category === 'foraneo' && !['cancelled', 'no_show', 'merged'].includes(row.status) && !readForaneoPricing(row.foraneoPricing))
      ? null
      : resolveQuotePricing(
          budgetTotal,
          itinerary.quotePricing,
          quoteContractTerms,
          waitingCostTotal,
          rows.filter(row => !['cancelled', 'no_show', 'merged'].includes(row.status)).map(row => ({
            ...row, registeredWaitingAmount: row.service ? segments.find(segment => segment.id === row.id)?.waitingCost ?? '0.00' : '0.00',
          })),
        ),
    quoteHasUnpublishedChanges,
    manifestLocked,
    manifestComplete: segments.every(segment => segment.manifestComplete),
    passengerManifest: roster,
    passengerTotals,
    mergedInto: itinerary.mergedInto ?? null,
    activeMerge,
    nextPendingSegment: nextPending
      ? {
          id: nextPending.id,
          folio: nextPending.folio,
          scheduledAt: nextPending.scheduledAt.toISOString(),
          sequence: nextPending.itinerarySequence,
        }
      : null,
    totals: {
      budgetTotal: budgetTotal != null ? budgetTotal.toFixed(2) : null,
      waitingCostTotal: waitingCostTotal.toFixed(2),
      adjustmentTotal: adjustmentTotal?.toFixed(2) ?? null,
      fareTotal: fareTotal.toFixed(2),
      tipTotal: tipTotal.toFixed(2),
      serviceTotal: serviceTotal.toFixed(2),
      nightTotal: nightTotal.toFixed(2),
      vatTotal: vatTotal.toFixed(2),
      noteTotal: noteTotal.toFixed(2),
      finalAmountAccumulated: finalAmountAccumulated.toFixed(2),
    },
    segments,
  }
}

export async function updateItineraryManifest(
  itineraryId: string,
  payload: UpdateItineraryManifestPayload,
  userId: string,
  ip: string | null,
): Promise<ItineraryView> {
  const itinerary = await prisma.itinerary.findUnique({
    where: { id: itineraryId },
    select: {
      id: true,
      folio: true,
      createdAt: true,
      directCollectionMode: true, designStatus: true,
      clientId: true,
      customerName: true,
      customerEmail: true,
      customerPhone: true,
      customerCompany: true,
      quoteTermsAddendum: true,
      quotePricing: true,
      commercialDraft: true,
      client: { select: { contractType: true, vatRate: true } },
      rateGroup: { select: { id: true, name: true } },
      mergedInto: { select: { id: true, folio: true } },
      reservations: {
        select: {
          id: true, archivedAt: true, passengers: true,
          stops: { orderBy: { sequence: 'asc' }, select: { id: true } },
        },
      },
      serviceNotes: { where: { status: 'issued' }, take: 1, select: { status: true } },
    },
  })
  if (!itinerary) throw Object.assign(new Error('Servicio no encontrado'), { statusCode: 404 })
  if (itinerary.serviceNotes[0]?.status === 'issued') {
    throw Object.assign(new Error('Cancele la Nota emitida antes de modificar los pasajeros'), { statusCode: 409 })
  }
  if (itinerary.commercialDraft) {
    itinerary.reservations = itinerary.reservations.filter(row => !row.archivedAt)
    for (const segment of payload.segments) {
      const quoted = itinerary.reservations.find(row => row.id === segment.reservationId)
      if (quoted && segment.passengerKeys.length !== quoted.passengers) {
        throw Object.assign(new Error('Complete la cantidad de pasajeros acordada en cada tramo'), { statusCode: 422 })
      }
    }
  }
  const expectedIds = new Set(itinerary.reservations.map(reservation => reservation.id))
  const receivedIds = new Set(payload.segments.map(segment => segment.reservationId))
  if (expectedIds.size !== receivedIds.size || [...expectedIds].some(id => !receivedIds.has(id))) {
    throw Object.assign(new Error('Debe asignar pasajeros a todos los tramos del servicio'), { statusCode: 400 })
  }
  const linkedIds = [...new Set(payload.passengers.flatMap(passenger => passenger.passengerId ? [passenger.passengerId] : []))]
  if (linkedIds.length > 0) {
    const found = await prisma.passenger.count({ where: { id: { in: linkedIds } } })
    if (found !== linkedIds.length) throw Object.assign(new Error('Uno o más pasajeros no existen'), { statusCode: 404 })
  }

  await prisma.$transaction(async tx => {
    await tx.reservationPassenger.deleteMany({ where: { reservation: { itineraryId } } })
    await tx.itineraryPassenger.deleteMany({ where: { itineraryId } })
    const byKey = new Map<string, { id: string; passengerId: string | null; name: string; phone: string | null; email: string | null }>()
    for (const [index, passenger] of payload.passengers.entries()) {
      const created = await tx.itineraryPassenger.create({
        data: {
          itineraryId,
          passengerId: passenger.passengerId,
          name: passenger.name,
          phone: passenger.phone,
          email: passenger.email,
          sequence: index + 1,
        },
      })
      byKey.set(passenger.key, created)
    }
    for (const segment of payload.segments) {
      const assigned = segment.passengerKeys.map(key => byKey.get(key)!)
      const primary = assigned[0]!
      const reservationStops = itinerary.reservations.find(reservation => reservation.id === segment.reservationId)?.stops ?? []
      const pickupStopId = reservationStops[0]?.id
      const dropoffStopId = reservationStops[reservationStops.length - 1]?.id
      await tx.reservation.update({
        where: { id: segment.reservationId },
        data: {
          passengerId: primary.passengerId,
          passengerName: primary.name,
          passengerPhone: primary.phone,
          passengerEmail: primary.email,
          passengers: assigned.length,
          passengerAssignments: {
            createMany: {
              data: assigned.map(passenger => ({
                itineraryPassengerId: passenger.id,
                pickupStopId,
                dropoffStopId,
              })),
            },
          },
        },
      })
      await tx.auditLog.create({
        data: {
          action: 'UPDATE',
          resource: 'reservation',
          resourceId: segment.reservationId,
          userId,
          ip: ip ?? undefined,
          payload: { passengerManifestChanged: true },
        },
      })
    }
  })

  return buildItineraryView(itinerary)
}

export async function getItinerary(itineraryId: string, db: Prisma.TransactionClient = prisma): Promise<ItineraryView> {
  const itinerary = await db.itinerary.findUnique({
    where: { id: itineraryId },
    select: { id: true, folio: true, createdAt: true, directCollectionMode: true, designStatus: true, clientId: true, customerName: true, customerEmail: true, customerPhone: true, customerCompany: true, quoteTermsAddendum: true, quotePricing: true, commercialDraft: true, client: { select: { contractType: true, vatRate: true } }, rateGroup: { select: { id: true, name: true } }, mergedInto: { select: { id: true, folio: true } } },
  })
  if (!itinerary) throw Object.assign(new Error('Itinerary not found'), { statusCode: 404 })
  return buildItineraryView(itinerary, db)
}

export async function getItineraryForReservation(reservationId: string): Promise<ItineraryView> {
  const reservation = await prisma.reservation.findUnique({
    where: { id: reservationId },
    select: { itinerary: { select: { id: true, folio: true, createdAt: true, directCollectionMode: true, designStatus: true, clientId: true, customerName: true, customerEmail: true, customerPhone: true, customerCompany: true, quoteTermsAddendum: true, quotePricing: true, commercialDraft: true, client: { select: { contractType: true, vatRate: true } }, rateGroup: { select: { id: true, name: true } }, mergedInto: { select: { id: true, folio: true } } } } },
  })
  if (!reservation) throw Object.assign(new Error('Reservation not found'), { statusCode: 404 })
  return buildItineraryView(reservation.itinerary)
}

export async function confirmItineraryDesign(itineraryId: string, userId: string, ip: string | null): Promise<ItineraryView> {
  const itinerary = await prisma.itinerary.findUnique({
    where: { id: itineraryId },
    select: {
      id: true,
      folio: true,
      directCollectionMode: true, designStatus: true,
      reservationRequest: { select: { id: true, folio: true, status: true } },
      reservations: {
        where: { requestDraft: false, archivedAt: null, status: { notIn: ['cancelled', 'no_show', 'merged'] } },
        select: { id: true, folio: true, status: true, confirmedAt: true },
      },
      serviceQuotes: { orderBy: { version: 'desc' }, take: 1, select: { id: true, status: true } },
    },
  })
  if (!itinerary) throw Object.assign(new Error('Servicio no encontrado'), { statusCode: 404 })
  const latestQuote = itinerary.serviceQuotes[0]
  if (itinerary.designStatus === 'confirmed' && latestQuote?.status === 'accepted') return getItinerary(itineraryId)
  if (itinerary.reservationRequest) {
    throw Object.assign(new Error('Las solicitudes digitales se confirman al aprobar su cotización'), { statusCode: 409 })
  }
  if (itinerary.reservations.length === 0) throw Object.assign(new Error('El servicio no tiene tramos vigentes'), { statusCode: 422 })
  const invalid = itinerary.reservations.find(row => row.status !== 'pending' && row.status !== 'confirmed')
  if (invalid && itinerary.designStatus !== 'confirmed') throw Object.assign(new Error('Todos los tramos vigentes deben permanecer pendientes para confirmar el diseño'), { statusCode: 409 })
  const invalidFolio = itinerary.reservations.find(row => !row.folio.startsWith('RSV-'))
  if (invalidFolio) throw Object.assign(new Error('La captura manual contiene un folio que no es RSV'), { statusCode: 409 })
  // Publication freezes the saved financial terms. Acceptance uses the same
  // transaction as the client/email flow to confirm all pending segments.
  // Already-running legacy reservations keep their operational progress.
  if (latestQuote?.status !== 'accepted') {
    const quote = latestQuote ?? await publishServiceQuote(itineraryId, userId, ip)
    await acceptServiceQuoteManually(quote.id, {
      channel: 'other',
      note: 'Cotización aceptada por ADMIN/OPS al confirmar la reservación.',
      acceptedAt: new Date().toISOString(),
    }, userId, ip)
    return getItinerary(itineraryId)
  }
  const now = new Date()
  await prisma.$transaction(async tx => {
    const claimed = await tx.itinerary.updateMany({
      where: { id: itineraryId, designStatus: { not: 'confirmed' } },
      data: { designStatus: 'confirmed' },
    })
    if (claimed.count !== 1) {
      throw Object.assign(new Error('El servicio ya fue confirmado o cambió mientras se procesaba'), { statusCode: 409 })
    }
    for (const reservation of itinerary.reservations) {
      await tx.reservation.update({
        where: { id: reservation.id },
        data: {
          status: 'confirmed',
          confirmedAt: reservation.confirmedAt ?? now,
        },
      })
      await tx.auditLog.create({
        data: {
          action: 'UPDATE', resource: 'reservation', resourceId: reservation.id, userId, ip: ip ?? undefined,
          payload: {
            status: 'confirmed',
            previousStatus: reservation.status,
            folio: reservation.folio,
            itineraryConfirmation: true,
            itineraryId,
          },
        },
      })
    }
    await tx.auditLog.create({
      data: {
        action: 'UPDATE', resource: 'itinerary', resourceId: itineraryId, userId, ip: ip ?? undefined,
        payload: { operation: 'confirm_design', confirmedSegmentCount: itinerary.reservations.length },
      },
    })
  })
  emitToOps('itinerary:confirmed', {
    id: itineraryId,
    folio: itinerary.folio,
    reservationFolios: itinerary.reservations.map(reservation => reservation.folio),
  })
  emitDashboardUpdate('itinerary:confirmed')
  return getItinerary(itineraryId)
}
