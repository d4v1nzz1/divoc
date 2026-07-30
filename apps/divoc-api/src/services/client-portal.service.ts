import { prisma, Prisma } from '@divoc/db'
import type { CreatePassengerPayload, PassengerFilters, UpdatePassengerPayload } from '@divoc/shared-types'
import { emitDashboardUpdate, emitToOps } from '../realtime/socket'
import { createReservationEvent } from './reservation-events.service'
import { createItinerary, generateItineraryFolio } from './itineraries.service'
import { passengerDetailSelect, passengerSummarySelect, writeAuditLog } from './passengers.service'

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

function clientReservationWhere(clientId: string, email: string) {
  return {
    OR: [
      { clientId },
      { passengerEmail: email, clientId: null },
    ],
  }
}

export async function getMyItineraries(userId: string, page = 1, limit = 20) {
  const ctx = await getClientContext(userId)
  if (!ctx?.clientId) return { itineraries: [], total: 0, page, limit }
  const reservationWhere = clientReservationWhere(ctx.clientId, ctx.email)
  const where = { reservations: { some: reservationWhere } }
  const [rows, total] = await prisma.$transaction([
    prisma.itinerary.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id: true,
        folio: true,
        createdAt: true,
        reservations: {
          where: reservationWhere,
          orderBy: { itinerarySequence: 'asc' },
          select: {
            id: true,
            folio: true,
            itinerarySequence: true,
            passengerName: true,
            pickup: true,
            dropoff: true,
            scheduledAt: true,
            status: true,
            operationalStatus: true,
            passengers: true,
            service: { select: { total: true } },
          },
        },
        serviceNotes: {
          where: { status: 'issued', clientId: ctx.clientId },
          orderBy: { version: 'desc' },
          take: 1,
          select: { id: true, folio: true, version: true, total: true, issuedAt: true, invoiceId: true },
        },
      },
    }),
    prisma.itinerary.count({ where }),
  ])
  return {
    itineraries: rows.map(row => ({
      ...row,
      note: row.serviceNotes[0] ?? null,
      serviceNotes: undefined,
      segmentCount: row.reservations.length,
      scheduledFrom: row.reservations[0]?.scheduledAt ?? row.createdAt,
      scheduledTo: row.reservations.at(-1)?.scheduledAt ?? row.createdAt,
    })),
    total,
    page,
    limit,
  }
}

export async function getMyItinerary(userId: string, itineraryId: string) {
  const ctx = await getClientContext(userId)
  if (!ctx?.clientId) return null
  const reservationWhere = clientReservationWhere(ctx.clientId, ctx.email)
  const itinerary = await prisma.itinerary.findFirst({
    where: { id: itineraryId, reservations: { some: reservationWhere } },
    select: {
      id: true,
      folio: true,
      createdAt: true,
      reservations: {
        where: reservationWhere,
        orderBy: { itinerarySequence: 'asc' },
        select: {
          id: true,
          folio: true,
          itinerarySequence: true,
          passengerName: true,
          passengerPhone: true,
          pickup: true,
          dropoff: true,
          scheduledAt: true,
          status: true,
          operationalStatus: true,
          passengers: true,
          luggage: true,
          driver: { select: { name: true, phone: true } },
          vehicle: { select: { plate: true, brand: true, model: true } },
          service: { select: { fare: true, tip: true, total: true, paymentMethod: true, paidAt: true } },
        },
      },
      serviceNotes: {
        where: { status: 'issued', clientId: ctx.clientId },
        orderBy: { version: 'desc' },
        take: 1,
        select: {
          id: true,
          folio: true,
          version: true,
          currency: true,
          fareTotal: true,
          tipTotal: true,
          total: true,
          issuedAt: true,
          invoiceId: true,
          lines: {
            orderBy: { sequence: 'asc' },
            select: {
              sequence: true,
              reservationFolio: true,
              scheduledAt: true,
              passengerName: true,
              pickup: true,
              dropoff: true,
              fare: true,
              tip: true,
              total: true,
              terminalStatus: true,
            },
          },
        },
      },
    },
  })
  if (!itinerary) return null
  return { ...itinerary, note: itinerary.serviceNotes[0] ?? null, serviceNotes: undefined }
}

export async function canAccessMyServiceNote(userId: string, noteId: string) {
  const ctx = await getClientContext(userId)
  if (!ctx?.clientId) return false
  return (await prisma.serviceNote.count({
    where: { id: noteId, clientId: ctx.clientId, status: 'issued' },
  })) > 0
}

export async function getMyStatement(userId: string) {
  const ctx = await getClientContext(userId)
  const clientId = ctx?.clientId
  if (!clientId) return null

  const now = new Date()

  const [client, invoices, reservationCount, unbilledNotes] = await Promise.all([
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
    prisma.serviceNote.findMany({
      where: {
        clientId,
        status: 'issued',
        invoiceId: null,
        lines: {
          some: { serviceId: { not: null }, paymentType: { in: ['cxc', 'courtesy'] } },
          none: { serviceId: { not: null }, paymentType: 'direct' },
        },
      },
      select: { id: true, folio: true, total: true, issuedAt: true, itinerary: { select: { folio: true } } },
      orderBy: { issuedAt: 'desc' },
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
    summary: {
      totalInvoiced,
      totalPaid,
      balance,
      overdueBalance,
      reservationCount,
      unbilledNotesTotal: unbilledNotes.reduce((sum, note) => sum + Number(note.total), 0),
    },
    invoices: invoicesWithAging,
    unbilledNotes,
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
    passengerId?: string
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

  const passenger = data.passengerId
    ? await prisma.passenger.findFirst({
        where: { id: data.passengerId, clientId: user.clientId, active: true },
        select: { id: true, name: true, phone: true, email: true },
      })
    : null
  if (data.passengerId && !passenger) {
    throw Object.assign(new Error('Passenger not found in this client account'), { statusCode: 404 })
  }

  const d = new Date()
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
  const suffix = Math.random().toString(36).substring(2, 8).toUpperCase()
  const folio = `DIV-${ymd}-${suffix}`
  const itineraryFolio = await generateItineraryFolio()

  const reservation = await prisma.$transaction(async tx => {
    const itinerary = await createItinerary(tx, itineraryFolio, userId)
    const created = await tx.reservation.create({
      data: {
        folio,
        itineraryId: itinerary.id,
        clientId: user.clientId,
        passengerId: passenger?.id,
        passengerName: passenger?.name ?? data.passengerName,
        passengerPhone: passenger?.phone ?? data.passengerPhone,
        passengerEmail: passenger?.email ?? data.passengerEmail,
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

export async function listMyPassengers(userId: string, filters: PassengerFilters) {
  const ctx = await getClientContext(userId)
  if (!ctx?.clientId) {
    return { data: [], meta: { page: filters.page, limit: filters.limit, total: 0, totalPages: 0 } }
  }

  const where: Prisma.PassengerWhereInput = {
    clientId: ctx.clientId,
    ...(filters.frequent !== undefined && { frequent: filters.frequent }),
    ...(filters.active !== undefined && { active: filters.active }),
    ...(filters.search && {
      OR: [
        { name: { contains: filters.search, mode: 'insensitive' } },
        { phone: { contains: filters.search } },
        { email: { contains: filters.search, mode: 'insensitive' } },
      ],
    }),
  }

  const [total, data] = await prisma.$transaction([
    prisma.passenger.count({ where }),
    prisma.passenger.findMany({
      where,
      select: passengerSummarySelect,
      orderBy: [{ active: 'desc' }, { name: 'asc' }],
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

export async function getMyPassenger(userId: string, passengerId: string) {
  const ctx = await getClientContext(userId)
  if (!ctx?.clientId) return null

  const passenger = await prisma.passenger.findUnique({
    where: { id: passengerId },
    select: passengerDetailSelect,
  })
  if (!passenger || passenger.clientId !== ctx.clientId) return null

  return passenger
}

export async function createMyPassenger(
  userId: string,
  data: Omit<CreatePassengerPayload, 'clientId'>,
  ip: string | null,
) {
  const ctx = await getClientContext(userId)
  if (!ctx?.clientId) return null

  const passenger = await prisma.passenger.create({
    data: {
      name: data.name.trim(),
      phone: data.phone?.trim(),
      email: data.email?.trim().toLowerCase(),
      clientId: ctx.clientId,
      frequent: data.frequent,
      active: data.active,
      position: data.position?.trim(),
      department: data.department?.trim(),
      documentType: data.documentType,
      documentNumber: data.documentNumber?.trim(),
      nationality: data.nationality?.trim(),
      costCenter: data.costCenter?.trim(),
      emergencyContactName: data.emergencyContactName?.trim(),
      emergencyContactPhone: data.emergencyContactPhone?.trim(),
      notes: data.notes?.trim(),
    },
    select: passengerDetailSelect,
  })

  await writeAuditLog('CREATE', passenger.id, userId, ip, {
    name: passenger.name,
    source: 'client_portal',
  } satisfies Prisma.InputJsonObject)

  return passenger
}

export async function updateMyPassenger(
  userId: string,
  passengerId: string,
  data: Omit<UpdatePassengerPayload, 'clientId'>,
  ip: string | null,
) {
  const ctx = await getClientContext(userId)
  if (!ctx?.clientId) return null

  const existing = await prisma.passenger.findUnique({
    where: { id: passengerId },
    select: { id: true, clientId: true },
  })
  if (!existing || existing.clientId !== ctx.clientId) return null

  const passenger = await prisma.passenger.update({
    where: { id: passengerId },
    data: {
      ...(data.name !== undefined && { name: data.name.trim() }),
      ...(data.phone !== undefined && { phone: data.phone?.trim() || null }),
      ...(data.email !== undefined && { email: data.email?.trim().toLowerCase() || null }),
      ...(data.frequent !== undefined && { frequent: data.frequent }),
      ...(data.active !== undefined && { active: data.active }),
      ...(data.position !== undefined && { position: data.position?.trim() || null }),
      ...(data.department !== undefined && { department: data.department?.trim() || null }),
      ...(data.documentType !== undefined && { documentType: data.documentType }),
      ...(data.documentNumber !== undefined && { documentNumber: data.documentNumber?.trim() || null }),
      ...(data.nationality !== undefined && { nationality: data.nationality?.trim() || null }),
      ...(data.costCenter !== undefined && { costCenter: data.costCenter?.trim() || null }),
      ...(data.emergencyContactName !== undefined && { emergencyContactName: data.emergencyContactName?.trim() || null }),
      ...(data.emergencyContactPhone !== undefined && { emergencyContactPhone: data.emergencyContactPhone?.trim() || null }),
      ...(data.notes !== undefined && { notes: data.notes?.trim() || null }),
    },
    select: passengerDetailSelect,
  })

  await writeAuditLog('UPDATE', passengerId, userId, ip, {
    fields: Object.keys(data),
    source: 'client_portal',
  } satisfies Prisma.InputJsonObject)

  return passenger
}
