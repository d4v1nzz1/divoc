import { Prisma, prisma } from '@divoc/db'
import type {
  DesignReservationRequestPayload,
  PublicReservationRequestPayload,
  RejectReservationRequestPayload,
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
  status: 'received' | 'in_review' | 'converted' | 'rejected'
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
  return role === 'admin' || email.toLowerCase() === reservationsTeamEmail()
}

const requestDetailSelect = {
  id: true,
  folio: true,
  status: true,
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
  notifications: {
    where: { type: 'public_reservation_request' as const },
    orderBy: { createdAt: 'desc' as const },
    take: 1,
    select: { id: true, status: true, claimedById: true },
  },
} as const

export async function getReservationRequestForDesign(id: string, role: string, email: string) {
  if (!canManageRequest(role, email)) throw Object.assign(new Error('Forbidden'), { statusCode: 403 })
  const request = await prisma.reservationRequest.findUnique({ where: { id }, select: requestDetailSelect })
  if (!request) throw Object.assign(new Error('Solicitud no encontrada'), { statusCode: 404 })
  return request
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

  let rateGroup: { id: string; name: string }
  if (data.clientId) {
    const client = await prisma.client.findFirst({
      where: { id: data.clientId, active: true },
      select: { id: true, rateGroup: { select: { id: true, name: true, systemKey: true } } },
    })
    if (!client) throw Object.assign(new Error('Cliente registrado no encontrado o inactivo'), { statusCode: 404 })
    if (!client.rateGroup) throw Object.assign(new Error('El cliente registrado no tiene un tarifario personalizado'), { statusCode: 422 })
    if (client.rateGroup.systemKey === STANDARD_RATE_GROUP_KEY) {
      throw Object.assign(new Error('El cliente registrado debe usar un tarifario corporativo, no el estándar'), { statusCode: 422 })
    }
    rateGroup = client.rateGroup
  } else {
    const standard = await prisma.rateGroup.findUnique({
      where: { systemKey: STANDARD_RATE_GROUP_KEY },
      select: { id: true, name: true, _count: { select: { rates: { where: { currency: 'MXN' } } } } },
    })
    if (!standard || standard._count.rates !== 48) {
      throw Object.assign(new Error('El tarifario estándar no existe o está incompleto; Administración debe regenerarlo'), { statusCode: 422 })
    }
    rateGroup = standard
  }

  const priced = []
  for (const reservation of data.reservations) {
    const pricing = await priceClientRequestSegment({
      rateGroupId: rateGroup.id,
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
        rateGroupName: rateGroup.name,
        tariffCalculatedAmount: pricing.budgetAmount,
        appliedAmount,
        adjustmentReason: adjusted ? reservation.pricingAdjustmentReason : null,
        adjustedById: adjusted ? actor.id : null,
      } as unknown as Prisma.InputJsonObject,
      pricingMetadata: pricing.metadata as unknown as Prisma.InputJsonObject,
    })
  }

  const reservations = await createReservationsBulk({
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
      rateGroupId: rateGroup.id,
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
  return `SOL-${localDateKey(date)}-${String(sequence).padStart(4, '0')}`
}

async function allocateRequestFolio(tx: Prisma.TransactionClient, now: Date): Promise<string> {
  const dateKey = localDateKey(now)
  const sequence = await tx.folioSequence.upsert({
    where: { key: `reservation-request:${dateKey}` },
    create: { key: `reservation-request:${dateKey}`, lastValue: 1 },
    update: { lastValue: { increment: 1 } },
    select: { lastValue: true },
  })
  return formatReservationRequestFolio(sequence.lastValue, now)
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
          pickup: data.pickup,
          dropoff: data.dropoff,
          scheduledAt: new Date(data.scheduledAt),
          passengers: data.passengers,
          luggage: data.luggage,
          flightNumber: data.flightNumber,
          company: data.company,
          notes: data.notes,
          locale: data.locale,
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
          message: `${request.folio} · ${request.passengerName} · ${request.pickup} → ${request.dropoff}`,
          reservationRequestId: request.id,
          dedupeKey: `public-reservation-request:${request.id}`,
          data: { requestFolio: request.folio } satisfies Prisma.InputJsonObject,
        },
        select: notificationSelect,
      })

      await tx.auditLog.create({
        data: {
          action: 'CREATE',
          resource: 'reservation_request',
          resourceId: request.id,
          ip: ip ?? undefined,
          payload: { folio: request.folio, source: 'cdivoc-web' } satisfies Prisma.InputJsonObject,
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
