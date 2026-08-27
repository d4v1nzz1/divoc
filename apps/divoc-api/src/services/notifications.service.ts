import { prisma, Prisma } from '@divoc/db'
import type {
  NotificationFilters,
  ResolveNotificationPayload,
} from '@divoc/shared-types'
import { emitToOps, emitToReservationsTeam } from '../realtime/socket'
import { reservationsTeamEmail } from './microsoft-graph-email.service'

interface NotificationViewer {
  role: string
  email: string
}

export const notificationSelect = {
  id: true,
  type: true,
  audience: true,
  status: true,
  severity: true,
  title: true,
  message: true,
  data: true,
  reservation: { select: { id: true, folio: true } },
  reservationRequest: {
    select: {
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
    },
  },
  client: { select: { id: true, name: true, commercialName: true } },
  changeRequest: {
    select: {
      id: true,
      message: true,
      newPickup: true,
      newDropoff: true,
      status: true,
    },
  },
  claimedAt: true,
  claimedBy: { select: { id: true, name: true } },
  resolvedAt: true,
  resolvedBy: { select: { id: true, name: true } },
  resolutionCode: true,
  resolutionNote: true,
  createdAt: true,
  updatedAt: true,
} as const

function viewerCanAccess(audience: 'shared' | 'reservations_team', viewer?: NotificationViewer): boolean {
  if (!viewer || audience === 'shared' || viewer.role === 'admin') return true
  return viewer.email.toLowerCase() === reservationsTeamEmail()
}

function audienceWhere(viewer: NotificationViewer): Prisma.NotificationWhereInput {
  if (viewer.role === 'admin' || viewer.email.toLowerCase() === reservationsTeamEmail()) return {}
  return { audience: 'shared' }
}

function emitNotification(event: 'notification:created' | 'notification:updated', notification: { audience: string }): void {
  if (notification.audience === 'reservations_team') {
    emitToReservationsTeam(reservationsTeamEmail(), event, notification)
  } else {
    emitToOps(event, notification)
  }
}

async function audit(
  action: 'UPDATE',
  notificationId: string,
  userId: string,
  ip: string | null,
  payload: Prisma.InputJsonObject,
) {
  await prisma.auditLog.create({
    data: {
      action,
      resource: 'notification',
      resourceId: notificationId,
      userId,
      ip: ip ?? undefined,
      payload,
    },
  })
}

export async function listNotifications(filters: NotificationFilters, viewer: NotificationViewer) {
  const where: Prisma.NotificationWhereInput = {
    ...audienceWhere(viewer),
    ...(filters.status && { status: filters.status }),
    ...(filters.type && { type: filters.type }),
    ...(filters.reservationId && { reservationId: filters.reservationId }),
  }
  const [total, data, openCount, reservationRequestOpenCount] = await prisma.$transaction([
    prisma.notification.count({ where }),
    prisma.notification.findMany({
      where,
      select: notificationSelect,
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      skip: (filters.page - 1) * filters.limit,
      take: filters.limit,
    }),
    prisma.notification.count({ where: { ...audienceWhere(viewer), status: { in: ['pending', 'in_progress'] } } }),
    prisma.notification.count({
      where: {
        ...audienceWhere(viewer),
        type: { in: ['public_reservation_request', 'client_service_request'] },
        status: { in: ['pending', 'in_progress'] },
      },
    }),
  ])
  return {
    data,
    meta: {
      page: filters.page,
      limit: filters.limit,
      total,
      totalPages: Math.ceil(total / filters.limit),
      openCount,
      reservationRequestOpenCount,
    },
  }
}

export async function claimNotification(id: string, userId: string, ip: string | null, viewer?: NotificationViewer) {
  const now = new Date()
  const candidate = await prisma.notification.findUnique({
    where: { id },
    select: { audience: true, type: true, reservationRequestId: true },
  })
  if (!candidate) throw Object.assign(new Error('Notification not found'), { statusCode: 404 })
  if (!viewerCanAccess(candidate.audience, viewer)) throw Object.assign(new Error('Forbidden'), { statusCode: 403 })
  const claimed = await prisma.$transaction(async tx => {
    const result = await tx.notification.updateMany({
      where: { id, status: 'pending', claimedById: null },
      data: { status: 'in_progress', claimedById: userId, claimedAt: now },
    })
    if (result.count === 1 && ['public_reservation_request', 'client_service_request'].includes(candidate.type) && candidate.reservationRequestId) {
      await tx.reservationRequest.update({
        where: { id: candidate.reservationRequestId },
        data: { status: 'in_review' },
      })
    }
    return result
  })
  if (claimed.count === 0) {
    const existing = await prisma.notification.findUnique({
      where: { id },
      select: { status: true, claimedById: true },
    })
    if (!existing) throw Object.assign(new Error('Notification not found'), { statusCode: 404 })
    if (existing.status === 'in_progress' && existing.claimedById === userId) {
      return prisma.notification.findUniqueOrThrow({ where: { id }, select: notificationSelect })
    }
    throw Object.assign(new Error('La alerta ya fue tomada o resuelta por otro usuario'), { statusCode: 409 })
  }

  await audit('UPDATE', id, userId, ip, { operation: 'claim' })
  const notification = await prisma.notification.findUniqueOrThrow({ where: { id }, select: notificationSelect })
  emitNotification('notification:updated', notification)
  return notification
}

export async function releaseNotification(
  id: string,
  userId: string,
  role: string,
  ip: string | null,
  viewer?: NotificationViewer,
) {
  const existing = await prisma.notification.findUnique({
    where: { id },
    select: { status: true, type: true, claimedById: true, audience: true, reservationRequestId: true },
  })
  if (!existing) throw Object.assign(new Error('Notification not found'), { statusCode: 404 })
  if (!viewerCanAccess(existing.audience, viewer)) throw Object.assign(new Error('Forbidden'), { statusCode: 403 })
  if (existing.status !== 'in_progress') {
    throw Object.assign(new Error('La alerta no está en gestión'), { statusCode: 409 })
  }
  if (existing.claimedById !== userId && role !== 'admin') {
    throw Object.assign(new Error('Solo quien tomó la alerta puede liberarla'), { statusCode: 409 })
  }
  const notification = await prisma.$transaction(async tx => {
    const updated = await tx.notification.update({
      where: { id },
      data: { status: 'pending', claimedById: null, claimedAt: null },
      select: notificationSelect,
    })
    if (['public_reservation_request', 'client_service_request'].includes(existing.type) && existing.reservationRequestId) {
      await tx.reservationRequest.update({
        where: { id: existing.reservationRequestId },
        data: { status: 'received' },
      })
    }
    return updated
  })
  await audit('UPDATE', id, userId, ip, { operation: 'release' })
  emitNotification('notification:updated', notification)
  return notification
}

export async function resolveNotification(
  id: string,
  data: ResolveNotificationPayload,
  userId: string,
  role: string,
  ip: string | null,
  viewer?: NotificationViewer,
) {
  const existing = await prisma.notification.findUnique({
    where: { id },
    select: { status: true, type: true, claimedById: true, changeRequestId: true, audience: true },
  })
  if (!existing) throw Object.assign(new Error('Notification not found'), { statusCode: 404 })
  if (!viewerCanAccess(existing.audience, viewer)) throw Object.assign(new Error('Forbidden'), { statusCode: 403 })
  if (['public_reservation_request', 'client_service_request'].includes(existing.type)) {
    throw Object.assign(new Error('La solicitud permanecerá abierta hasta diseñar la reservación'), { statusCode: 409 })
  }
  if (existing.status === 'resolved') {
    throw Object.assign(new Error('La alerta ya está resuelta'), { statusCode: 409 })
  }
  if (!existing.claimedById) {
    throw Object.assign(new Error('Tome la alerta antes de resolverla'), { statusCode: 409 })
  }
  if (existing.claimedById !== userId && role !== 'admin') {
    throw Object.assign(new Error('Solo quien tomó la alerta puede resolverla'), { statusCode: 409 })
  }
  if (existing.type === 'passenger_change_request' && !data.outcome) {
    throw Object.assign(new Error('Seleccione si el cambio fue aplicado o no fue posible'), { statusCode: 400 })
  }
  if (existing.type !== 'passenger_change_request' && data.outcome) {
    throw Object.assign(new Error('El resultado solo aplica a solicitudes de cambio'), { statusCode: 400 })
  }

  const notification = await prisma.$transaction(async tx => {
    if (existing.changeRequestId && data.outcome) {
      await tx.passengerChangeRequest.update({
        where: { id: existing.changeRequestId },
        data: { status: data.outcome },
      })
    }
    return tx.notification.update({
      where: { id },
      data: {
        status: 'resolved',
        resolvedAt: new Date(),
        resolvedById: userId,
        resolutionCode: data.outcome ?? null,
        resolutionNote: data.note.trim(),
      },
      select: notificationSelect,
    })
  })
  await audit('UPDATE', id, userId, ip, {
    operation: 'resolve',
    resolutionCode: data.outcome ?? null,
    resolutionNote: data.note.trim(),
  })
  emitNotification('notification:updated', notification)
  return notification
}
