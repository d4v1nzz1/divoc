import crypto from 'crypto'
import { Prisma, prisma } from '@divoc/db'
import type {
  DesignReservationRequestPayload,
  PublicReservationRequestPayload,
  RejectReservationRequestPayload,
  ReservationRequestStatus,
} from '@divoc/shared-types'
import { emitDashboardUpdate, emitToReservationsTeam } from '../realtime/socket'
import { notificationSelect } from './notifications.service'
import { reservationsTeamEmail } from './microsoft-graph-email.service'
import { triggerReservationRequestEmailProcessing } from './reservation-request-email-deliveries.service'
import { createReservationsBulk } from './reservations.service'
import { priceClientRequestSegment } from './client-request-pricing.service'
import { STANDARD_RATE_GROUP_KEY } from './rate-groups.service'
import { getItinerary } from './itineraries.service'

const BUSINESS_TIME_ZONE = 'America/Ciudad_Juarez'

const publicRequestSelect = {
  id: true,
  folio: true,
  status: true,
  receivedAt: true,
} as const

function publicRequestResult(request: {
  id: string
  folio: string
  status: ReservationRequestStatus
  receivedAt: Date
}) {
  return {
    id: request.id,
    folio: request.folio,
    status: request.status,
    receivedAt: request.receivedAt,
  }
}

function canManageRequest(role: string, email: string): boolean {
  void email
  return role === 'admin' || role === 'ops' || role === 'coordinador'
}

const requestDetailSelect = {
  id: true,
  folio: true,
  status: true,
  origin: true,
  passengerName: true,
  passengerPhone: true,
  passengerEmail: true,
  pickup: true,
  dropoff: true,
  scheduledAt: true,
  passengers: true,
  luggage: true,
  flightNumber: true,
  company: true,
  notes: true,
  locale: true,
  receivedAt: true,
  rejectionReason: true,
  rejectedAt: true,
  itineraryId: true,
  client: { select: { id: true, name: true, commercialName: true } },
  aliases: { orderBy: { createdAt: 'asc' as const }, select: { folio: true, reason: true } },
  requestPassengers: {
    orderBy: { sequence: 'asc' as const },
    select: { id: true, key: true, passengerId: true, name: true, phone: true, email: true, sequence: true },
  },
  segments: {
    orderBy: { sequence: 'asc' as const },
    select: {
      id: true, sequence: true, passengerName: true, pickup: true, pickupLat: true, pickupLng: true,
      pickupPlaceId: true, pickupCountryCode: true, dropoff: true, dropoffLat: true, dropoffLng: true,
      dropoffPlaceId: true, dropoffCountryCode: true, scheduledAt: true, scheduledEndAt: true,
      category: true, requestedVehicleClass: true, dispositionHours: true, waitingHours: true,
      passengers: true, luggage: true, notes: true, internalNotes: true, paymentType: true,
      budgetAmount: true, pricingStatus: true, pricingSnapshot: true, draftAuthorizedAmount: true,
      draftAuthorizedPaymentMethod: true, draftReservationId: true,
      assignments: { select: { requestPassengerId: true } },
    },
  },
  resultReservations: {
    where: { requestDraft: false, archivedAt: null },
    orderBy: { itinerarySequence: 'asc' as const },
    select: { id: true, folio: true, status: true, confirmedAt: true },
  },
  notifications: {
    where: { type: { in: ['public_reservation_request', 'client_service_request'] as Array<'public_reservation_request' | 'client_service_request'> } },
    orderBy: { createdAt: 'desc' as const },
    take: 1,
    select: { id: true, status: true, claimedById: true },
  },
} as const

export async function getReservationRequestForDesign(id: string, role: string, email: string) {
  if (role !== 'admin' && role !== 'ops' && role !== 'coordinador') throw Object.assign(new Error('Forbidden'), { statusCode: 403 })
  const request = await prisma.reservationRequest.findFirst({
    where: {
      OR: [
        ...(id.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i) ? [{ id }] : []),
        { folio: id },
        { aliases: { some: { folio: id } } },
      ],
    },
    select: requestDetailSelect,
  })
  if (!request) throw Object.assign(new Error('Solicitud no encontrada'), { statusCode: 404 })
  const auditTrail = await prisma.auditLog.findMany({
    where: { resource: 'reservation_request', resourceId: request.id },
    orderBy: { timestamp: 'desc' },
    take: 100,
    select: {
      id: true, action: true, timestamp: true, payload: true,
      user: { select: { id: true, name: true, email: true } },
      userEmail: true,
    },
  })
  return { ...request, auditTrail }
}

export async function listReservationRequests(filters: {
  status?: ReservationRequestStatus
  origin?: 'cdivoc_web' | 'client_portal' | 'legacy_web'
  clientId?: string
  search?: string
  from?: string
  to?: string
  page: number
  limit: number
}) {
  const where: Prisma.ReservationRequestWhereInput = {
    ...(filters.status && { status: filters.status }),
    ...(filters.origin && { origin: filters.origin }),
    ...(filters.clientId && { clientId: filters.clientId }),
    ...(filters.from || filters.to ? {
      receivedAt: {
        ...(filters.from && { gte: new Date(filters.from) }),
        ...(filters.to && { lte: new Date(filters.to) }),
      },
    } : {}),
    ...(filters.search ? {
      OR: [
        { folio: { contains: filters.search, mode: 'insensitive' } },
        { aliases: { some: { folio: { contains: filters.search, mode: 'insensitive' } } } },
        { passengerName: { contains: filters.search, mode: 'insensitive' } },
        { passengerEmail: { contains: filters.search, mode: 'insensitive' } },
        { company: { contains: filters.search, mode: 'insensitive' } },
        { client: { name: { contains: filters.search, mode: 'insensitive' } } },
      ],
    } : {}),
  }
  const select = {
    id: true,
    folio: true,
    status: true,
    origin: true,
    passengerName: true,
    passengerEmail: true,
    company: true,
    pickup: true,
    dropoff: true,
    scheduledAt: true,
    receivedAt: true,
    itineraryId: true,
    client: { select: { id: true, name: true, commercialName: true } },
    aliases: { select: { folio: true } },
    _count: { select: { segments: true, resultReservations: { where: { requestDraft: false, archivedAt: null } } } },
  } as const
  const [total, data] = await prisma.$transaction([
    prisma.reservationRequest.count({ where }),
    prisma.reservationRequest.findMany({
      where,
      select,
      orderBy: { receivedAt: 'desc' },
      skip: (filters.page - 1) * filters.limit,
      take: filters.limit,
    }),
  ])
  return { data, meta: { page: filters.page, limit: filters.limit, total, totalPages: Math.ceil(total / filters.limit) } }
}

export async function cancelReservationRequest(
  id: string,
  reason: string,
  actor: { id: string; role: string; email: string },
  ip: string | null,
) {
  if (!canManageRequest(actor.role, actor.email)) throw Object.assign(new Error('Forbidden'), { statusCode: 403 })
  const request = await prisma.reservationRequest.findUnique({ where: { id }, select: { id: true, status: true } })
  if (!request) throw Object.assign(new Error('Solicitud no encontrada'), { statusCode: 404 })
  if (request.status === 'cancelled') return getReservationRequestForDesign(id, actor.role, actor.email)
  if (request.status === 'converted') throw Object.assign(new Error('La solicitud ya fue convertida; cancele las RSV resultantes'), { statusCode: 409 })
  const now = new Date()
  await prisma.$transaction(async tx => {
    await tx.reservationRequest.update({
      where: { id },
      data: { status: 'cancelled', cancelledAt: now, cancellationReason: reason },
    })
    await tx.notification.updateMany({
      where: { reservationRequestId: id, status: { not: 'resolved' } },
      data: { status: 'resolved', resolvedAt: now, resolvedById: actor.id, resolutionCode: 'request_cancelled', resolutionNote: reason },
    })
    await tx.auditLog.create({
      data: {
        action: 'UPDATE', resource: 'reservation_request', resourceId: id, userId: actor.id, ip: ip ?? undefined,
        payload: { operation: 'cancel', reason } satisfies Prisma.InputJsonObject,
      },
    })
  })
  emitDashboardUpdate('reservation-request:cancelled')
  return getReservationRequestForDesign(id, actor.role, actor.email)
}

export async function designReservationRequest(
  id: string,
  data: DesignReservationRequestPayload,
  actor: { id: string; role: string; email: string },
  ip: string | null,
) {
  if (!canManageRequest(actor.role, actor.email)) throw Object.assign(new Error('Forbidden'), { statusCode: 403 })
  const request = await prisma.reservationRequest.findUnique({ where: { id }, select: requestDetailSelect })
  if (!request) throw Object.assign(new Error('Solicitud no encontrada'), { statusCode: 404 })
  if (request.status === 'converted' && request.itineraryId) return getItinerary(request.itineraryId)
  if (request.status !== 'in_review') throw Object.assign(new Error('Tome la solicitud antes de diseñarla'), { statusCode: 409 })
  const notification = request.notifications[0]
  if (!notification || notification.status !== 'in_progress') {
    throw Object.assign(new Error('La alerta de la solicitud no está en gestión'), { statusCode: 409 })
  }
  if (notification.claimedById !== actor.id && actor.role !== 'admin') {
    throw Object.assign(new Error('Solo quien tomó la solicitud puede diseñarla'), { statusCode: 409 })
  }

  let rateGroup: { id: string; name: string; systemKey: string | null } | null
  if (data.clientId) {
    const client = await prisma.client.findFirst({
      where: { id: data.clientId, active: true },
      select: { id: true },
    })
    if (!client) throw Object.assign(new Error('Cliente registrado no encontrado o inactivo'), { statusCode: 404 })
  }
  const selectedRateGroup = data.rateGroupId ? await prisma.rateGroup.findUnique({
    where: { id: data.rateGroupId },
    select: { id: true, name: true, systemKey: true, _count: { select: { rates: { where: { currency: 'MXN' } } } } },
  }) : null
  if (!data.rateGroupId && data.reservations.some(row => row.category !== 'foraneo')) throw Object.assign(new Error('Seleccione CORP para los tramos tarifados'), { statusCode: 422 })
  if (data.rateGroupId && !selectedRateGroup) throw Object.assign(new Error('El CORP seleccionado no existe'), { statusCode: 422 })
  if (data.clientId && selectedRateGroup?.systemKey === STANDARD_RATE_GROUP_KEY) {
    throw Object.assign(new Error('Un cliente registrado debe usar un CORP, no el tarifario estándar'), { statusCode: 422 })
  }
  if (selectedRateGroup?.systemKey === STANDARD_RATE_GROUP_KEY && selectedRateGroup._count.rates !== 48) {
    throw Object.assign(new Error('El tarifario estándar está incompleto; Administración debe regenerarlo'), { statusCode: 422 })
  }
  rateGroup = selectedRateGroup

  const priced = []
  for (const reservation of data.reservations) {
    if (reservation.category === 'foraneo') {
      priced.push({ ...reservation, clientId: data.clientId ?? undefined, budgetAmount: undefined,
        pricingStatus: 'requires_review' as const, pricingSnapshot: { mode: 'foraneo' } })
      continue
    }
    const pricing = await priceClientRequestSegment({
      rateGroupId: rateGroup?.id ?? null,
      requestedVehicleClass: reservation.requestedVehicleClass,
      pickupCountryCode: reservation.pickupCountryCode ?? undefined,
      pickupPlaceId: reservation.pickupPlaceId ?? undefined,
      dropoffCountryCode: reservation.dropoffCountryCode ?? undefined,
      dropoffPlaceId: reservation.dropoffPlaceId ?? undefined,
      requestedCategory: reservation.category,
      dispositionHours: reservation.dispositionHours,
      waitingHours: reservation.waitingHours,
    })
    if (pricing.metadata.status !== 'calculated' || pricing.budgetAmount == null) {
      throw Object.assign(new Error(`No fue posible calcular el tramo ${reservation.pickup} → ${reservation.dropoff}: ${pricing.metadata.status}`), { statusCode: 422 })
    }
    const supplied = reservation.budgetAmount
    const adjusted = supplied != null && Math.abs(supplied - pricing.budgetAmount) >= 0.005
    if (adjusted && !reservation.pricingAdjustmentReason) {
      throw Object.assign(new Error('Capture el motivo del ajuste manual de tarifa'), { statusCode: 422 })
    }
    const appliedAmount = supplied ?? pricing.budgetAmount
    priced.push({
      ...reservation,
      clientId: data.clientId ?? undefined,
      category: pricing.category,
      budgetAmount: appliedAmount,
      pricingStatus: adjusted ? 'manual_override' as const : 'calculated' as const,
      pricingSnapshot: {
        ...pricing.metadata,
        rateGroupName: rateGroup?.name,
        tariffCalculatedAmount: pricing.budgetAmount,
        appliedAmount,
        adjustmentReason: adjusted ? reservation.pricingAdjustmentReason : null,
        adjustedById: adjusted ? actor.id : null,
      } as unknown as Prisma.InputJsonObject,
      pricingMetadata: pricing.metadata as unknown as Prisma.InputJsonObject,
    })
  }

  const reservations = await createReservationsBulk({
    directCollectionMode: data.directCollectionMode,
    passengers: data.passengers,
    reservations: priced,
    designContext: {
      requestId: request.id,
      notificationId: notification.id,
      clientId: data.clientId,
      customerName: data.customerName,
      customerEmail: data.customerEmail,
      customerPhone: data.customerPhone,
      customerCompany: data.customerCompany,
      rateGroupId: rateGroup?.id ?? null,
      quoteTermsAddendum: data.quoteTermsAddendum as unknown as Prisma.InputJsonValue,
    },
  }, actor.id, ip, 'ops')
  const itineraryId = reservations[0]?.itinerary.id
  if (!itineraryId) throw new Error('No se creó el itinerario de la solicitud')
  const updatedNotification = await prisma.notification.findUnique({ where: { id: notification.id }, select: notificationSelect })
  if (updatedNotification) emitToReservationsTeam(reservationsTeamEmail(), 'notification:updated', updatedNotification)
  emitDashboardUpdate('reservation-request:designed')
  return getItinerary(itineraryId)
}

export async function rejectReservationRequest(
  id: string,
  data: RejectReservationRequestPayload,
  actor: { id: string; role: string; email: string },
  ip: string | null,
) {
  if (!canManageRequest(actor.role, actor.email)) throw Object.assign(new Error('Forbidden'), { statusCode: 403 })
  const request = await prisma.reservationRequest.findUnique({ where: { id }, select: requestDetailSelect })
  if (!request) throw Object.assign(new Error('Solicitud no encontrada'), { statusCode: 404 })
  if (request.status === 'rejected') return request
  if (request.status === 'converted') throw Object.assign(new Error('La solicitud ya fue convertida en reservación'), { statusCode: 409 })
  const notification = request.notifications[0]
  if (!notification || notification.status !== 'in_progress') throw Object.assign(new Error('Tome la solicitud antes de rechazarla'), { statusCode: 409 })
  if (notification.claimedById !== actor.id && actor.role !== 'admin') {
    throw Object.assign(new Error('Solo quien tomó la solicitud puede rechazarla'), { statusCode: 409 })
  }
  const now = new Date()
  const snapshot = {
    folio: request.folio,
    passengerName: request.passengerName,
    passengerPhone: request.passengerPhone,
    passengerEmail: request.passengerEmail,
    pickup: request.pickup,
    dropoff: request.dropoff,
    scheduledAt: request.scheduledAt.toISOString(),
    passengers: request.passengers,
    luggage: request.luggage,
    flightNumber: request.flightNumber,
    company: request.company,
    notes: request.notes,
    locale: request.locale,
    receivedAt: request.receivedAt.toISOString(),
    rejectionReason: data.reason,
  } satisfies Prisma.InputJsonObject
  const result = await prisma.$transaction(async tx => {
    const updated = await tx.reservationRequest.update({
      where: { id },
      data: { status: 'rejected', rejectedAt: now, rejectionReason: data.reason },
      select: requestDetailSelect,
    })
    await tx.reservationRequestEmailDelivery.upsert({
      where: { reservationRequestId_purpose: { reservationRequestId: id, purpose: 'rejection_notification' } },
      update: { recipient: request.passengerEmail, payload: snapshot, status: 'queued', attempts: 0, nextAttemptAt: now, lockedAt: null, lastError: null },
      create: { reservationRequestId: id, purpose: 'rejection_notification', recipient: request.passengerEmail, payload: snapshot },
    })
    const resolved = await tx.notification.update({
      where: { id: notification.id },
      data: { status: 'resolved', resolvedAt: now, resolvedById: actor.id, resolutionCode: 'request_rejected', resolutionNote: data.reason },
      select: notificationSelect,
    })
    await tx.auditLog.create({
      data: { action: 'UPDATE', resource: 'reservation_request', resourceId: id, userId: actor.id, ip: ip ?? undefined, payload: { operation: 'reject', reason: data.reason } },
    })
    return { request: updated, notification: resolved }
  })
  emitToReservationsTeam(reservationsTeamEmail(), 'notification:updated', result.notification)
  emitDashboardUpdate('reservation-request:rejected')
  triggerReservationRequestEmailProcessing()
  return result.request
}

function localDateKey(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: BUSINESS_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(item => item.type === type)?.value
  const year = part('year')
  const month = part('month')
  const day = part('day')
  if (!year || !month || !day) throw new Error('Unable to determine reservation request folio date')
  return `${year}${month}${day}`
}

export function formatReservationRequestFolio(sequence: number, date = new Date()): string {
  if (!Number.isInteger(sequence) || sequence < 1) throw new Error('Reservation request folio sequence is out of range')
  return `SOL-${localDateKey(date).slice(0, 6)}-${String(sequence).padStart(6, '0')}`
}

export async function allocateRequestFolio(tx: Prisma.TransactionClient, now: Date): Promise<string> {
  const dateKey = localDateKey(now).slice(0, 6)
  const sequence = await tx.folioSequence.upsert({
    where: { key: `reservation-request:${dateKey}` },
    create: { key: `reservation-request:${dateKey}`, lastValue: 1 },
    update: { lastValue: { increment: 1 } },
    select: { lastValue: true },
  })
  return formatReservationRequestFolio(sequence.lastValue, now)
}

export interface ClientPortalRequestInput {
  submissionId?: string
  clientId: string
  customerName: string
  customerEmail: string
  customerPhone: string
  customerCompany?: string | null
  passengers: Array<{
    key: string
    passengerId?: string
    name: string
    phone?: string
    email?: string
  }>
  segments: Array<{
    passengerKeys: string[]
    passengerName: string
    pickup: string
    pickupLat?: number | null
    pickupLng?: number | null
    pickupPlaceId?: string | null
    pickupCountryCode?: 'MX' | 'US' | null
    dropoff: string
    dropoffLat?: number | null
    dropoffLng?: number | null
    dropoffPlaceId?: string | null
    dropoffCountryCode?: 'MX' | 'US' | null
    scheduledAt: string
    category?: string | null
    requestedVehicleClass?: string | null
    dispositionHours?: number | null
    waitingHours?: number | null
    passengers: number
    luggage: number
    notes?: string
    budgetAmount?: number | null
    pricingStatus: 'calculated' | 'requires_review' | 'manual_override'
    pricingSnapshot?: Prisma.InputJsonObject
  }>
}

export async function createClientPortalRequest(
  data: ClientPortalRequestInput,
  actorUserId: string,
  ip: string | null,
) {
  if (data.segments.length === 0 || data.passengers.length === 0) {
    throw Object.assign(new Error('La solicitud requiere pasajeros y al menos un tramo'), { statusCode: 400 })
  }
  const existingSubmission = async () => {
    if (!data.submissionId) return null
    const previous = await prisma.reservationRequest.findUnique({ where: { submissionId: data.submissionId }, select: { ...publicRequestSelect, clientId: true, origin: true } })
    if (!previous) return null
    if (previous.clientId !== data.clientId || previous.origin !== 'client_portal') {
      throw Object.assign(new Error('Identificador de envío no disponible'), { statusCode: 409 })
    }
    return publicRequestResult(previous)
  }
  const previous = await existingSubmission()
  if (previous) return previous
  const now = new Date()
  const result = await prisma.$transaction(async tx => {
    const folio = await allocateRequestFolio(tx, now)
    const first = data.segments[0]!
    const last = data.segments.at(-1)!
    const request = await tx.reservationRequest.create({
      data: {
        folio,
        submissionId: data.submissionId ?? crypto.randomUUID(),
        status: 'received',
        origin: 'client_portal',
        clientId: data.clientId,
        passengerName: first.passengerName,
        passengerPhone: data.customerPhone,
        passengerEmail: data.customerEmail.toLowerCase(),
        pickup: first.pickup,
        dropoff: last.dropoff,
        scheduledAt: new Date(first.scheduledAt),
        passengers: Math.max(...data.segments.map(segment => segment.passengers)),
        luggage: Math.max(...data.segments.map(segment => segment.luggage)),
        company: data.customerCompany,
        locale: 'es-MX',
        receivedAt: now,
      },
      select: publicRequestSelect,
    })
    const requestPassengerByKey = new Map<string, string>()
    for (const [index, passenger] of data.passengers.entries()) {
      const created = await tx.reservationRequestPassenger.create({
        data: {
          reservationRequestId: request.id,
          passengerId: passenger.passengerId,
          key: passenger.key,
          name: passenger.name,
          phone: passenger.phone,
          email: passenger.email,
          sequence: index + 1,
        },
        select: { id: true },
      })
      requestPassengerByKey.set(passenger.key, created.id)
    }
    for (const [index, segment] of data.segments.entries()) {
      const created = await tx.reservationRequestSegment.create({
        data: {
          reservationRequestId: request.id,
          sequence: index + 1,
          passengerName: segment.passengerName,
          pickup: segment.pickup,
          pickupLat: segment.pickupLat ?? undefined,
          pickupLng: segment.pickupLng ?? undefined,
          pickupPlaceId: segment.pickupPlaceId ?? undefined,
          pickupCountryCode: segment.pickupCountryCode ?? undefined,
          dropoff: segment.dropoff,
          dropoffLat: segment.dropoffLat ?? undefined,
          dropoffLng: segment.dropoffLng ?? undefined,
          dropoffPlaceId: segment.dropoffPlaceId ?? undefined,
          dropoffCountryCode: segment.dropoffCountryCode ?? undefined,
          scheduledAt: new Date(segment.scheduledAt),
          category: segment.category as never,
          requestedVehicleClass: segment.requestedVehicleClass as never,
          dispositionHours: segment.dispositionHours ?? undefined,
          waitingHours: segment.waitingHours ?? undefined,
          passengers: segment.passengers,
          luggage: segment.luggage,
          notes: segment.notes,
          paymentType: 'cxc',
          budgetAmount: segment.budgetAmount == null ? undefined : new Prisma.Decimal(segment.budgetAmount),
          pricingStatus: segment.pricingStatus,
          pricingSnapshot: segment.pricingSnapshot,
        },
        select: { id: true },
      })
      await tx.reservationRequestSegmentPassenger.createMany({
        data: segment.passengerKeys.map(key => ({
          segmentId: created.id,
          requestPassengerId: requestPassengerByKey.get(key)!,
        })),
      })
    }
    const notification = await tx.notification.create({
      data: {
        type: 'client_service_request',
        audience: 'reservations_team',
        status: 'pending',
        severity: 'warning',
        title: 'Nueva solicitud de servicio',
        message: `${folio} · ${data.customerCompany ?? data.customerName} · ${data.segments.length} tramo${data.segments.length === 1 ? '' : 's'}`,
        reservationRequestId: request.id,
        clientId: data.clientId,
        dedupeKey: `client-service-request:${request.id}`,
        data: {
          requestFolio: folio,
          origin: 'client_portal',
          segmentCount: data.segments.length,
          scheduledFrom: first.scheduledAt,
          scheduledTo: last.scheduledAt,
          routeFrom: first.pickup,
          routeTo: last.dropoff,
        } satisfies Prisma.InputJsonObject,
      },
      select: notificationSelect,
    })
    await tx.auditLog.create({
      data: {
        action: 'CREATE', resource: 'reservation_request', resourceId: request.id,
        userId: actorUserId, ip: ip ?? undefined,
        payload: { folio, source: 'client_portal', segmentCount: data.segments.length } satisfies Prisma.InputJsonObject,
      },
    })
    return { request, notification }
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }).catch(async error => {
    if (data.submissionId && error && typeof error === 'object' && 'code' in error && ['P2002', 'P2034'].includes(String(error.code))) {
      const request = await existingSubmission()
      if (request) return { request, notification: null }
    }
    throw error
  })
  if (!result.notification) return result.request
  emitToReservationsTeam(reservationsTeamEmail(), 'notification:created', result.notification)
  emitDashboardUpdate('reservation-request:created')
  return result.request
}

export async function createReservationRequest(
  data: PublicReservationRequestPayload,
  ip: string | null,
) {
  const existing = await prisma.reservationRequest.findUnique({
    where: { submissionId: data.submissionId },
    select: publicRequestSelect,
  })
  if (existing) return { request: existing, created: false }

  const now = new Date()
  const segments = data.segments ?? [{
    pickup: data.pickup!,
    dropoff: data.dropoff!,
    scheduledAt: data.scheduledAt!,
    passengers: data.passengers!,
    luggage: data.luggage!,
    notes: data.notes,
  }]
  const firstSegment = segments[0]!
  const lastSegment = segments.at(-1)!
  let result
  try {
    result = await prisma.$transaction(async tx => {
      const folio = await allocateRequestFolio(tx, now)
      const request = await tx.reservationRequest.create({
        data: {
          folio,
          submissionId: data.submissionId,
          passengerName: data.passengerName,
          passengerPhone: data.passengerPhone,
          passengerEmail: data.passengerEmail.toLowerCase(),
          pickup: firstSegment.pickup,
          dropoff: lastSegment.dropoff,
          scheduledAt: new Date(firstSegment.scheduledAt),
          passengers: Math.max(...segments.map(segment => segment.passengers)),
          luggage: Math.max(...segments.map(segment => segment.luggage)),
          flightNumber: data.flightNumber,
          company: data.company,
          notes: data.notes,
          locale: data.locale,
          origin: 'cdivoc_web',
          receivedAt: now,
        },
        select: {
          ...publicRequestSelect,
          passengerName: true,
          passengerPhone: true,
          passengerEmail: true,
          pickup: true,
          dropoff: true,
          scheduledAt: true,
          passengers: true,
          luggage: true,
          flightNumber: true,
          company: true,
          notes: true,
          locale: true,
        },
      })
      const requestPassenger = await tx.reservationRequestPassenger.create({
        data: {
          reservationRequestId: request.id,
          key: 'primary',
          name: request.passengerName,
          phone: request.passengerPhone,
          email: request.passengerEmail,
          sequence: 1,
        },
        select: { id: true },
      })
      for (const [index, segment] of segments.entries()) {
        const requestSegment = await tx.reservationRequestSegment.create({
          data: {
            reservationRequestId: request.id,
            sequence: index + 1,
            passengerName: request.passengerName,
            pickup: segment.pickup,
            dropoff: segment.dropoff,
            scheduledAt: new Date(segment.scheduledAt),
            passengers: segment.passengers,
            luggage: segment.luggage,
            notes: segment.notes,
          },
          select: { id: true },
        })
        await tx.reservationRequestSegmentPassenger.create({
          data: { segmentId: requestSegment.id, requestPassengerId: requestPassenger.id },
        })
      }
      const snapshot = {
        folio: request.folio,
        passengerName: request.passengerName,
        passengerPhone: request.passengerPhone,
        passengerEmail: request.passengerEmail,
        pickup: request.pickup,
        dropoff: request.dropoff,
        scheduledAt: request.scheduledAt.toISOString(),
        passengers: request.passengers,
        luggage: request.luggage,
        flightNumber: request.flightNumber,
        company: request.company,
        notes: request.notes,
        locale: request.locale,
        segmentCount: segments.length,
        segments: segments.map(segment => ({ pickup: segment.pickup, dropoff: segment.dropoff, scheduledAt: segment.scheduledAt, passengers: segment.passengers, luggage: segment.luggage, notes: segment.notes ?? null })),
        receivedAt: request.receivedAt.toISOString(),
      } satisfies Prisma.InputJsonObject

      await tx.reservationRequestEmailDelivery.createMany({
        data: [
          {
            reservationRequestId: request.id,
            purpose: 'ops_notification',
            recipient: reservationsTeamEmail(),
            payload: snapshot,
          },
          {
            reservationRequestId: request.id,
            purpose: 'passenger_acknowledgement',
            recipient: request.passengerEmail,
            payload: snapshot,
          },
        ],
      })

      const notification = await tx.notification.create({
        data: {
          type: 'public_reservation_request',
          audience: 'reservations_team',
          status: 'pending',
          severity: 'warning',
          title: 'Nueva solicitud de reservación',
          message: `${request.folio} · ${request.passengerName} · ${segments.length} tramo${segments.length === 1 ? '' : 's'} · ${request.pickup} → ${request.dropoff}`,
          reservationRequestId: request.id,
          dedupeKey: `public-reservation-request:${request.id}`,
          data: { requestFolio: request.folio, segmentCount: segments.length } satisfies Prisma.InputJsonObject,
        },
        select: notificationSelect,
      })

      await tx.auditLog.create({
        data: {
          action: 'CREATE',
          resource: 'reservation_request',
          resourceId: request.id,
          ip: ip ?? undefined,
          payload: { folio: request.folio, source: 'cdivoc-web', segmentCount: segments.length } satisfies Prisma.InputJsonObject,
        },
      })

      return { request, notification }
    })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const concurrent = await prisma.reservationRequest.findUnique({
        where: { submissionId: data.submissionId },
        select: publicRequestSelect,
      })
      if (concurrent) return { request: concurrent, created: false }
    }
    throw error
  }

  emitToReservationsTeam(reservationsTeamEmail(), 'notification:created', result.notification)
  emitDashboardUpdate('reservation-request:created')
  return { request: publicRequestResult(result.request), created: true }
}
