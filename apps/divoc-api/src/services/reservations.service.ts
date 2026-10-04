import { getForaneoClosePricing } from './foraneo-pricing.service'
import { creditTermsAtClose } from './service-credit-date'
import crypto from 'crypto'
import { prisma, Prisma } from '@divoc/db'
import {
  businessDateKey,
  quotationDraftSchema,
  type ReservationEventSource,
  type ReservationStatus,
  type DirectPaymentMethod,
} from '@divoc/shared-types'
import { emitToOps, emitDashboardUpdate, emitToDriver, emitToPassenger } from '../realtime/socket'
import { assertValidTransition } from '../lib/reservation-transitions'
import { findSchedulingConflicts, buildConflictWarnings } from '../lib/conflict-detection'
import {
  findDriverPatrimonialConflict,
  findCurrentVehicleImmediateHold,
  findVehiclePatrimonialConflict,
  formatResourceConflictTime,
  reservationInterval,
} from '../lib/resource-availability'
import { transitionOperationalStatus } from './operational-flow.service'
import { createReservationEvent } from './reservation-events.service'
import {
  attachWaitingTimeState,
  attachWaitingTimeStateToMany,
  getEstimatedWaitingCost,
  getTotalWaitingMarksCount,
} from './waiting-time.service'
import { confirmItineraryDesign, createItinerary, generateItineraryFolio } from './itineraries.service'
import { createFinancialCloseRecords, getFinancialCloseSnapshot } from './financial-close.service'
import { resolveTipSelection } from './financial-calculation'
import {
  assertAdvanceTermsCanChange,
  syncPaymentRequestForReservation,
} from './advance-payments.service'
import { isPrepaidPaymentType } from '@divoc/shared-types'
import { verifyGeocodingSelection } from './geocoding-verification.service'

async function resolveFinancialTerms(clientId: string | null | undefined) {
  if (!clientId) {
    return {
      vatRate: 'standard_16' as const,
      contractType: 'without_service' as const,
      tipAllowed: true,
      name: null,
      commercialName: null,
      email: null,
      phone: null,
      rateGroupId: null,
    }
  }
  const client = await prisma.client.findUnique({
    where: { id: clientId },
    select: {
      vatRate: true,
      contractType: true,
      tipAllowed: true,
      name: true,
      commercialName: true,
      email: true,
      phone: true,
      rateGroupId: true,
    },
  })
  if (!client) throw Object.assign(new Error('Client not found'), { statusCode: 404 })
  return client
}
import { evaluateCreditForReservations } from './credit-alerts.service'
import type {
  CreateReservationPayload,
  CreateReservationsBulkPayload,
  UpdateReservationPayload,
  AssignPayload,
  CompleteReservationPayload,
  ReservationFilters,
} from '@divoc/shared-types'


const RESERVATION_FOLIO_SEQUENCE_KEY = 'reservation'
function currentYearMonth(date: Date): string {
  return businessDateKey(date).slice(0, 7).replace('-', '')
}

export function formatReservationFolio(sequence: number, date = new Date()): string {
  if (!Number.isInteger(sequence) || sequence < 1 || sequence > 999_999) {
    throw new Error('Reservation folio sequence is out of range')
  }
  return `RSV-${currentYearMonth(date)}-${String(sequence).padStart(6, '0')}`
}

// Allocate the complete range in the same transaction as the reservations.
// The database upsert increments atomically, so parallel API requests cannot
// receive the same number and a failed reservation rolls the increment back.
export async function allocateReservationFolios(
  tx: Prisma.TransactionClient,
  count: number,
  date = new Date(),
): Promise<string[]> {
  if (!Number.isInteger(count) || count < 1) throw new Error('Folio allocation count must be positive')
  const sequence = await tx.folioSequence.upsert({
    where: { key: RESERVATION_FOLIO_SEQUENCE_KEY },
    create: { key: RESERVATION_FOLIO_SEQUENCE_KEY, lastValue: count },
    update: { lastValue: { increment: count } },
    select: { lastValue: true },
  })
  const first = sequence.lastValue - count + 1
  return Array.from({ length: count }, (_, index) => formatReservationFolio(first + index, date))
}

export async function convertApprovedRequestToReservations(
  tx: Prisma.TransactionClient,
  itineraryId: string,
  userId: string | null,
  ip: string | null,
  confirmedAt: Date,
) {
  const request = await tx.reservationRequest.findUnique({
    where: { itineraryId },
    select: {
      id: true,
      folio: true,
      status: true,
      segments: {
        orderBy: { sequence: 'asc' },
        select: { id: true, sequence: true, draftReservationId: true },
      },
    },
  })
  if (!request) return []
  if (request.status === 'converted') {
    return tx.reservation.findMany({
      where: { sourceRequestId: request.id, requestDraft: false, archivedAt: null },
      orderBy: { itinerarySequence: 'asc' },
      select: { id: true, folio: true },
    })
  }

  const claimed = await tx.reservationRequest.updateMany({
    where: { id: request.id, status: 'quote_approved' },
    data: { status: 'converted' },
  })
  if (claimed.count !== 1) {
    throw Object.assign(new Error('La solicitud no está aprobada o ya fue convertida'), { statusCode: 409 })
  }
  if (request.segments.length === 0 || request.segments.some(segment => !segment.draftReservationId)) {
    throw Object.assign(new Error('La solicitud aprobada no tiene todos sus tramos diseñados'), { statusCode: 422 })
  }

  const folios = await allocateReservationFolios(tx, request.segments.length, confirmedAt)
  const converted: Array<{ id: string; folio: string }> = []
  for (const [index, segment] of request.segments.entries()) {
    const reservationId = segment.draftReservationId!
    const prior = await tx.reservation.findUniqueOrThrow({
      where: { id: reservationId },
      select: { folio: true, status: true, requestDraft: true },
    })
    if (!prior.requestDraft) {
      throw Object.assign(new Error('La solicitud contiene un tramo que ya fue promovido'), { statusCode: 409 })
    }
    const folio = folios[index]!
    await tx.reservation.update({
      where: { id: reservationId },
      data: {
        folio,
        requestDraft: false,
        archivedAt: null,
        archiveReason: null,
        sourceRequestId: request.id,
        supersededByRequestId: null,
        status: 'confirmed',
        confirmedAt,
      },
    })
    await tx.auditLog.create({
      data: {
        action: 'UPDATE',
        resource: 'reservation',
        resourceId: reservationId,
        userId,
        ip: ip ?? undefined,
        payload: {
          operation: 'request_conversion',
          requestId: request.id,
          requestFolio: request.folio,
          requestSegmentId: segment.id,
          sequence: segment.sequence,
          previousFolio: prior.folio,
          folio,
          previousStatus: prior.status,
          status: 'confirmed',
        } satisfies Prisma.InputJsonObject,
      },
    })
    converted.push({ id: reservationId, folio })
  }
  await tx.itinerary.update({ where: { id: itineraryId }, data: { designStatus: 'confirmed' } })
  await tx.auditLog.create({
    data: {
      action: 'UPDATE', resource: 'reservation_request', resourceId: request.id, userId, ip: ip ?? undefined,
      payload: {
        operation: 'convert_after_quote_approval',
        requestFolio: request.folio,
        itineraryId,
        reservations: converted,
      } satisfies Prisma.InputJsonObject,
    },
  })
  return converted
}

async function writeAuditLog(
  action: 'CREATE' | 'UPDATE' | 'DELETE',
  resourceId: string,
  userId: string | null,
  ip: string | null,
  payload?: Prisma.InputJsonValue,
): Promise<void> {
  await prisma.auditLog.create({
    data: {
      action,
      resource: 'reservation',
      resourceId,
      userId: userId ?? undefined,
      ip: ip ?? undefined,
      payload,
    },
  })
}


// ---- Selects ----

const reservationSummarySelect = {
  consolidationId: true,
  operatedConsolidation: { select: { id: true } },
  registrationMode: true,
  manuallyRegularizedAt: true,
  historicalReason: true,
  id: true,
  folio: true,
  requestDraft: true,
  sourceRequest: { select: { id: true, folio: true, origin: true, status: true } },
  status: true,
  operationalStatus: true,
  channel: true,
  passengerName: true,
  passengerPhone: true,
  originalScheduledAt: true,
  originalScheduleSource: true,
  actualServiceAt: true,
  updatedAt: true,
  scheduledAt: true,
  scheduledEndAt: true,
  isMultiDay: true,
  category: true,
  paymentType: true,
  pickup: true,
  pickupLat: true,
  pickupLng: true,
  pickupCountryCode: true,
  pickupPlaceId: true,
  dropoff: true,
  dropoffLat: true,
  dropoffLng: true,
  dropoffCountryCode: true,
  dropoffPlaceId: true,
  passengers: true,
  luggage: true,
  createdAt: true,
  budgetAmount: true,
  pricingStatus: true,
  requestedVehicleClass: true,
  itinerarySequence: true,
  itinerary: {
    select: {
      id: true,
      folio: true,
      directCollectionMode: true,
      rateGroup: { select: { id: true, name: true } },
      _count: { select: { reservations: true } },
    },
  },
  driver: {
    select: {
      id: true,
      name: true,
      lastLat: true,
      lastLng: true,
      lastLocationAt: true,
    },
  },
  vehicle: { select: { id: true, plate: true, brand: true, model: true } },
  client: { select: { id: true, name: true, creditDays: true } },
  passenger: { select: { id: true, name: true, frequent: true } },
  service: { select: { id: true } },
} as const

// Flattens the raw `itinerary: { id, folio, _count }` shape from the shared
// select above into the API-facing `{ id, folio, segmentCount }` — applied at
// every function that returns a reservation row built from either select, so
// the frontend can rely on `itinerary.segmentCount` being present consistently
// (e.g. to decide whether the drawer's "Tramos" tab should appear) no matter
// which endpoint produced the response.
type SelectedItineraryPassenger = {
  id: string
  passengerId: string | null
  name: string
  phone: string | null
  email: string | null
  sequence: number
}

function withItinerary<T extends { itinerary: {
  id: string
  folio: string
  directCollectionMode?: 'per_segment' | 'at_end'
  rateGroup: { id: string; name: string } | null
  _count: { reservations: number }
  passengers?: SelectedItineraryPassenger[]
} }>(
  row: T,
): Omit<T, 'itinerary'> & { itinerary: {
  id: string
  folio: string
  segmentCount: number
  directCollectionMode: 'per_segment' | 'at_end'
  rateGroupId: string | null
  rateGroupName: string | null
  passengerManifest?: SelectedItineraryPassenger[]
} } {
  const { itinerary, ...rest } = row
  return {
    ...rest,
    itinerary: {
      id: itinerary.id,
      folio: itinerary.folio,
      segmentCount: itinerary._count.reservations,
      directCollectionMode: itinerary.directCollectionMode ?? 'per_segment',
      rateGroupId: itinerary.rateGroup?.id ?? null,
      rateGroupName: itinerary.rateGroup?.name ?? null,
      ...(itinerary.passengers ? { passengerManifest: itinerary.passengers } : {}),
    },
  }
}

const reservationDetailSelect = {
  ...reservationSummarySelect,
  itinerary: {
    select: {
      id: true,
      folio: true,
      directCollectionMode: true,
      rateGroup: { select: { id: true, name: true } },
      passengers: {
        orderBy: { sequence: 'asc' },
        select: { id: true, passengerId: true, name: true, phone: true, email: true, sequence: true },
      },
      _count: { select: { reservations: true } },
    },
  },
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
  // Override the summary's narrower nested selects — needed for the WT
  // reference-cost estimate (rateGroupId + capacity resolve the tariff row).
  client: { select: { id: true, name: true, creditDays: true, rateGroupId: true } },
  vehicle: { select: { id: true, plate: true, brand: true, model: true, capacity: true } },
  dispositionHours: true,
  waitingHours: true,
  passengerEmail: true,
  notes: true,
  internalNotes: true,
  confirmedAt: true,
  startedAt: true,
  completedAt: true,
  creditAgreement: true,
  archivedAt: true,
  cancelledAt: true,
  cancellationReason: true,
  passengerToken: true,
  passengerTokenExpiresAt: true,
  updatedAt: true,
  createdBy: { select: { id: true, name: true } },
  driverConfirmedAt: true,
  authorizedAmount: true,
  authorizedPaymentMethod: true,
  authorizedAt: true,
  authorizedBy: { select: { id: true, name: true } },
  advanceOverrideAt: true,
  advanceOverrideReason: true,
  advanceOverrideBy: { select: { id: true, name: true } },
  vatRateSnapshot: true,
  contractTypeSnapshot: true,
  tipAllowedSnapshot: true,
  service: {
    select: {
      id: true, fare: true, tip: true, tipPercent: true, quoteSubtotal: true,
      waitingAmount: true, adjustmentAmount: true, baseAmount: true,
      servicePercent: true, serviceAmount: true, nightPercent: true, nightAmount: true,
      taxBase: true, vatRate: true, vatAmount: true, total: true, paymentMethod: true,
      paidAt: true, scheduledCollectionAt: true, notes: true,
    },
  },
} as const

// ---- Service functions ----

export async function createReservation(
  data: Omit<CreateReservationPayload, 'channel' | 'paymentType' | 'isMultiDay'> & {
    channel: string
    paymentType?: string
    isMultiDay?: boolean
  },
  createdById: string | null,
  ip: string | null,
  source: ReservationEventSource = createdById ? 'ops' : 'public',
) {
  const financialTerms = await resolveFinancialTerms(data.clientId)
  if (data.passengerId) {
    const passenger = await prisma.passenger.findUnique({
      where: { id: data.passengerId },
      select: { id: true },
    })
    if (!passenger) throw Object.assign(new Error('Passenger not found'), { statusCode: 404 })
  }

  let itineraryFolio = await generateItineraryFolio()

  // Itinerary folios still use a random suffix, so retry the extremely rare
  // unique collision. The reservation counter increment is rolled back with
  // the failed transaction and can be allocated again safely.
  let reservation
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      reservation = await prisma.$transaction(async tx => {
        const [folio] = await allocateReservationFolios(tx, 1)
        const itinerary = await createItinerary(tx, itineraryFolio, createdById, {
          clientId: data.clientId ?? null,
          customerName: data.passengerName,
          customerEmail: data.passengerEmail ?? financialTerms.email,
          customerPhone: data.passengerPhone ?? financialTerms.phone,
          customerCompany: financialTerms.commercialName ?? financialTerms.name,
          rateGroupId: financialTerms.rateGroupId,
        })
        const created = await tx.reservation.create({
          data: {
            folio: folio as string,
            itineraryId: itinerary.id,
            itinerarySequence: 1,
            budgetAmount: data.budgetAmount != null ? new Prisma.Decimal(data.budgetAmount) : undefined,
            pricingStatus: data.budgetAmount != null ? 'manual_override' : 'requires_review',
            requestedVehicleClass: data.requestedVehicleClass,
            passengerId: data.passengerId,
            passengerName: data.passengerName,
            passengerPhone: data.passengerPhone,
            passengerEmail: data.passengerEmail,
            pickup: data.pickup,
            pickupLat: data.pickupLat ?? undefined,
            pickupLng: data.pickupLng ?? undefined,
            pickupPlaceId: data.pickupPlaceId ?? undefined,
            pickupCountryCode: data.pickupCountryCode ?? undefined,
            dropoff: data.dropoff,
            dropoffLat: data.dropoffLat ?? undefined,
            dropoffLng: data.dropoffLng ?? undefined,
            dropoffPlaceId: data.dropoffPlaceId ?? undefined,
            dropoffCountryCode: data.dropoffCountryCode ?? undefined,
            scheduledAt: new Date(data.scheduledAt),
            scheduledEndAt: data.scheduledEndAt ? new Date(data.scheduledEndAt) : undefined,
            isMultiDay: data.isMultiDay ?? false,
            category: data.category as never,
            dispositionHours: data.dispositionHours ?? undefined,
            waitingHours: data.waitingHours ?? undefined,
            paymentType: (data.paymentType ?? 'cxc') as never,
            passengers: data.passengers,
            luggage: data.luggage,
            notes: data.notes,
            internalNotes: data.internalNotes,
            channel: data.channel as never,
            clientId: data.clientId,
            vatRateSnapshot: financialTerms.vatRate,
            contractTypeSnapshot: financialTerms.contractType,
            tipAllowedSnapshot: financialTerms.tipAllowed,
            createdById: createdById ?? undefined,
          },
          select: reservationDetailSelect,
        })
        const rosterPassenger = await tx.itineraryPassenger.create({
          data: {
            itineraryId: itinerary.id,
            passengerId: data.passengerId,
            name: data.passengerName,
            phone: data.passengerPhone,
            email: data.passengerEmail,
            sequence: 1,
          },
        })
        const pickupStop = await tx.reservationStop.create({
          data: {
            reservationId: created.id,
            sequence: 1,
            address: data.pickup,
            lat: data.pickupLat ?? undefined,
            lng: data.pickupLng ?? undefined,
            placeId: data.pickupPlaceId ?? undefined,
            countryCode: data.pickupCountryCode ?? undefined,
            plannedAt: new Date(data.scheduledAt),
          },
        })
        const dropoffStop = await tx.reservationStop.create({
          data: {
            reservationId: created.id,
            sequence: 2,
            address: data.dropoff,
            lat: data.dropoffLat ?? undefined,
            lng: data.dropoffLng ?? undefined,
            placeId: data.dropoffPlaceId ?? undefined,
            countryCode: data.dropoffCountryCode ?? undefined,
            plannedAt: data.scheduledEndAt
              ? new Date(data.scheduledEndAt)
              : new Date(new Date(data.scheduledAt).getTime() + 75 * 60_000),
          },
        })
        await tx.reservationPassenger.create({
          data: {
            reservationId: created.id,
            itineraryPassengerId: rosterPassenger.id,
            pickupStopId: pickupStop.id,
            dropoffStopId: dropoffStop.id,
          },
        })
        await createReservationEvent(tx, {
          reservationId: created.id,
          type: 'service_created',
          source,
          actorUserId: createdById,
          newValue: created.status,
          metadata: { channel: data.channel, itineraryId: itinerary.id, itineraryFolio: itinerary.folio, budgetAmount: data.budgetAmount ?? null },
        })
        return withItinerary(created)
      })
      break
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002' && attempt < 2) {
        itineraryFolio = await generateItineraryFolio()
        continue
      }
      throw err
    }
  }

  if (!reservation) throw new Error('Failed to create reservation')

  await writeAuditLog('CREATE', reservation.id, createdById, ip)
  if (reservation.paymentType === 'prepaid_50' || reservation.paymentType === 'prepaid_100') {
    await syncPaymentRequestForReservation(reservation.id, createdById, ip, false)
  }

  emitToOps('reservation:created', {
    id: reservation.id,
    folio: reservation.folio,
    passengerName: reservation.passengerName,
    pickup: reservation.pickup,
    dropoff: reservation.dropoff,
    scheduledAt: reservation.scheduledAt,
    channel: reservation.channel,
    status: reservation.status,
  })
  emitDashboardUpdate('reservation:created')
  if (reservation.budgetAmount != null) {
    try { await evaluateCreditForReservations([reservation.id]) } catch { /* alerting never blocks booking */ }
  }

  return reservation
}

// Creates N reservations atomically — used by the itinerary builder to confirm
// all tramos of a multi-day itinerary in one shot. If any item fails, the whole
// batch rolls back (no partially-created itinerary).
export async function createReservationsBulk(
  payload: Omit<CreateReservationsBulkPayload, 'reservations'> & {
    reservations: Array<CreateReservationsBulkPayload['reservations'][number] & {
      pricingMetadata?: Prisma.InputJsonObject
      pricingStatus?: 'calculated' | 'requires_review' | 'manual_override'
      pricingSnapshot?: Prisma.InputJsonObject
      requestedVehicleClass?: 'sedan' | 'suv' | 'suv_blindada' | 'van_s' | 'van_m' | 'van_l'
    }>
    designContext?: {
      requestId: string
      notificationId: string
      clientId: string | null
      customerName: string
      customerEmail: string
      customerPhone: string
      customerCompany?: string | null
      rateGroupId: string | null
      quoteTermsAddendum?: Prisma.InputJsonValue
    }
  },
  createdById: string | null,
  ip: string | null,
  source: ReservationEventSource = createdById ? 'ops' : 'public',
) {
  const { passengers: roster, reservations: items } = payload
  if (payload.directCollectionMode === 'at_end' && items.some(item => item.paymentType !== 'direct')) {
    throw Object.assign(new Error('Todo al Final requiere Cobro Directo en todos los tramos'), { statusCode: 422 })
  }
  const clientIds = [...new Set(items.map(item => item.clientId ?? null))]
  if (clientIds.length !== 1) {
    throw Object.assign(new Error('Todos los tramos del servicio deben pertenecer al mismo cliente o ser de público general'), { statusCode: 422 })
  }
  const batchClientId = clientIds[0] ?? null
  if (payload.designContext && payload.designContext.clientId !== batchClientId) {
    throw Object.assign(new Error('El cliente del servicio no coincide con el cliente de sus tramos'), { statusCode: 422 })
  }
  const passengerIds = [...new Set(roster.filter(i => i.passengerId).map(i => i.passengerId as string))]
  if (passengerIds.length > 0) {
    const found = await prisma.passenger.findMany({
      where: { id: { in: passengerIds } },
      select: { id: true },
    })
    const foundSet = new Set(found.map(f => f.id))
    const missing = passengerIds.find(id => !foundSet.has(id))
    if (missing) throw Object.assign(new Error('Passenger not found'), { statusCode: 404 })
  }

  const itineraryFolio = await generateItineraryFolio()
  const financialTermsByClient = new Map<string, Awaited<ReturnType<typeof resolveFinancialTerms>>>()
  for (const clientId of [...new Set(items.map(item => item.clientId).filter(Boolean) as string[])]) {
    financialTermsByClient.set(clientId, await resolveFinancialTerms(clientId))
  }
  const batchFinancialTerms = batchClientId
    ? financialTermsByClient.get(batchClientId)!
    : await resolveFinancialTerms(null)
  const explicitRateGroupId = payload.designContext?.rateGroupId ?? payload.rateGroupId
  const selectedRateGroupId = explicitRateGroupId ?? batchFinancialTerms.rateGroupId
  const selectedRateGroup: { id: string; name: string | null } | null = explicitRateGroupId
    ? await prisma.rateGroup.findUnique({
        where: { id: explicitRateGroupId },
        select: { id: true, name: true },
      })
    : selectedRateGroupId ? { id: selectedRateGroupId, name: null } : null
  if (selectedRateGroupId && !selectedRateGroup) {
    throw Object.assign(new Error('El CORP seleccionado no existe'), { statusCode: 422 })
  }
  const primaryCustomer = roster[0]

  const created = await prisma.$transaction(async tx => {
    if (payload.designContext) {
      const lock = await tx.reservationRequest.updateMany({
        where: { id: payload.designContext.requestId, status: 'in_review', itineraryId: null },
        data: { updatedAt: new Date() },
      })
      if (lock.count !== 1) {
        throw Object.assign(new Error('La solicitud ya fue convertida, rechazada o dejó de estar en revisión'), { statusCode: 409 })
      }
    }
    // One Itinerary for the whole batch — every tramo of this itinerary
    // confirmation belongs to the same Servicio, in submission order.
    const itinerary = await createItinerary(tx, itineraryFolio, createdById, payload.designContext ? {
      directCollectionMode: payload.directCollectionMode,
      clientId: payload.designContext.clientId,
      customerName: payload.designContext.customerName,
      customerEmail: payload.designContext.customerEmail,
      customerPhone: payload.designContext.customerPhone,
      customerCompany: payload.designContext.customerCompany,
      rateGroupId: payload.designContext.rateGroupId,
      quoteTermsAddendum: payload.designContext.quoteTermsAddendum,
    } : {
      directCollectionMode: payload.directCollectionMode,
      clientId: batchClientId,
      customerName: primaryCustomer?.name ?? items[0]?.passengerName,
      customerEmail: primaryCustomer?.email ?? batchFinancialTerms.email,
      customerPhone: primaryCustomer?.phone ?? batchFinancialTerms.phone,
      customerCompany: payload.customerCompany ?? batchFinancialTerms.commercialName ?? batchFinancialTerms.name,
      rateGroupId: selectedRateGroup?.id ?? null,
    })
    const requestDraft = Boolean(payload.designContext)
    if (payload.designContext) {
      const context = payload.designContext
      const terms = context.quoteTermsAddendum as { inclusions?: string[]; exclusions?: string[]; additionalCharges?: string; cancellationPolicy?: string } | undefined
      const commercialDraft = quotationDraftSchema.parse({
        clientId: context.clientId, customerName: context.customerName, customerEmail: context.customerEmail,
        customerPhone: context.customerPhone, customerCompany: context.customerCompany ?? '',
        sourceRequestId: context.requestId, channel: 'web', paymentType: items[0]!.paymentType,
        paymentMethod: 'transfer', validUntil: new Date(Date.now() + 7 * 86400000).toISOString(),
        serviceDesign: {
          passengers: roster,
          reservations: items.map(({ pricingMetadata: _metadata, pricingStatus: _status, pricingSnapshot: _snapshot, ...item }) => item),
          directCollectionMode: payload.directCollectionMode,
          ...(selectedRateGroupId ? { rateGroupId: selectedRateGroupId } : {}),
        },
        segments: items.map(item => ({ key: crypto.randomUUID(), pickup: item.pickup, dropoff: item.dropoff, scheduledAt: item.scheduledAt,
          passengers: item.passengerKeys.length, vehicleClass: item.requestedVehicleClass ?? 'sedan', amount: item.budgetAmount ?? 0 })),
        servicePercent: batchFinancialTerms.contractType === 'service_included' ? 10 : 0,
        vatPercent: batchFinancialTerms.vatRate === 'reduced_8' ? 8 : 16,
        tolls: 0, floorFee: 0, pets: 0, additionalPurchases: 0, discount: { type: 'none', value: 0, reason: '' },
        inclusions: terms?.inclusions?.join('\n') ?? '', exclusions: terms?.exclusions?.join('\n') ?? '',
        additionalCharges: terms?.additionalCharges ?? '', cancellationPolicy: terms?.cancellationPolicy ?? '', paymentConditions: '',
      })
      await tx.itinerary.update({ where: { id: itinerary.id }, data: { commercialDraft: commercialDraft as unknown as Prisma.InputJsonObject, commercialRevision: 1 } })
    }
    const folios = requestDraft
      ? items.map((_, index) => `DRF-${itinerary.folio}-${String(index + 1).padStart(2, '0')}`)
      : await allocateReservationFolios(tx, items.length)
    const rosterByKey = new Map<string, {
      id: string
      passengerId: string | null
      name: string
      phone: string | null
      email: string | null
    }>()
    for (const [sequence, passenger] of roster.entries()) {
      const createdPassenger = await tx.itineraryPassenger.create({
        data: {
          itineraryId: itinerary.id,
          passengerId: passenger.passengerId,
          name: passenger.name,
          phone: passenger.phone,
          email: passenger.email,
          sequence: sequence + 1,
        },
      })
      rosterByKey.set(passenger.key, createdPassenger)
    }
    const requestPassengerByKey = new Map<string, { id: string }>()
    if (payload.designContext) {
      for (const [sequence, passenger] of roster.entries()) {
        const requestPassenger = await tx.reservationRequestPassenger.upsert({
          where: {
            reservationRequestId_key: {
              reservationRequestId: payload.designContext.requestId,
              key: passenger.key,
            },
          },
          create: {
            reservationRequestId: payload.designContext.requestId,
            passengerId: passenger.passengerId,
            key: passenger.key,
            name: passenger.name,
            phone: passenger.phone,
            email: passenger.email,
            sequence: sequence + 1,
          },
          update: {
            passengerId: passenger.passengerId,
            name: passenger.name,
            phone: passenger.phone,
            email: passenger.email,
            sequence: sequence + 1,
          },
          select: { id: true },
        })
        requestPassengerByKey.set(passenger.key, requestPassenger)
      }
    }
    const results = []
    for (const [i, data] of items.entries()) {
      const financialTerms = data.clientId
        ? financialTermsByClient.get(data.clientId)!
        : await resolveFinancialTerms(null)
      const assigned = data.passengerKeys.map(key => rosterByKey.get(key))
      if (assigned.some(passenger => !passenger)) {
        throw Object.assign(new Error('Passenger assignment not found'), { statusCode: 400 })
      }
      const primary = assigned[0]!
      const reservation = await tx.reservation.create({
        data: {
          folio: folios[i] as string,
          itineraryId: itinerary.id,
          itinerarySequence: i + 1,
          budgetAmount: data.budgetAmount != null ? new Prisma.Decimal(data.budgetAmount) : undefined,
          pricingStatus: data.pricingStatus ?? (data.budgetAmount != null ? 'manual_override' : 'requires_review'),
          pricingSnapshot: data.pricingSnapshot ?? (selectedRateGroup ? {
            rateGroupId: selectedRateGroup.id,
            rateGroupName: selectedRateGroup.name,
            source: 'ops_reservation',
          } : undefined),
          requestedVehicleClass: data.requestedVehicleClass,
          passengerId: primary.passengerId,
          passengerName: primary.name,
          passengerPhone: primary.phone,
          passengerEmail: primary.email,
          pickup: data.pickup,
          pickupLat: data.pickupLat ?? undefined,
          pickupLng: data.pickupLng ?? undefined,
          pickupPlaceId: data.pickupPlaceId ?? undefined,
          pickupCountryCode: data.pickupCountryCode ?? undefined,
          dropoff: data.dropoff,
          dropoffLat: data.dropoffLat ?? undefined,
          dropoffLng: data.dropoffLng ?? undefined,
          dropoffPlaceId: data.dropoffPlaceId ?? undefined,
          dropoffCountryCode: data.dropoffCountryCode ?? undefined,
          scheduledAt: new Date(data.scheduledAt),
          scheduledEndAt: data.scheduledEndAt ? new Date(data.scheduledEndAt) : undefined,
          isMultiDay: data.isMultiDay ?? false,
          category: data.category as never,
          dispositionHours: data.dispositionHours ?? undefined,
          waitingHours: data.waitingHours ?? undefined,
          paymentType: (data.paymentType ?? 'cxc') as never,
          authorizedPaymentMethod: payload.designContext && data.paymentType === 'direct' ? 'transfer' : undefined,
          passengers: assigned.length,
          luggage: data.luggage,
          notes: data.notes,
          internalNotes: data.internalNotes,
          channel: data.channel as never,
          clientId: data.clientId,
          vatRateSnapshot: financialTerms.vatRate,
          contractTypeSnapshot: financialTerms.contractType,
          tipAllowedSnapshot: financialTerms.tipAllowed,
          createdById: createdById ?? undefined,
          requestDraft,
          sourceRequestId: payload.designContext?.requestId,
        },
        select: reservationDetailSelect,
      })
      const pickupStop = await tx.reservationStop.create({
        data: {
          reservationId: reservation.id,
          sequence: 1,
          address: data.pickup,
          lat: data.pickupLat ?? undefined,
          lng: data.pickupLng ?? undefined,
          placeId: data.pickupPlaceId ?? undefined,
          countryCode: data.pickupCountryCode ?? undefined,
          plannedAt: new Date(data.scheduledAt),
        },
      })
      const dropoffStop = await tx.reservationStop.create({
        data: {
          reservationId: reservation.id,
          sequence: 2,
          address: data.dropoff,
          lat: data.dropoffLat ?? undefined,
          lng: data.dropoffLng ?? undefined,
          placeId: data.dropoffPlaceId ?? undefined,
          countryCode: data.dropoffCountryCode ?? undefined,
          plannedAt: data.scheduledEndAt
            ? new Date(data.scheduledEndAt)
            : new Date(new Date(data.scheduledAt).getTime() + 75 * 60_000),
        },
      })
      await tx.reservationPassenger.createMany({
        data: assigned.map(passenger => ({
          reservationId: reservation.id,
          itineraryPassengerId: passenger!.id,
          pickupStopId: pickupStop.id,
          dropoffStopId: dropoffStop.id,
        })),
      })
      if (payload.designContext) {
        const requestSegmentData = {
            reservationRequestId: payload.designContext.requestId,
            draftReservationId: reservation.id,
            sequence: i + 1,
            passengerName: primary.name,
            pickup: data.pickup,
            pickupLat: data.pickupLat ?? undefined,
            pickupLng: data.pickupLng ?? undefined,
            pickupPlaceId: data.pickupPlaceId ?? undefined,
            pickupCountryCode: data.pickupCountryCode ?? undefined,
            dropoff: data.dropoff,
            dropoffLat: data.dropoffLat ?? undefined,
            dropoffLng: data.dropoffLng ?? undefined,
            dropoffPlaceId: data.dropoffPlaceId ?? undefined,
            dropoffCountryCode: data.dropoffCountryCode ?? undefined,
            scheduledAt: new Date(data.scheduledAt),
            scheduledEndAt: data.scheduledEndAt ? new Date(data.scheduledEndAt) : undefined,
            category: data.category as never,
            requestedVehicleClass: data.requestedVehicleClass,
            dispositionHours: data.dispositionHours ?? undefined,
            waitingHours: data.waitingHours ?? undefined,
            passengers: assigned.length,
            luggage: data.luggage,
            notes: data.notes,
            internalNotes: data.internalNotes,
            paymentType: (data.paymentType ?? 'cxc') as never,
            budgetAmount: data.budgetAmount != null ? new Prisma.Decimal(data.budgetAmount) : undefined,
            pricingStatus: data.pricingStatus ?? (data.budgetAmount != null ? 'manual_override' : 'requires_review'),
            pricingSnapshot: data.pricingSnapshot,
        }
        const requestSegment = await tx.reservationRequestSegment.upsert({
          where: {
            reservationRequestId_sequence: {
              reservationRequestId: payload.designContext.requestId,
              sequence: i + 1,
            },
          },
          create: requestSegmentData,
          update: requestSegmentData,
        })
        await tx.reservationRequestSegmentPassenger.deleteMany({ where: { segmentId: requestSegment.id } })
        await tx.reservationRequestSegmentPassenger.createMany({
          data: data.passengerKeys.map(key => ({
            segmentId: requestSegment.id,
            requestPassengerId: requestPassengerByKey.get(key)!.id,
          })),
        })
      }
      await createReservationEvent(tx, {
        reservationId: reservation.id,
        type: 'service_created',
        source,
        actorUserId: createdById,
        newValue: reservation.status,
        metadata: {
          channel: data.channel, bulk: true, bulkIndex: i,
          itineraryId: itinerary.id, itineraryFolio: itinerary.folio, budgetAmount: data.budgetAmount ?? null,
          ...(data.pricingMetadata && { pricing: data.pricingMetadata }),
          ...(data.pricingSnapshot && { pricingSnapshot: data.pricingSnapshot }),
        },
      })
      if (data.pricingStatus === 'manual_override' && data.pricingSnapshot) {
        await tx.auditLog.create({
          data: {
            action: 'UPDATE',
            resource: 'reservation_pricing',
            resourceId: reservation.id,
            userId: createdById ?? undefined,
            ip: ip ?? undefined,
            payload: {
              operation: 'manual_pricing_adjustment',
              snapshot: data.pricingSnapshot,
            } as unknown as Prisma.InputJsonObject,
          },
        })
      }
      results.push(withItinerary(reservation))
    }
    if (payload.designContext) {
      await tx.reservationRequest.update({
        where: { id: payload.designContext.requestId },
        data: { status: 'in_design', itineraryId: itinerary.id },
      })
      await tx.notification.update({
        where: { id: payload.designContext.notificationId },
        data: {
          status: 'resolved',
          resolvedAt: new Date(),
          resolvedById: createdById ?? undefined,
          resolutionCode: 'reservation_designed',
          resolutionNote: `Convertida en reservación en diseño ${itinerary.folio}.`,
        },
      })
      await tx.auditLog.create({
        data: {
          action: 'UPDATE',
          resource: 'reservation_request',
          resourceId: payload.designContext.requestId,
          userId: createdById ?? undefined,
          ip: ip ?? undefined,
          payload: { operation: 'convert_to_design', itineraryId: itinerary.id, itineraryFolio: itinerary.folio },
        },
      })
    }
    return results
  })

  for (const reservation of created) {
    await writeAuditLog('CREATE', reservation.id, createdById, ip, { bulk: true } as Prisma.InputJsonObject)
    if (!payload.designContext) {
      emitToOps('reservation:created', {
        id: reservation.id,
        folio: reservation.folio,
        passengerName: reservation.passengerName,
        pickup: reservation.pickup,
        dropoff: reservation.dropoff,
        scheduledAt: reservation.scheduledAt,
        channel: reservation.channel,
        status: reservation.status,
      })
    }
    if (!payload.designContext && isPrepaidPaymentType(reservation.paymentType)) {
      await syncPaymentRequestForReservation(reservation.id, createdById, ip, false)
    }
  }
  emitDashboardUpdate(payload.designContext ? 'reservation-request:designed' : 'reservation:created')
  try { await evaluateCreditForReservations(created.map(reservation => reservation.id)) } catch {
    // Credit alerts are advisory and must never roll back an already-created itinerary.
  }

  return created
}

export async function listReservations(filters: ReservationFilters) {
  const { status, operationalStatus, driverId, clientId, from, to, page, limit } = filters

  const where: Prisma.ReservationWhereInput = {
    ...(filters.operationalOnly ? { consolidationId: null } : { operationOnly: false }),
    requestDraft: false,
    archivedAt: null,
    ...(status === 'manual_completed' ? { status: 'completed', manuallyRegularizedAt: { not: null } } : status ? { status: status as never } : {}),
    ...(operationalStatus && { operationalStatus: operationalStatus as never }),
    ...(driverId && { driverId }),
    ...(clientId && { clientId }),
    ...(from || to
      ? {
          scheduledAt: {
            ...(from && { gte: new Date(from) }),
            ...(to && { lte: new Date(to) }),
          },
        }
      : {}),
  }

  const [total, rows] = await prisma.$transaction([
    prisma.reservation.count({ where }),
    prisma.reservation.findMany({
      where,
      select: reservationSummarySelect,
      orderBy: { scheduledAt: 'asc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
  ])
  const data = await attachWaitingTimeStateToMany(rows.map(withItinerary))

  return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } }
}

export async function getReservation(id: string) {
  const uuid = id.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i)
  const found = await prisma.reservation.findFirst({
    where: {
      OR: [
        ...(uuid ? [{ id }] : []),
        { folio: id, requestDraft: false, archivedAt: null },
      ],
    },
    select: reservationDetailSelect,
  })
  if (!found) throw Object.assign(new Error('Reservation not found'), { statusCode: 404 })
  const reservation = withItinerary(found)

  const withWaitingTime = await attachWaitingTimeState(reservation)
  // Accumulated across the reservation's whole lifetime, not just the
  // currently open WT session — see getTotalWaitingMarksCount for why
  // getWaitingTimeState's live-session count isn't enough once the trip has
  // moved past the session that produced the marks (e.g. after completion).
  const waitingTimeTotalMarksCount = await getTotalWaitingMarksCount(reservation.id)
  const estimatedWaitingCost = await getEstimatedWaitingCost({
    category: reservation.category,
    rateGroupId: reservation.itinerary.rateGroupId ?? reservation.client?.rateGroupId,
    vehicleCapacity: reservation.vehicle?.capacity,
    marksCount: waitingTimeTotalMarksCount,
  })
  // Default fare suggestion for the financial-close form — presupuesto + WT
  // cost. Null (never guessed) when no budgetAmount was set, so ops types the
  // fare manually just like today.
  const foraneoClosePricing = reservation.category === 'foraneo' ? await getForaneoClosePricing(id).catch(() => null) : null
  const suggestedFare = foraneoClosePricing ? foraneoClosePricing.chargeSubtotal ?? foraneoClosePricing.subtotal : reservation.budgetAmount != null
    ? reservation.budgetAmount.add(estimatedWaitingCost ?? new Prisma.Decimal(0))
    : null

  return { ...withWaitingTime, waitingTimeTotalMarksCount, estimatedWaitingCost, suggestedFare }
}

export async function updateReservation(
  id: string,
  data: UpdateReservationPayload,
  userId: string,
  ip: string | null,
) {
  await assertAdvanceTermsCanChange(id, data.paymentType, data.budgetAmount, data.clientId)
  const refreshedFinancialTerms = data.clientId !== undefined
    ? await resolveFinancialTerms(data.clientId)
    : null
  const existing = await prisma.reservation.findUnique({
    where: { id },
    select: {
      id: true,
      requestDraft: true,
      status: true,
      operationalStatus: true,
      scheduledAt: true,
      scheduledEndAt: true,
      isMultiDay: true,
      category: true,
      dispositionHours: true,
      pickup: true,
      dropoff: true,
      budgetAmount: true,
      paymentType: true,
      clientId: true,
      itineraryId: true,
      itinerary: {
        select: {
          directCollectionMode: true,
          rateGroupId: true,
          _count: { select: { reservations: true } },
          passengers: {
            orderBy: { sequence: 'asc' },
            select: { id: true, passengerId: true, name: true, phone: true, email: true },
          },
        },
      },
      stops: { orderBy: { sequence: 'asc' }, select: { id: true } },
      passengerAssignments: {
        select: { itineraryPassengerId: true, pickupStopId: true, dropoffStopId: true },
      },
      passengerName: true,
      passengerEmail: true,
      passengerPhone: true,
      service: { select: { id: true } },
    },
  })
  if (!existing) throw Object.assign(new Error('Reservation not found'), { statusCode: 404 })
  if (existing.requestDraft) throw Object.assign(new Error('Edite la SOL desde el módulo Solicitudes'), { statusCode: 409 })

  if ((data.isMultiDay !== undefined && data.isMultiDay !== existing.isMultiDay)
    || (data.scheduledAt !== undefined && new Date(data.scheduledAt).getTime() !== existing.scheduledAt.getTime())
    || (data.scheduledEndAt !== undefined && (data.scheduledEndAt ? new Date(data.scheduledEndAt).getTime() : null) !== (existing.scheduledEndAt?.getTime() ?? null))) {
    throw Object.assign(new Error('Utilice Cambiar horario programado para registrar el motivo y conservar la trazabilidad'), { statusCode: 422 })
  }

  if (!['pending', 'confirmed'].includes(existing.status)) {
    throw Object.assign(new Error('La reservación solo puede editarse antes de asignarla'), { statusCode: 422 })
  }
  if (data.budgetAmount !== undefined && existing.service) {
    throw Object.assign(new Error('No se puede modificar el presupuesto después del cierre financiero'), { statusCode: 409 })
  }
  const clientChanged = data.clientId !== undefined && data.clientId !== existing.clientId
  if (clientChanged && existing.itinerary._count.reservations > 1) {
    throw Object.assign(new Error('El cliente de un servicio multitramos debe cambiarse a nivel del servicio completo'), { statusCode: 422 })
  }

  const finalIsMultiDay = data.isMultiDay ?? existing.isMultiDay
  const finalScheduledEndAt = data.scheduledEndAt === undefined
    ? existing.scheduledEndAt
    : data.scheduledEndAt
      ? new Date(data.scheduledEndAt)
      : null
  if (finalIsMultiDay && !finalScheduledEndAt) {
    throw Object.assign(new Error('La fecha final es requerida para reservaciones multidía'), { statusCode: 422 })
  }

  const finalCategory = data.category === undefined ? existing.category : data.category
  const finalDispositionHours = data.dispositionHours === undefined
    ? existing.dispositionHours
    : data.dispositionHours
  if (finalCategory === 'disposicion' && !finalDispositionHours) {
    throw Object.assign(new Error('Las horas de disposición son requeridas para esta categoría'), { statusCode: 422 })
  }

  const selectedPassengers = data.itineraryPassengerIds
    ? existing.itinerary.passengers.filter(passenger => data.itineraryPassengerIds!.includes(passenger.id))
    : null
  if (data.itineraryPassengerIds && selectedPassengers?.length !== data.itineraryPassengerIds.length) {
    throw Object.assign(new Error('Uno o más pasajeros no pertenecen a este servicio'), { statusCode: 422 })
  }
  if (data.rateGroupId) {
    const selectedRateGroup = await prisma.rateGroup.findUnique({
      where: { id: data.rateGroupId },
      select: { systemKey: true },
    })
    if (!selectedRateGroup) {
      throw Object.assign(new Error('El CORP seleccionado no existe'), { statusCode: 422 })
    }
    if (selectedRateGroup.systemKey !== null) {
      throw Object.assign(new Error('El tarifario seleccionado no es un CORP'), { statusCode: 422 })
    }
  }
  if (existing.category === 'foraneo' && data.budgetAmount !== undefined
      && String(data.budgetAmount ?? '') !== String(existing.budgetAmount ?? '')) {
    throw Object.assign(new Error('Edite el presupuesto desde Distancia recorrida y conceptos'), { statusCode: 422 })
  }
  if (data.category !== undefined && data.category !== existing.category && (data.category === 'foraneo' || existing.category === 'foraneo')) {
    const accepted = await prisma.serviceQuote.findFirst({ where: { itineraryId: existing.itineraryId, status: 'accepted' }, select: { id: true } })
    if (accepted) throw Object.assign(new Error('La categoría de una COT aceptada no puede cambiar'), { statusCode: 409 })
  }
  const rateGroupChanged = data.rateGroupId !== undefined
    && data.rateGroupId !== existing.itinerary.rateGroupId
  const primaryPassenger = selectedPassengers?.[0]
  const pickupStopId = selectedPassengers ? existing.stops?.[0]?.id : undefined
  const dropoffStopId = selectedPassengers ? existing.stops?.at(-1)?.id : undefined
  const existingAssignmentByPassenger = new Map(existing.passengerAssignments?.map(assignment => [
    assignment.itineraryPassengerId,
    assignment,
  ]) ?? [])

  const pickupChanged = data.pickup !== undefined && data.pickup !== existing.pickup
  const dropoffChanged = data.dropoff !== undefined && data.dropoff !== existing.dropoff
  const verifiedPickup = pickupChanged
    ? verifyGeocodingSelection({
        label: data.pickup!,
        lat: data.pickupLat,
        lng: data.pickupLng,
        placeId: data.pickupPlaceId,
        countryCode: data.pickupCountryCode,
        verificationToken: data.pickupVerificationToken,
      })
    : null
  const verifiedDropoff = dropoffChanged
    ? verifyGeocodingSelection({
        label: data.dropoff!,
        lat: data.dropoffLat,
        lng: data.dropoffLng,
        placeId: data.dropoffPlaceId,
        countryCode: data.dropoffCountryCode,
        verificationToken: data.dropoffVerificationToken,
      })
    : null

  const updated = await prisma.$transaction(async tx => {
    if (clientChanged || rateGroupChanged) {
      await tx.itinerary.update({
        where: { id: existing.itineraryId },
        data: {
          ...(clientChanged && {
            clientId: data.clientId,
            customerName: data.passengerName ?? existing.passengerName,
            customerEmail: data.passengerEmail === undefined
              ? existing.passengerEmail ?? refreshedFinancialTerms?.email
              : data.passengerEmail,
            customerPhone: data.passengerPhone === undefined
              ? existing.passengerPhone ?? refreshedFinancialTerms?.phone
              : data.passengerPhone,
            customerCompany: refreshedFinancialTerms?.commercialName ?? refreshedFinancialTerms?.name,
          }),
          rateGroupId: data.rateGroupId !== undefined
            ? data.rateGroupId
            : refreshedFinancialTerms?.rateGroupId ?? null,
        },
      })
    }

    const requestedMode = data.directCollectionMode ?? existing.itinerary.directCollectionMode
    if (data.directCollectionMode !== undefined || (requestedMode === 'at_end' && data.paymentType !== undefined)) {
      // Serialize scheme edits with final collection for the same itinerary.
      await tx.itinerary.update({ where: { id: existing.itineraryId }, data: { updatedAt: new Date() } })
      const siblings = await tx.reservation.findMany({
        where: { itineraryId: existing.itineraryId, archivedAt: null, status: { notIn: ['cancelled', 'no_show', 'merged'] } },
        select: { id: true, status: true, paymentType: true, service: { select: { id: true } } },
      })
      if (requestedMode !== existing.itinerary.directCollectionMode && siblings.some(row => !['pending', 'confirmed'].includes(row.status) || row.service)) {
        throw Object.assign(new Error('El esquema de cobro solo puede cambiar antes de asignar los tramos'), { statusCode: 409 })
      }
      if (requestedMode === 'at_end' && siblings.some(row => (row.id === id ? data.paymentType ?? row.paymentType : row.paymentType) !== 'direct')) {
        throw Object.assign(new Error('Todo al Final requiere Cobro Directo en todos los tramos'), { statusCode: 422 })
      }
      await tx.itinerary.update({ where: { id: existing.itineraryId }, data: { directCollectionMode: requestedMode } })
      if (requestedMode !== existing.itinerary.directCollectionMode) {
        await tx.auditLog.create({ data: {
          action: 'UPDATE', resource: 'itinerary', resourceId: existing.itineraryId, userId, ip: ip ?? undefined,
          payload: { previousDirectCollectionMode: existing.itinerary.directCollectionMode, directCollectionMode: requestedMode },
        } })
      }
    }

    const reservation = await tx.reservation.update({
      where: { id },
      data: {
        ...(data.category !== undefined && data.category !== existing.category && (data.category === 'foraneo' || existing.category === 'foraneo') && {
          budgetAmount: null, foraneoPricing: Prisma.DbNull, foraneoFinalPricing: Prisma.DbNull, pricingSnapshot: Prisma.DbNull, pricingStatus: 'requires_review' as const,
        }),
        ...(data.passengerName && { passengerName: data.passengerName }),
        ...(data.passengerPhone !== undefined && { passengerPhone: data.passengerPhone }),
        ...(data.passengerEmail !== undefined && { passengerEmail: data.passengerEmail }),
        ...(pickupChanged && {
          pickup: data.pickup!,
          pickupLat: verifiedPickup ? data.pickupLat : null,
          pickupLng: verifiedPickup ? data.pickupLng : null,
          pickupPlaceId: verifiedPickup?.placeId ?? null,
          pickupCountryCode: verifiedPickup?.countryCode ?? null,
        }),
        ...(dropoffChanged && {
          dropoff: data.dropoff!,
          dropoffLat: verifiedDropoff ? data.dropoffLat : null,
          dropoffLng: verifiedDropoff ? data.dropoffLng : null,
          dropoffPlaceId: verifiedDropoff?.placeId ?? null,
          dropoffCountryCode: verifiedDropoff?.countryCode ?? null,
        }),

        ...(data.passengers !== undefined && { passengers: data.passengers }),
        ...(data.luggage !== undefined && { luggage: data.luggage }),
        ...(data.notes !== undefined && { notes: data.notes }),
        ...(data.internalNotes !== undefined && { internalNotes: data.internalNotes }),
        ...(data.clientId !== undefined && { clientId: data.clientId }),
        ...(refreshedFinancialTerms && {
          vatRateSnapshot: refreshedFinancialTerms.vatRate,
          contractTypeSnapshot: refreshedFinancialTerms.contractType,
          tipAllowedSnapshot: refreshedFinancialTerms.tipAllowed,
        }),
        ...(data.category !== undefined && { category: data.category as never }),
        ...(data.requestedVehicleClass !== undefined && { requestedVehicleClass: data.requestedVehicleClass as never }),
        ...(data.dispositionHours !== undefined && { dispositionHours: data.dispositionHours }),
        ...(data.waitingHours !== undefined && { waitingHours: data.waitingHours }),
        ...(data.paymentType !== undefined && { paymentType: data.paymentType as never }),
        ...(data.budgetAmount !== undefined && !(data.category !== undefined && data.category !== existing.category && (data.category === 'foraneo' || existing.category === 'foraneo')) && {
          budgetAmount: data.budgetAmount === null ? null : new Prisma.Decimal(data.budgetAmount),
        }),

        ...(data.isMultiDay !== undefined && { isMultiDay: data.isMultiDay }),
        ...(selectedPassengers && primaryPassenger && {
          passengerId: primaryPassenger.passengerId,
          passengerName: primaryPassenger.name,
          passengerPhone: primaryPassenger.phone,
          passengerEmail: primaryPassenger.email,
          passengers: selectedPassengers.length,
          passengerAssignments: {
            deleteMany: {},
            createMany: {
              data: selectedPassengers.map(passenger => ({
                itineraryPassengerId: passenger.id,
                pickupStopId: existingAssignmentByPassenger.get(passenger.id)?.pickupStopId ?? pickupStopId,
                dropoffStopId: existingAssignmentByPassenger.get(passenger.id)?.dropoffStopId ?? dropoffStopId,
              })),
            },
          },
        }),
        ...((data.paymentType !== undefined || data.budgetAmount !== undefined || data.scheduledAt !== undefined) && {
          advanceOverrideAt: null,
          advanceOverrideById: null,
          advanceOverrideReason: null,
        }),
      },
      select: reservationDetailSelect,
    })

    if (data.dropoff && data.dropoff !== existing.dropoff) {
      await createReservationEvent(tx, {
        reservationId: id,
        type: 'destination_changed',
        source: 'ops',
        actorUserId: userId,
        previousValue: existing.dropoff,
        newValue: data.dropoff,
      })
    }
    return withItinerary(reservation)
  })

  await writeAuditLog('UPDATE', id, userId, ip, { fields: Object.keys(data) } satisfies Prisma.InputJsonObject)
  if (isPrepaidPaymentType(existing.paymentType) || isPrepaidPaymentType(updated.paymentType)) {
    await syncPaymentRequestForReservation(id, userId, ip, false)
  }

  emitToOps('reservation:updated', {
    id: updated.id,
    folio: updated.folio,
    fields: Object.keys(data),
  })
  if (
    data.budgetAmount !== undefined
    || data.paymentType !== undefined
    || data.clientId !== undefined
  ) {
    try { await evaluateCreditForReservations([id]) } catch { /* advisory only */ }
  }

  return updated
}

export async function confirmReservation(id: string, userId: string, ip: string | null) {
  const existing = await prisma.reservation.findUnique({
    where: { id },
    select: { itineraryId: true, requestDraft: true },
  })
  if (!existing) throw Object.assign(new Error('Reservation not found'), { statusCode: 404 })
  if (existing.requestDraft) throw Object.assign(new Error('La SOL se confirma al aprobar su cotización'), { statusCode: 409 })
  await confirmItineraryDesign(existing.itineraryId, userId, ip)
  return getReservation(id)
}

// Ops selects the direct-payment method before quote publication. The monetary
// amount is immutable quote data and is never captured through this command.
export async function setDirectPaymentMethod(
  id: string,
  paymentMethod: DirectPaymentMethod,
  userId: string,
  ip: string | null,
) {
  const existing = await prisma.reservation.findUnique({
    where: { id },
    select: {
      authorizedPaymentMethod: true,
      paymentType: true,
      service: { select: { id: true } },
      itinerary: {
        select: {
          serviceQuotes: {
            where: { status: 'accepted', lines: { some: { reservationId: id } } },
            take: 1,
            select: {
              id: true,
              schemaVersion: true,
              lines: {
                where: { reservationId: id },
                take: 1,
                select: { id: true, paymentMethod: true },
              },
            },
          },
        },
      },
    },
  })
  if (!existing) throw Object.assign(new Error('Reservation not found'), { statusCode: 404 })
  if (existing.paymentType !== 'direct') {
    throw Object.assign(
      new Error('La forma de pago solo se define para cobros directos'),
      { statusCode: 422 },
    )
  }
  if (existing.service) {
    throw Object.assign(
      new Error('No se puede modificar la forma de pago: el cobro ya fue registrado'),
      { statusCode: 409 },
    )
  }
  const acceptedQuote = existing.itinerary.serviceQuotes[0] ?? null
  const acceptedQuoteLine = acceptedQuote?.lines[0] ?? null
  const legacyLineCanBeCompleted = Boolean(
    acceptedQuote
    && acceptedQuote.schemaVersion < 2
    && acceptedQuoteLine
    && !acceptedQuoteLine.paymentMethod,
  )
  if (acceptedQuote && !legacyLineCanBeCompleted) {
    throw Object.assign(
      new Error('No se puede modificar la forma de pago de una cotización aceptada'),
      { statusCode: 409 },
    )
  }
  if (existing.authorizedPaymentMethod === paymentMethod && !legacyLineCanBeCompleted) return getReservation(id)

  const now = new Date()
  const updated = await prisma.$transaction(async tx => {
    const reservation = await tx.reservation.update({
      where: { id },
      data: {
        authorizedPaymentMethod: paymentMethod,
        authorizedAt: now,
        authorizedById: userId,
      },
      select: reservationDetailSelect,
    })
    if (legacyLineCanBeCompleted && acceptedQuoteLine) {
      await tx.serviceQuoteLine.update({
        where: { id: acceptedQuoteLine.id },
        data: { paymentMethod },
      })
    }
    await createReservationEvent(tx, {
      reservationId: id,
      type: 'direct_payment_method_set',
      source: 'ops',
      actorUserId: userId,
      previousValue: existing.authorizedPaymentMethod,
      newValue: paymentMethod,
      metadata: acceptedQuote && legacyLineCanBeCompleted
        ? { legacyAcceptedQuoteId: acceptedQuote.id }
        : undefined,
    })
    await tx.auditLog.create({
      data: {
        action: 'UPDATE',
        resource: 'reservation',
        resourceId: id,
        userId,
        ip: ip ?? undefined,
        payload: {
          authorizedPaymentMethod: paymentMethod,
          previousAuthorizedPaymentMethod: existing.authorizedPaymentMethod,
          legacyAcceptedQuoteId: acceptedQuote && legacyLineCanBeCompleted ? acceptedQuote.id : null,
        },
      },
    })
    return withItinerary(reservation)
  })

  emitToOps('reservation:direct_payment_method_set', {
    id,
    paymentMethod,
    timestamp: now.toISOString(),
  })

  return updated
}

export async function assignReservation(
  id: string,
  data: AssignPayload,
  userId: string,
  ip: string | null,
) {
  const existing = await prisma.reservation.findUnique({
    where: { id },
    select: {
      requestDraft: true,
      itinerary: { select: { directCollectionMode: true, commercialDraft: true } },
      status: true,
      operationalStatus: true,
      scheduledAt: true,
      scheduledEndAt: true,
      driverId: true,
      vehicleId: true,
      driver: { select: { name: true } },
      vehicle: { select: { plate: true } },
      passengerToken: true,
      passengerTokenExpiresAt: true,
      folio: true,
      passengers: true,
      stops: { orderBy: { sequence: 'asc' }, select: { id: true } },
      passengerAssignments: { select: { pickupStopId: true, dropoffStopId: true } },
    },
  })
  if (!existing) throw Object.assign(new Error('Reservation not found'), { statusCode: 404 })
  if (existing.requestDraft) throw Object.assign(new Error('Una SOL no puede recibir asignación operativa'), { statusCode: 409 })
  if (existing.itinerary?.commercialDraft && existing.passengerAssignments.length !== existing.passengers) {
    throw Object.assign(new Error('Complete el manifiesto de pasajeros antes de asignar esta cotización aceptada'), { statusCode: 422 })
  }

  const firstAssignment = existing.status === 'confirmed'
  const reassignment = existing.status === 'assigned'
    && ['assigned', 'en_route_pickup'].includes(existing.operationalStatus ?? '')
  if (!firstAssignment && !reassignment) {
    throw Object.assign(new Error('Reservation cannot be assigned or reassigned at this stage'), {
      statusCode: 422,
    })
  }

  const driver = await prisma.driver.findUnique({
    where: { id: data.driverId },
    select: { id: true, name: true, status: true },
  })
  if (!driver) throw Object.assign(new Error('Driver not found'), { statusCode: 404 })
  if (data.driverId !== existing.driverId && driver.status !== 'available') {
    throw Object.assign(new Error('Driver is not available for assignment'), { statusCode: 409 })
  }

  const vehicle = await prisma.vehicle.findUnique({
    where: { id: data.vehicleId },
    select: {
      status: true,
      plate: true,
      capacity: true,
    },
  })
  if (!vehicle) throw Object.assign(new Error('Vehicle not found'), { statusCode: 404 })
  let onboard = 0
  let peakOccupancy = 0
  for (const stop of existing.stops) {
    onboard -= existing.passengerAssignments.filter(assignment => assignment.dropoffStopId === stop.id).length
    onboard += existing.passengerAssignments.filter(assignment => assignment.pickupStopId === stop.id).length
    peakOccupancy = Math.max(peakOccupancy, onboard)
  }
  if (peakOccupancy === 0) peakOccupancy = existing.passengers
  if (vehicle.capacity < peakOccupancy) {
    throw Object.assign(
      new Error(`La unidad admite ${vehicle.capacity} pasajeros y la ruta requiere ${peakOccupancy}`),
      { statusCode: 409 },
    )
  }
  if (
    data.vehicleId !== existing.vehicleId
    && vehicle.status !== 'available'
  ) {
    throw Object.assign(new Error('Vehicle is not available for assignment'), { statusCode: 409 })
  }

  const assignmentInterval = reservationInterval(existing.scheduledAt, existing.scheduledEndAt)
  const patrimonialVehicleConflict = await findVehiclePatrimonialConflict(
    data.vehicleId, assignmentInterval,
  )
  if (patrimonialVehicleConflict) {
    throw Object.assign(new Error(
      `La unidad tiene una intervención patrimonial en ${patrimonialVehicleConflict.destination ?? 'destino pendiente'} desde ${formatResourceConflictTime(patrimonialVehicleConflict.startedAt)}`,
    ), { statusCode: 409 })
  }
  const patrimonialDriverConflict = await findDriverPatrimonialConflict(
    data.driverId, assignmentInterval,
  )
  if (patrimonialDriverConflict) {
    const movement = patrimonialDriverConflict.movement === 'dropoff' ? 'entrega' : 'recogida'
    throw Object.assign(new Error(
      `El chofer tiene una ${movement} patrimonial en ${patrimonialDriverConflict.destination ?? 'destino pendiente'}`,
    ), { statusCode: 409 })
  }

  // Non-blocking: warn (don't crash) on driver/vehicle schedule overlap — client
  // explicitly wants multi-assignment to remain possible with a preventive alert.
  const conflicts = await findSchedulingConflicts({
    driverId: data.driverId,
    vehicleId: data.vehicleId,
    scheduledAt: existing.scheduledAt,
    scheduledEndAt: existing.scheduledEndAt,
    excludeReservationId: id,
  })
  const warnings = buildConflictWarnings(conflicts, data.driverId, data.vehicleId)

  const passengerToken = existing.passengerToken ?? crypto.randomBytes(32).toString('hex')
  const passengerTokenExpiresAt = existing.passengerTokenExpiresAt
    ?? new Date(existing.scheduledAt.getTime() + 48 * 60 * 60 * 1000)
  const nextOperationalStatus = existing.operationalStatus ?? 'assigned'
  const resourcesActive = nextOperationalStatus === 'en_route_pickup'

  const updated = await prisma.$transaction(async tx => {
    const reservation = await tx.reservation.update({
      where: { id, ...(existing.itinerary?.directCollectionMode === 'at_end'
        ? { status: existing.status, operationalStatus: existing.operationalStatus } : {}) },
      data: {
        status: resourcesActive ? 'in_progress' : 'assigned',
        operationalStatus: nextOperationalStatus,
        driverId: data.driverId,
        vehicleId: data.vehicleId,
        ...(existing.driverId !== data.driverId ? { driverConfirmedAt: null } : {}),
        passengerToken,
        passengerTokenExpiresAt,
      },
      select: reservationDetailSelect,
    }).catch(error => {
      if ((error as { code?: string }).code === 'P2025') throw Object.assign(new Error('El tramo cambió o fue cancelado. Recargue el servicio.'), { statusCode: 409 })
      throw error
    })

    if (existing.driverId && existing.driverId !== data.driverId) {
      await tx.driver.update({ where: { id: existing.driverId }, data: { status: 'available' } })
    }
    if (existing.driverId !== data.driverId) {
      // Atomic compare-and-swap: only claims the driver if it's still available at
      // commit time. Closes the TOCTOU gap from the findUnique check above — two
      // concurrent assignments targeting the same driver can no longer both succeed.
      const claimedDriver = await tx.driver.updateMany({
        where: { id: data.driverId, status: 'available' },
        data: { status: resourcesActive ? 'busy' : 'available' },
      })
      if (claimedDriver.count === 0) {
        throw Object.assign(new Error('Driver is not available for assignment'), { statusCode: 409 })
      }
    } else {
      await tx.driver.update({
        where: { id: data.driverId },
        data: { status: resourcesActive ? 'busy' : 'available' },
      })
    }

    if (existing.vehicleId && existing.vehicleId !== data.vehicleId) {
      const oldPatrimonialBlock = await findCurrentVehicleImmediateHold(existing.vehicleId, tx)
      await tx.vehicle.update({
        where: { id: existing.vehicleId },
        data: { status: oldPatrimonialBlock ? 'maintenance' : 'available' },
      })
    }
    if (existing.vehicleId !== data.vehicleId) {
      const newVehiclePatrimonialBlock = await findVehiclePatrimonialConflict(
        data.vehicleId, assignmentInterval, undefined, tx,
      )
      if (newVehiclePatrimonialBlock) {
        throw Object.assign(new Error('Vehicle is not available for assignment'), { statusCode: 409 })
      }
      // Same atomic compare-and-swap as the driver claim above.
      const claimedVehicle = await tx.vehicle.updateMany({
        where: { id: data.vehicleId, status: 'available' },
        data: { status: resourcesActive ? 'in_service' : 'available' },
      })
      if (claimedVehicle.count === 0) {
        throw Object.assign(new Error('Vehicle is not available for assignment'), { statusCode: 409 })
      }
    } else {
      await tx.vehicle.update({
        where: { id: data.vehicleId },
        data: { status: resourcesActive ? 'in_service' : 'available' },
      })
    }

    if (existing.driverId !== data.driverId) {
      await createReservationEvent(tx, {
        reservationId: id,
        type: existing.driverId ? 'driver_reassigned' : 'driver_assigned',
        source: 'ops',
        actorUserId: userId,
        previousValue: existing.driver?.name,
        newValue: driver.name,
        metadata: {
          previousDriverId: existing.driverId,
          newDriverId: data.driverId,
        },
      })
    }
    if (existing.vehicleId !== data.vehicleId) {
      await createReservationEvent(tx, {
        reservationId: id,
        type: existing.vehicleId ? 'vehicle_reassigned' : 'vehicle_assigned',
        source: 'ops',
        actorUserId: userId,
        previousValue: existing.vehicle?.plate,
        newValue: vehicle.plate,
        metadata: {
          previousVehicleId: existing.vehicleId,
          newVehicleId: data.vehicleId,
        },
      })
    }
    if (!existing.operationalStatus) {
      await createReservationEvent(tx, {
        reservationId: id,
        type: 'operational_status_changed',
        source: 'ops',
        actorUserId: userId,
        newValue: 'assigned',
      })
    }
    await tx.auditLog.create({
      data: {
        action: 'UPDATE',
        resource: 'reservation',
        resourceId: id,
        userId,
        ip: ip ?? undefined,
        payload: {
          status: resourcesActive ? 'in_progress' : 'assigned',
          operationalStatus: nextOperationalStatus,
          driverId: data.driverId,
          vehicleId: data.vehicleId,
          ...(existing.driverId !== data.driverId ? { driverConfirmedAt: null } : {}),
        },
      },
    })
    return withItinerary(reservation)
  })

  emitToOps('reservation:status_changed', {
    id: updated.id,
    folio: updated.folio,
    from: existing.status,
    to: updated.status,
    operationalStatus: updated.operationalStatus,
    driverId: data.driverId,
    vehicleId: data.vehicleId,
    timestamp: new Date().toISOString(),
  })

  if (existing.driverId && existing.driverId !== data.driverId) {
    const previousDriverUser = await prisma.user.findFirst({
      where: { driverId: existing.driverId },
      select: { id: true },
    })
    if (previousDriverUser) {
      emitToDriver(previousDriverUser.id, 'trip:unassigned', {
        id: updated.id,
        folio: updated.folio,
      })
    }
  }

  // Notify the assigned driver in real time
  const driverUser = await prisma.user.findFirst({
    where: { driverId: data.driverId },
    select: { id: true },
  })
  if (driverUser) {
    emitToDriver(driverUser.id, 'trip:assigned', {
      id: updated.id,
      folio: updated.folio,
      passengerName: updated.passengerName,
      pickup: updated.pickup,
      dropoff: updated.dropoff,
      scheduledAt: updated.scheduledAt,
    })
  }

  return { ...updated, warnings }
}

export async function startReservation(id: string, userId: string, ip: string | null) {
  void ip
  return transitionOperationalStatus({
    reservationId: id,
    nextStatus: 'en_route_pickup',
    userId,
    source: 'ops',
    allowBackward: false,
    driverOwnedOnly: false,
  })
}

export async function completeReservation(
  id: string,
  data: CompleteReservationPayload,
  userId: string,
  ip: string | null,
) {
  const existing = await prisma.reservation.findUnique({
    where: { id },
    select: {
      requestDraft: true, status: true, operationalStatus: true, paymentType: true, budgetAmount: true, category: true, scheduledAt: true, completedAt: true, updatedAt: true, creditAgreement: true, clientId: true,
      vatRateSnapshot: true, contractTypeSnapshot: true, tipAllowedSnapshot: true,
      service: { select: { id: true } },
      client: { select: { creditDays: true, rateGroupId: true } },
      itinerary: { select: { rateGroupId: true, directCollectionMode: true } },
      vehicle: { select: { capacity: true } },
    },
  })
  if (!existing) throw Object.assign(new Error('Reservation not found'), { statusCode: 404 })
  if (existing.requestDraft) throw Object.assign(new Error('La SOL no admite estados operativos de reservación'), { statusCode: 409 })
  if (existing.paymentType === 'direct' && existing.itinerary?.directCollectionMode === 'at_end') {
    throw Object.assign(new Error('Todo al Final: registre el cobro conjunto desde el último tramo en la app del conductor.'), { statusCode: 422 })
  }
  if (existing.status !== 'completed' || existing.operationalStatus !== 'completed') {
    throw Object.assign(new Error('Service must be operationally completed before financial close'), {
      statusCode: 422,
    })
  }
  if (existing.service) {
    throw Object.assign(new Error('Financial close already exists for this service'), { statusCode: 409 })
  }

  const foraneoClose = existing.category === 'foraneo' ? await getForaneoClosePricing(id) : null
  const fare = new Prisma.Decimal(foraneoClose?.chargeSubtotal ?? foraneoClose?.subtotal ?? data.fare)
  if (foraneoClose && !fare.equals(data.fare)) throw Object.assign(new Error('El importe foráneo cambió; recargue antes de confirmar el cierre'), { statusCode: 409 })
  const hasFinancialSnapshot = existing.contractTypeSnapshot != null && existing.vatRateSnapshot != null
  const tipSelection = resolveTipSelection({
    subtotal: fare,
    submittedTip: data.tip,
    tipPercent: data.tipPercent,
    contractType: existing.contractTypeSnapshot ?? 'without_service',
    tipAllowed: existing.tipAllowedSnapshot ?? true,
    requiresPercent: hasFinancialSnapshot && existing.paymentType !== 'direct',
  })
  const now = new Date()
  // Direct-payment trips are collected on the spot at close time. CxC and
  // courtesy trips both get scheduled for collection based on the client's
  // credit terms — courtesy only changes the default billed amount (pre-filled
  // $0 in the UI, editable), not the collection mechanics.
  const paidAt = existing.paymentType === 'direct' ? now : null
  const zeroCourtesy = existing.paymentType === 'courtesy' && fare.equals(0) && tipSelection.tip.equals(0)
  const creditTerms = creditTermsAtClose(existing.completedAt, existing.client?.creditDays ?? 0,
    existing.paymentType !== 'direct' && !zeroCourtesy && !isPrepaidPaymentType(existing.paymentType), existing.creditAgreement, existing.clientId)

  // Presupuesto + WT snapshot for this close — `data.fare` is whatever ops
  // confirmed/edited in the UI (never recalculated here), but this snapshot
  // is the only reliable record of what the WT cost actually was at close
  // time, since ops may have overridden the suggested fare.
  const snapshot = await getFinancialCloseSnapshot({
    reservationId: id,
    budgetAmount: existing.budgetAmount,
    category: existing.category,
    rateGroupId: existing.itinerary?.rateGroupId ?? existing.client?.rateGroupId ?? null,
    vehicleCapacity: existing.vehicle?.capacity ?? null,
  })

  const updated = await prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM reservations WHERE id = ${id}::uuid FOR UPDATE`
    const current = await tx.reservation.findUniqueOrThrow({ where: { id }, select: { updatedAt: true, service: { select: { id: true } } } })
    if (current.service || current.updatedAt.getTime() !== existing.updatedAt.getTime()) {
      throw Object.assign(new Error('La reservación cambió. Recargue antes de confirmar el cierre.'), { statusCode: 409 })
    }
    await createFinancialCloseRecords(tx, {
      reservationId: id,
      fare,
      tip: tipSelection.tip,
      tipPercent: tipSelection.tipPercent,
      scheduledAt: existing.scheduledAt ?? new Date(),
      vatRate: existing.vatRateSnapshot ?? 'standard_16',
      contractType: existing.contractTypeSnapshot ?? 'without_service',
      paymentMethod: data.paymentMethod,
      paymentType: existing.paymentType,
      paidAt,
      scheduledCollectionAt: creditTerms.scheduledCollectionAt,
      startOdometer: data.startOdometer,
      endOdometer: data.endOdometer,
      notes: data.notes,
      source: 'ops',
      userId,
      ip,
      snapshot: { ...snapshot, creditTermsAtClose: creditTerms.creditTermsAtClose },
    })
    const reservation = await tx.reservation.findUniqueOrThrow({
      where: { id },
      select: reservationDetailSelect,
    })
    return withItinerary(reservation)
  })

  emitToOps('reservation:financial_closed', {
    id,
    total: Number(updated.service?.total ?? 0),
    timestamp: new Date().toISOString(),
  })
  emitDashboardUpdate('reservation:financial_closed')
  try { await evaluateCreditForReservations([id]) } catch { /* advisory only */ }

  return updated
}

export async function markServiceCollected(
  reservationId: string,
  userId: string,
  ip: string | null,
) {
  const service = await prisma.service.findUnique({
    where: { reservationId },
    select: {
      id: true,
      paidAt: true,
      reservation: { select: { paymentType: true, manuallyRegularizedAt: true } },
      _count: { select: { passengerAllocations: true } },
    },
  })
  if (!service) throw Object.assign(new Error('Financial close not found for this reservation'), { statusCode: 404 })
  if (service.reservation?.manuallyRegularizedAt) throw Object.assign(new Error('Registre el cobro desde Regularización o Facturación, con fecha e importe reales'), { statusCode: 409 })
  if (service.paidAt) throw Object.assign(new Error('Payment already collected'), { statusCode: 409 })
  if (service.reservation.paymentType !== 'direct' && service._count.passengerAllocations > 0) {
    throw Object.assign(
      new Error('Registre el pago desde la factura correspondiente; el tramo puede contener saldos de distintos pasajeros'),
      { statusCode: 409 },
    )
  }

  const paidAt = new Date()

  const updated = await prisma.$transaction(async tx => {
    await tx.service.update({
      where: { reservationId },
      data: { paidAt },
    })
    await createReservationEvent(tx, {
      reservationId,
      type: 'payment_collected',
      source: 'ops',
      actorUserId: userId,
      newValue: paidAt.toISOString(),
    })
    await tx.auditLog.create({
      data: {
        action: 'UPDATE',
        resource: 'reservation',
        resourceId: reservationId,
        userId,
        ip: ip ?? undefined,
        payload: { paymentCollected: true, paidAt: paidAt.toISOString() },
      },
    })
    const reservation = await tx.reservation.findUniqueOrThrow({
      where: { id: reservationId },
      select: reservationDetailSelect,
    })
    return withItinerary(reservation)
  })

  emitToOps('reservation:payment_collected', { id: reservationId, paidAt: paidAt.toISOString() })
  emitDashboardUpdate('reservation:payment_collected')

  return updated
}

export async function cancelReservation(
  id: string,
  reason: string,
  userId: string,
  ip: string | null,
) {
  return transitionStatus(id, 'cancelled', userId, ip, {
    cancelledAt: new Date(),
    cancellationReason: reason,
  })
}

export async function noShowReservation(
  id: string,
  userId: string,
  ip: string | null,
) {
  return transitionStatus(id, 'no_show', userId, ip, {
    cancelledAt: new Date(),
    cancellationReason: 'Pasajero no se presentó',
  })
}

// ---- Internal helpers ----

async function transitionStatus(
  id: string,
  next: ReservationStatus,
  userId: string,
  ip: string | null,
  extra: Record<string, unknown> = {},
) {
  const existing = await prisma.reservation.findUnique({
    where: { id },
    select: {
      requestDraft: true,
      status: true,
      operationalStatus: true,
      folio: true,
      driverId: true,
      vehicleId: true,
    },
  })
  if (!existing) throw Object.assign(new Error('Reservation not found'), { statusCode: 404 })
  if (existing.requestDraft) throw Object.assign(new Error('La SOL no admite estados operativos de reservación'), { statusCode: 409 })

  const from = existing.status as ReservationStatus
  assertValidTransition(from, next)

  const terminal = next === 'cancelled' || next === 'no_show'
  const updated = await prisma.$transaction(async tx => {
    const reservation = await tx.reservation.update({
      where: { id },
      data: {
        status: next as never,
        ...(terminal && { operationalStatus: 'cancelled' }),
        ...extra,
      },
      select: reservationDetailSelect,
    })

    if (terminal) {
      if (existing.driverId) {
        await tx.driver.update({
          where: { id: existing.driverId },
          data: { status: 'available' },
        })
      }
      if (existing.vehicleId) {
        const patrimonialBlock = await findCurrentVehicleImmediateHold(existing.vehicleId, tx)
        await tx.vehicle.update({
          where: { id: existing.vehicleId },
          data: { status: patrimonialBlock ? 'maintenance' : 'available' },
        })
      }
      await createReservationEvent(tx, {
        reservationId: id,
        type: next === 'no_show' ? 'service_no_show' : 'service_cancelled',
        source: 'ops',
        actorUserId: userId,
        previousValue: existing.operationalStatus ?? existing.status,
        newValue: next === 'no_show' ? 'no_show' : 'cancelled',
        reason: String((extra as Record<string, unknown>).cancellationReason ?? ''),
      })
    }
    await tx.auditLog.create({
      data: {
        action: 'UPDATE',
        resource: 'reservation',
        resourceId: id,
        userId,
        ip: ip ?? undefined,
        payload: { status: next },
      },
    })
    return withItinerary(reservation)
  })

  emitToOps('reservation:status_changed', {
    id,
    folio: existing.folio,
    from,
    to: next,
    timestamp: new Date().toISOString(),
  })
  emitDashboardUpdate('reservation:status_changed')

  // Notify passenger in real time for relevant status changes
  if (next === 'in_progress' || next === 'completed' || next === 'cancelled') {
    emitToPassenger(id, 'trip:status_changed', {
      status: next,
      ...(next === 'cancelled' && { reason: (extra as Record<string, unknown>).cancellationReason ?? null }),
      timestamp: new Date().toISOString(),
    })
  }

  // Notify the driver if the trip is cancelled while they were assigned
  if (next === 'cancelled' && existing.driverId) {
    const driverUser = await prisma.user.findFirst({
      where: { driverId: existing.driverId },
      select: { id: true },
    })
    if (driverUser) {
      emitToDriver(driverUser.id, 'trip:cancelled', { id, folio: existing.folio })
    }
  }

  return updated
}
