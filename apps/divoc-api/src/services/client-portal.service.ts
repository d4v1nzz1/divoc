import { prisma, Prisma } from '@divoc/db'
import { emitDashboardUpdate, emitToOps } from '../realtime/socket'
import { createReservationEvent } from './reservation-events.service'

async function getClientContext(userId: string): Promise<{ clientId: string | null; email: string } | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { clientId: true, email: true },
  })
  if (!user) return null
  return { clientId: user.clientId ?? null, email: user.email }
}

const RESERVATION_SELECT = {
  id: true,
  folio: true,
  passengerName: true,
  passengerPhone: true,
  pickup: true,
  dropoff: true,
  scheduledAt: true,
  passengers: true,
  luggage: true,
  notes: true,
  status: true,
  channel: true,
  confirmedAt: true,
  startedAt: true,
  completedAt: true,
  cancelledAt: true,
  driver: { select: { id: true, name: true, phone: true } },
  vehicle: { select: { id: true, plate: true, brand: true, model: true, year: true } },
  service: { select: { fare: true, tip: true, total: true, paymentMethod: true } },
} as const

export async function getMyReservations(
  userId: string,
  page = 1,
  limit = 20,
) {
  const ctx = await getClientContext(userId)
  if (!ctx?.clientId) return { reservations: [], total: 0, page, limit }

  const skip = (page - 1) * limit
  // Include reservations linked to the client account OR made via public form with the same email
  const where = {
    OR: [
      { clientId: ctx.clientId },
      { passengerEmail: ctx.email, clientId: null },
    ],
  }

  const [reservations, total] = await Promise.all([
    prisma.reservation.findMany({
      where,
      select: RESERVATION_SELECT,
      orderBy: { scheduledAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.reservation.count({ where }),
  ])

  return { reservations, total, page, limit }
}

export async function getMyReservation(userId: string, reservationId: string) {
  const ctx = await getClientContext(userId)
  if (!ctx?.clientId) return null

  return prisma.reservation.findFirst({
    where: {
      id: reservationId,
      OR: [
        { clientId: ctx.clientId },
        { passengerEmail: ctx.email, clientId: null },
      ],
    },
    select: RESERVATION_SELECT,
  })
}

export async function getMyStatement(userId: string) {
  const ctx = await getClientContext(userId)
  const clientId = ctx?.clientId
  if (!clientId) return null

  const now = new Date()

  const [client, invoices, reservationCount] = await Promise.all([
    prisma.client.findUnique({
      where: { id: clientId },
      select: {
        id: true,
        name: true,
        commercialName: true,
        rfc: true,
        creditDays: true,
        creditLimit: true,
        paymentTerms: true,
      },
    }),
    prisma.invoice.findMany({
      where: { clientId, status: { not: 'cancelled' } },
      select: {
        id: true,
        folio: true,
        amount: true,
        amountPaid: true,
        issuedAt: true,
        dueAt: true,
        status: true,
        pdfUrl: true,
      },
      orderBy: { issuedAt: 'desc' },
    }),
    prisma.reservation.count({
      where: {
        OR: [
          { clientId, status: 'completed' },
          { passengerEmail: ctx!.email, clientId: null, status: 'completed' },
        ],
      },
    }),
  ])

  if (!client) return null

  const totalInvoiced = invoices.reduce((s, i) => s + Number(i.amount), 0)
  const totalPaid = invoices.reduce((s, i) => s + Number(i.amountPaid), 0)
  const balance = totalInvoiced - totalPaid

  const overdueInvoices = invoices.filter(
    i => i.status === 'overdue' || (i.status === 'emitted' && new Date(i.dueAt) < now),
  )
  const overdueBalance = overdueInvoices.reduce(
    (s, i) => s + (Number(i.amount) - Number(i.amountPaid)),
    0,
  )

  const invoicesWithAging = invoices.map(i => ({
    ...i,
    daysOverdue: i.status !== 'paid'
      ? Math.max(0, Math.floor((now.getTime() - new Date(i.dueAt).getTime()) / 86_400_000))
      : 0,
  }))

  return {
    client,
    summary: { totalInvoiced, totalPaid, balance, overdueBalance, reservationCount },
    invoices: invoicesWithAging,
  }
}

export async function getMyProfile(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      client: {
        select: {
          id: true,
          name: true,
          commercialName: true,
          rfc: true,
          address: true,
          phone: true,
          email: true,
          contactName: true,
          contactRole: true,
          creditDays: true,
          creditLimit: true,
          paymentTerms: true,
          active: true,
        },
      },
    },
  })
  if (!user?.client) return null
  return { ...user.client, userEmail: user.email, userName: user.name }
}

export async function createMyBooking(
  userId: string,
  data: {
    passengerName: string
    passengerPhone?: string
    passengerEmail?: string
    pickup: string
    dropoff: string
    scheduledAt: string
    passengers: number
    luggage?: number
    notes?: string
  },
  ip: string | null,
) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { clientId: true },
  })
  if (!user?.clientId) return null

  const d = new Date()
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
  const suffix = Math.random().toString(36).substring(2, 8).toUpperCase()
  const folio = `DIV-${ymd}-${suffix}`

  const reservation = await prisma.$transaction(async tx => {
    const created = await tx.reservation.create({
      data: {
        folio,
        clientId: user.clientId,
        passengerName: data.passengerName,
        passengerPhone: data.passengerPhone,
        passengerEmail: data.passengerEmail,
        pickup: data.pickup,
        dropoff: data.dropoff,
        scheduledAt: new Date(data.scheduledAt),
        passengers: data.passengers,
        luggage: data.luggage ?? 0,
        notes: data.notes,
        channel: 'email',
        createdById: userId,
        status: 'pending',
      },
      select: { id: true, folio: true, status: true, scheduledAt: true },
    })
    await createReservationEvent(tx, {
      reservationId: created.id,
      type: 'service_created',
      source: 'client',
      actorUserId: userId,
      newValue: created.status,
      metadata: { channel: 'email' },
    })
    await tx.auditLog.create({
      data: {
        action: 'CREATE',
        resource: 'reservation',
        resourceId: created.id,
        userId,
        ip: ip ?? undefined,
        payload: { folio: created.folio, source: 'client_portal' } satisfies Prisma.InputJsonObject,
      },
    })
    return created
  })

  emitToOps('reservation:created', {
    id: reservation.id,
    folio: reservation.folio,
    scheduledAt: reservation.scheduledAt,
    status: reservation.status,
    channel: 'email',
  })
  emitDashboardUpdate('reservation:created')

  return reservation
}
