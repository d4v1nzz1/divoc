import { documentMetadataSelect } from './invoice-documents.service'
import { prisma, Prisma } from '@divoc/db'
import type {
  CreateCostCenterPayload,
  CreatePassengerPayload,
  PassengerFilters,
  UpdateCostCenterPayload,
  UpdatePassengerPayload,
} from '@divoc/shared-types'
import { passengerDetailSelect, passengerSummarySelect, writeAuditLog } from './passengers.service'
import { acceptServiceQuoteForClient, serializeServiceQuote } from './service-quotes.service'
import {
  priceClientRequestSegment,
  type ClientCountryCode,
} from './client-request-pricing.service'
import type { RateVehicleClass } from '@divoc/shared-types'
import { verifyGeocodingSelection } from './geocoding-verification.service'
import { createClientPortalRequest } from './reservation-requests.service'

interface ClientItineraryPassengerInput {
  key: string
  passengerId?: string
  name: string
  phone?: string
  email?: string
}

interface ClientItineraryReservationInput {
  passengerKeys: string[]
  pickup: string
  pickupLat?: number | null
  pickupLng?: number | null
  dropoff: string
  dropoffLat?: number | null
  dropoffLng?: number | null
  scheduledAt: string
  passengers: number
  luggage?: number
  notes?: string
  category?: string
  dispositionHours?: 8 | 12 | null
  waitingHours?: number | null
  requestedVehicleClass?: RateVehicleClass
  pickupCountryCode?: ClientCountryCode | null
  pickupPlaceId?: string | null
  pickupVerificationToken?: string | null
  dropoffCountryCode?: ClientCountryCode | null
  dropoffPlaceId?: string | null
  dropoffVerificationToken?: string | null
}

interface ClientItineraryBookingInput {
  submissionId?: string
  passengers: ClientItineraryPassengerInput[]
  reservations: ClientItineraryReservationInput[]
}

function badClientBookingRequest(message: string) {
  return Object.assign(new Error(message), { statusCode: 400 })
}

function validateClientItineraryBooking(data: ClientItineraryBookingInput) {
  const keys = new Set(data.passengers.map(passenger => passenger.key))
  if (keys.size !== data.passengers.length) {
    throw badClientBookingRequest('Passenger keys must be unique')
  }

  for (const reservation of data.reservations) {
    const assignedKeys = new Set(reservation.passengerKeys)
    if (assignedKeys.size !== reservation.passengerKeys.length
      || reservation.passengerKeys.some(key => !keys.has(key))) {
      throw badClientBookingRequest('Passenger assignment not found')
    }
    if (reservation.category === 'disposicion' && !reservation.dispositionHours) {
      throw badClientBookingRequest('Disposition hours are required')
    }
    if (reservation.waitingHours != null && (!Number.isFinite(reservation.waitingHours) || reservation.waitingHours < 0 || reservation.waitingHours > 48)) {
      throw badClientBookingRequest('waitingHours must be between 0 and 48')
    }
  }
}

async function getClientContext(userId: string): Promise<{ clientId: string | null; email: string } | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { clientId: true, email: true },
  })
  if (!user) return null
  return { clientId: user.clientId ?? null, email: user.email }
}

const costCenterSelect = {
  id: true,
  code: true,
  name: true,
  description: true,
  color: true,
  active: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { passengers: true } },
} as const

function costCenterLabel(center: { code: string; name: string }) {
  return center.name === center.code ? center.code : `${center.code} ${center.name}`
}

function costCenterError(message: string, statusCode = 400) {
  return Object.assign(new Error(message), { statusCode })
}

export async function listMyCostCenters(userId: string) {
  const ctx = await getClientContext(userId)
  if (!ctx?.clientId) return []
  return prisma.costCenter.findMany({
    where: { clientId: ctx.clientId },
    select: costCenterSelect,
    orderBy: [{ active: 'desc' }, { code: 'asc' }],
  })
}

export async function createMyCostCenter(
  userId: string,
  data: CreateCostCenterPayload,
  ip: string | null,
) {
  const ctx = await getClientContext(userId)
  if (!ctx?.clientId) return null
  const duplicate = await prisma.costCenter.findFirst({
    where: { clientId: ctx.clientId, code: { equals: data.code, mode: 'insensitive' } },
    select: { id: true },
  })
  if (duplicate) throw costCenterError('Ya existe un centro de costos con ese código', 409)
  const center = await prisma.costCenter.create({
    data: {
      clientId: ctx.clientId,
      code: data.code,
      name: data.name,
      description: data.description || null,
      color: data.color,
    },
    select: costCenterSelect,
  })
  await prisma.auditLog.create({ data: {
    action: 'CREATE', resource: 'cost_center', resourceId: center.id, userId, ip: ip ?? undefined,
    payload: { code: center.code, name: center.name, source: 'client_portal' },
  } })
  return center
}

export async function updateMyCostCenter(
  userId: string,
  id: string,
  data: UpdateCostCenterPayload,
  ip: string | null,
) {
  const ctx = await getClientContext(userId)
  if (!ctx?.clientId) return null
  const existing = await prisma.costCenter.findFirst({ where: { id, clientId: ctx.clientId } })
  if (!existing) return null
  if (data.code && data.code !== existing.code) {
    const duplicate = await prisma.costCenter.findFirst({
      where: { clientId: ctx.clientId, code: { equals: data.code, mode: 'insensitive' }, id: { not: id } },
      select: { id: true },
    })
    if (duplicate) throw costCenterError('Ya existe un centro de costos con ese código', 409)
  }
  const center = await prisma.$transaction(async tx => {
    const updated = await tx.costCenter.update({
      where: { id },
      data: {
        ...(data.code !== undefined && { code: data.code }),
        ...(data.name !== undefined && { name: data.name }),
        ...(data.description !== undefined && { description: data.description || null }),
        ...(data.color !== undefined && { color: data.color }),
        ...(data.active !== undefined && { active: data.active }),
      },
      select: costCenterSelect,
    })
    if (data.code !== undefined || data.name !== undefined) {
      await tx.passenger.updateMany({
        where: { costCenterId: id },
        data: { costCenter: costCenterLabel(updated) },
      })
    }
    return updated
  })
  await prisma.auditLog.create({ data: {
    action: 'UPDATE', resource: 'cost_center', resourceId: id, userId, ip: ip ?? undefined,
    payload: { fields: Object.keys(data), source: 'client_portal' },
  } })
  return center
}

const RESERVATION_SELECT = {
  id: true,
  itineraryId: true,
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
  active = false,
) {
  const ctx = await getClientContext(userId)
  if (!ctx?.clientId) return { reservations: [], total: 0, page, limit }

  const skip = (page - 1) * limit
  // Include reservations linked to the client account OR made via public form with the same email
  const where: Prisma.ReservationWhereInput = {
    requestDraft: false,
    operationOnly: false,
    archivedAt: null,
    ...(active ? { status: { in: ['pending', 'confirmed', 'assigned', 'in_progress'] } } : {}),
    OR: [
      { clientId: ctx.clientId },
      { passengerEmail: ctx.email, clientId: null },
    ],
  }

  const [reservations, total] = await Promise.all([
    prisma.reservation.findMany({
      where,
      select: RESERVATION_SELECT,
      orderBy: { scheduledAt: active ? 'asc' : 'desc' },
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
      requestDraft: false,
    operationOnly: false,
      archivedAt: null,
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
    operationOnly: false,
    OR: [
      { clientId },
      { passengerEmail: email, clientId: null },
    ],
  }
}

export async function getMyItineraries(userId: string, page = 1, limit = 20, filters: { search?: string; view?: 'all' | 'active' | 'history' } = {}) {
  const ctx = await getClientContext(userId)
  if (!ctx?.clientId) return { itineraries: [], total: 0, page, limit }
  const reservationWhere = clientReservationWhere(ctx.clientId, ctx.email)
  const activeWhere = { ...reservationWhere, requestDraft: false, archivedAt: null, status: { in: ['pending', 'confirmed', 'assigned', 'in_progress'] } } satisfies Prisma.ReservationWhereInput
  const where: Prisma.ItineraryWhereInput = {
    reservations: { some: reservationWhere },
    AND: [
      ...(filters.view === 'active' ? [{ reservations: { some: activeWhere } }] : []),
      ...(filters.view === 'history' ? [{ reservations: { none: activeWhere } }] : []),
      ...(filters.search ? [{ OR: [
        { folio: { contains: filters.search, mode: 'insensitive' as const } },
        { reservations: { some: { AND: [reservationWhere, { OR: ['passengerName', 'pickup', 'dropoff', 'folio'].map(field => ({ [field]: { contains: filters.search, mode: 'insensitive' as const } })) }] } } },
      ] }] : []),
    ],
  }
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
            requestDraft: true,
            sourceRequest: { select: { folio: true } },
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
          select: { id: true, folio: true, version: true, total: true, issuedAt: true, invoiceId: true, passengerName: true, recipientName: true },
        },
        serviceQuotes: {
          where: { status: { not: 'cancelled' }, clientId: ctx.clientId },
          orderBy: { version: 'desc' },
          take: 1,
          select: {
            id: true,
            folio: true,
            version: true,
            status: true,
            budgetTotal: true,
            currency: true,
            publishedAt: true,
            validUntil: true,
            acceptedAt: true,
          },
        },
      },
    }),
    prisma.itinerary.count({ where }),
  ])
  return {
    itineraries: rows.map(row => ({
      ...row,
      reservations: row.reservations.map(reservation => ({
        ...reservation,
        folio: reservation.requestDraft && reservation.sourceRequest
          ? `${reservation.sourceRequest.folio}/T${String(reservation.itinerarySequence).padStart(2, '0')}`
          : reservation.folio,
        sourceRequest: undefined,
      })),
      note: row.serviceNotes[0] ?? null,
      notes: row.serviceNotes,
      quote: row.serviceQuotes[0] ?? null,
      serviceNotes: undefined,
      serviceQuotes: undefined,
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
    where: {
      // Older dashboard links used the segment ID instead of the itinerary ID.
      OR: [
        { id: itineraryId },
        { reservations: { some: { id: itineraryId, requestDraft: false, archivedAt: null, ...reservationWhere } } },
      ],
      reservations: { some: reservationWhere },
    },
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
          requestDraft: true,
          sourceRequest: { select: { id: true, folio: true, clientId: true, origin: true } },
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
          service: { select: {
            fare: true, tip: true, serviceAmount: true, nightAmount: true,
            vatRate: true, vatAmount: true, total: true, paymentMethod: true, paidAt: true,
          } },
        },
      },
      serviceNotes: {
        where: { status: 'issued', clientId: ctx.clientId },
        orderBy: { version: 'desc' },
        select: {
          id: true,
          folio: true,
          version: true,
          currency: true,
          budgetTotal: true,
          waitingTotal: true,
          adjustmentTotal: true,
          fareTotal: true,
          tipTotal: true,
          baseTotal: true,
          serviceTotal: true,
          nightTotal: true,
          taxBaseTotal: true,
          vatTotal: true,
          total: true,
          issuedAt: true,
          invoiceId: true,
          passengerName: true,
          recipientName: true,
          lines: {
            orderBy: { sequence: 'asc' },
            select: {
              id: true,
              sequence: true,
              reservationFolio: true,
              scheduledAt: true,
              passengerName: true,
              pickup: true,
              dropoff: true,
              driverName: true,
              paymentType: true,
              paymentMethod: true,
              foraneoPricing: true,
              budgetAmount: true,
              waitingCost: true,
              fare: true,
              adjustment: true,
              tip: true,
              tipPercent: true,
              baseAmount: true,
              servicePercent: true,
              serviceAmount: true,
              nightPercent: true,
              nightAmount: true,
              taxBase: true,
              vatRate: true,
              vatAmount: true,
              total: true,
              terminalStatus: true,
            },
          },
        },
      },
      serviceQuotes: {
        where: { status: { not: 'cancelled' }, clientId: ctx.clientId },
        orderBy: { version: 'desc' },
        take: 1,
        select: {
          id: true,
          folio: true,
          version: true,
          status: true,
          itineraryId: true,
          itinerary: { select: { folio: true, customerName: true } },
          clientId: true,
          client: { select: { name: true } },
          currency: true,
          snapshot: true,
          budgetTotal: true,
          publishedAt: true,
          validUntil: true,
          publishedBy: { select: { name: true } },
          acceptedAt: true,
          acceptedBy: { select: { name: true } },
          acceptanceSource: true,
          acceptanceChannel: true,
          acceptanceNote: true,
          acceptanceRecipient: true,
          cancelledAt: true,
          cancellationReason: true,
          lines: {
            orderBy: { sequence: 'asc' },
            select: {
              id: true,
              reservationId: true,
              sequence: true,
              reservationFolio: true,
              scheduledAt: true,
              passengerName: true,
              pickup: true,
              dropoff: true,
              category: true,
              passengers: true,
              vehicleClass: true,
              vehiclePlate: true,
              terminalStatus: true,
              budgetAmount: true,
              paymentMethod: true,
            },
          },
          deliveries: {
            orderBy: { createdAt: 'desc' },
            select: {
              id: true,
              channel: true,
              status: true,
              recipient: true,
              error: true,
              sentAt: true,
              sentBy: { select: { name: true } },
              createdAt: true,
              acceptanceTokenExpiresAt: true,
              acceptanceTokenUsedAt: true,
              acceptanceTokenRevokedAt: true,
            },
          },
        },
      },
    },
  })
  if (!itinerary) return null
  const published = itinerary.serviceQuotes[0]
  const quote = published ? { ...serializeServiceQuote(published), terms: clientQuoteTerms(published.snapshot) } : null
  return {
    ...itinerary,
    sourceRequestId: itinerary.reservations.find(row => row.sourceRequest?.clientId === ctx.clientId && row.sourceRequest.origin === 'client_portal')?.sourceRequest?.id ?? null,
    reservations: itinerary.reservations.map(reservation => ({
      ...reservation,
      folio: reservation.requestDraft && reservation.sourceRequest
        ? `${reservation.sourceRequest.folio}/T${String(reservation.itinerarySequence).padStart(2, '0')}`
        : reservation.folio,
      sourceRequest: undefined,
    })),
    note: itinerary.serviceNotes[0] ?? null,
    notes: itinerary.serviceNotes,
    quote,
    serviceNotes: undefined,
    serviceQuotes: undefined,
  }
}

export async function canAccessMyServiceNote(userId: string, noteId: string) {
  const ctx = await getClientContext(userId)
  if (!ctx?.clientId) return false
  return (await prisma.serviceNote.count({
    where: { id: noteId, clientId: ctx.clientId, status: 'issued' },
  })) > 0
}

export async function canAccessMyServiceQuote(userId: string, quoteId: string) {
  const ctx = await getClientContext(userId)
  if (!ctx?.clientId) return false
  return (await prisma.serviceQuote.count({
    where: { id: quoteId, clientId: ctx.clientId, status: { not: 'cancelled' } },
  })) > 0
}

export async function acceptMyServiceQuote(userId: string, quoteId: string, ip: string | null) {
  const ctx = await getClientContext(userId)
  if (!ctx?.clientId) return null
  return acceptServiceQuoteForClient(quoteId, userId, ctx.clientId, ip)
}

export async function getMyStatement(userId: string) {
  const ctx = await getClientContext(userId)
  const clientId = ctx?.clientId
  if (!clientId) return null

  const now = new Date()

  const [client, invoices, reservationCount, unbilledNotes, paymentRequests] = await Promise.all([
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
      where: { clientId, status: { in: ['emitted', 'paid', 'overdue'] } },
      select: {
        id: true,
        purpose: true,
        documentType: true,
        currency: true,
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
        lines: { some: { serviceId: { not: null } } },
        OR: [
          { passengerCharges: { some: { activeInvoiceId: null } } },
          { passengerCharges: { none: {} }, invoiceId: null },
        ],
      },
      select: {
        id: true, folio: true, currency: true, total: true, issuedAt: true, invoiceId: true,
        itinerary: { select: { folio: true } },
        passengerCharges: { select: { total: true, activeInvoiceId: true } },
      },
      orderBy: { issuedAt: 'desc' },
    }),
    prisma.paymentRequest.findMany({
      where: { clientId, status: { in: ['pending', 'partially_paid', 'paid'] } },
      select: {
        id: true,
        folio: true,
        percentage: true,
        requiredAmount: true,
        currency: true,
        dueAt: true,
        fiscalTreatment: true,
        status: true,
        reservation: { select: { id: true, folio: true, passengerName: true, scheduledAt: true } },
        payments: {
          where: { kind: 'advance' },
          select: { id: true, amount: true, method: true, reference: true, receivedAt: true },
          orderBy: { receivedAt: 'desc' },
        },
        fiscalDocuments: {
          where: { purpose: { in: ['advance', 'payment_receipt'] }, status: { in: ['emitted', 'paid', 'overdue'] } },
          select: { id: true, purpose: true, folio: true, uuid: true, pdfUrl: true, xmlUrl: true },
          orderBy: { issuedAt: 'desc' },
        },
      },
      orderBy: { dueAt: 'desc' },
    }),
  ])

  if (!client) return null

  const pendingNotes = unbilledNotes.map(({ passengerCharges, ...note }) => ({
    ...note,
    total: passengerCharges.length > 0
      ? passengerCharges.filter(charge => charge.activeInvoiceId == null).reduce((sum, charge) => sum + Number(charge.total), 0)
      : note.total,
  })).filter(note => Math.abs(Number(note.total)) >= 0.005)

  const currencies = [...new Set(['MXN', ...invoices.map(i => i.currency ?? 'MXN'), ...pendingNotes.map(n => n.currency ?? 'MXN'), ...paymentRequests.map(r => r.currency ?? 'MXN')])]
  const byCurrency = currencies.map(currency => {
    const accountInvoices = invoices.filter(i => (i.currency ?? 'MXN') === currency && ['standard', 'final'].includes(i.purpose))
    const round = (amount: number) => Math.round(amount * 100) / 100
    const totalInvoiced = round(accountInvoices.reduce((sum, i) => sum + Number(i.amount), 0))
    const totalPaid = round(accountInvoices.reduce((sum, i) => sum + Number(i.amountPaid), 0))
    const overdueBalance = round(accountInvoices.filter(i => i.documentType !== 'credit_note' && (i.status === 'overdue' || (i.status === 'emitted' && i.dueAt != null && new Date(i.dueAt) < now))).reduce((sum, i) => sum + Math.max(0, Number(i.amount) - Number(i.amountPaid)), 0))
    return { currency, totalInvoiced, totalPaid, balance: round(totalInvoiced - totalPaid), overdueBalance,
      unbilledNotesTotal: round(pendingNotes.filter(n => (n.currency ?? 'MXN') === currency).reduce((sum, n) => sum + Number(n.total), 0)),
    }
  })
  // Legacy consumers display MXN; never silently combine currencies.
  const primary = byCurrency.find(row => row.currency === 'MXN')!

  const invoicesWithAging = invoices.map(i => ({
    ...i,
    daysOverdue: i.documentType !== 'credit_note' && ['standard', 'final'].includes(i.purpose) && i.status !== 'paid' && i.dueAt != null
      ? Math.max(0, Math.floor((now.getTime() - new Date(i.dueAt).getTime()) / 86_400_000))
      : 0,
  }))

  return {
    client,
    summary: {
      ...primary,
      byCurrency,
      reservationCount,
    },
    invoices: invoicesWithAging,
    unbilledNotes: pendingNotes,
    paymentRequests: paymentRequests.map(request => {
      const paidAmount = request.payments.reduce((sum, payment) => sum + Number(payment.amount), 0)
      return {
        ...request,
        paidAmount,
        balance: Math.max(0, Number(request.requiredAmount) - paidAmount),
      }
    }),
  }
}

export async function getMyInvoice(userId: string, invoiceId: string) {
  const ctx = await getClientContext(userId)
  if (!ctx?.clientId) return null

  const invoice = await prisma.invoice.findFirst({
    where: {
      id: invoiceId,
      clientId: ctx.clientId,
      status: { in: ['emitted', 'paid', 'overdue'] },
    },
    select: {
      id: true,
      documentType: true,
      purpose: true,
      folio: true,
      uuid: true,
      amount: true,
      amountPaid: true,
      currency: true,
      issuedAt: true,
      dueAt: true,
      status: true,
      pdfUrl: true,
      xmlUrl: true,
      documents: { select: documentMetadataSelect },
      notes: true,
      recipientName: true,
      subjectPassengerName: true,
      lines: {
        select: {
          id: true,
          reservationFolio: true,
          itineraryFolio: true,
          scheduledAt: true,
          passengerName: true,
          pickup: true,
          dropoff: true,
          fare: true,
          tip: true,
          serviceAmount: true,
          nightAmount: true,
          vatAmount: true,
          total: true,
        },
        orderBy: { scheduledAt: 'asc' },
      },
      services: {
        select: {
          id: true,
          fare: true,
          tip: true,
          total: true,
          reservation: {
            select: { id: true, folio: true, passengerName: true, scheduledAt: true },
          },
        },
        orderBy: { createdAt: 'asc' },
      },
      serviceNotes: {
        select: {
          id: true,
          folio: true,
          total: true,
          itinerary: { select: { folio: true } },
        },
        orderBy: { issuedAt: 'asc' },
      },
      payments: {
        select: {
          id: true,
          amount: true,
          method: true,
          reference: true,
          receivedAt: true,
          notes: true,
        },
        orderBy: { receivedAt: 'desc' },
      },
      paymentApplications: {
        where: { payment: { kind: { in: ['advance', 'historical'] } } },
        select: {
          id: true,
          amount: true,
          payment: { select: { method: true, reference: true, receivedAt: true, paymentRequest: { select: { folio: true } } } },
        },
        orderBy: { createdAt: 'desc' },
      },
    },
  })

  if (!invoice) return null

  const now = new Date()
  const collectible = invoice.documentType !== 'credit_note' && !['advance', 'payment_receipt'].includes(invoice.purpose)
  const daysOverdue = collectible && invoice.status !== 'paid' && invoice.dueAt != null
    ? Math.max(0, Math.floor((now.getTime() - invoice.dueAt.getTime()) / 86_400_000))
    : 0

  return {
    ...invoice,
    balance: invoice.amount.minus(invoice.amountPaid),
    daysOverdue,
    isOverdue: collectible && (invoice.status === 'overdue' || (invoice.status === 'emitted' && invoice.dueAt != null && invoice.dueAt < now)),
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
  data: ClientBookingInput,
  ip: string | null,
) {
  const created = await createMyBookingsBulk(userId, [data], ip)
  return created?.request ?? null
}

export async function createMyItineraryBooking(
  userId: string,
  data: ClientItineraryBookingInput,
  ip: string | null,
) {
  validateClientItineraryBooking(data)

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      clientId: true,
      name: true,
      email: true,
      client: { select: { rateGroupId: true, name: true, commercialName: true, phone: true, email: true } },
    },
  })
  if (!user?.clientId) return null
  const clientId = user.clientId

  const passengerIds = [...new Set(data.passengers
    .filter(passenger => passenger.passengerId)
    .map(passenger => passenger.passengerId as string))]
  const passengerSnapshots = new Map<string, { id: string; name: string; phone: string | null; email: string | null }>()
  if (passengerIds.length > 0) {
    const found = await prisma.passenger.findMany({
      where: { id: { in: passengerIds }, clientId: user.clientId, active: true },
      select: { id: true, name: true, phone: true, email: true },
    })
    for (const passenger of found) passengerSnapshots.set(passenger.id, passenger)
    const missing = passengerIds.find(id => !passengerSnapshots.has(id))
    if (missing) {
      throw Object.assign(new Error('Passenger not found in this client account'), { statusCode: 404 })
    }
  }

  const passengers = data.passengers.map(passenger => {
    const snapshot = passenger.passengerId ? passengerSnapshots.get(passenger.passengerId) : null
    return {
      key: passenger.key,
      passengerId: snapshot?.id,
      name: snapshot?.name ?? passenger.name,
      phone: snapshot?.phone ?? passenger.phone,
      email: snapshot?.email ?? passenger.email,
    }
  })

  const pricedReservations = await Promise.all(data.reservations.map(async reservation => {
    const pickup = verifyGeocodingSelection({
      label: reservation.pickup,
      lat: reservation.pickupLat,
      lng: reservation.pickupLng,
      placeId: reservation.pickupPlaceId,
      countryCode: reservation.pickupCountryCode,
      verificationToken: reservation.pickupVerificationToken,
    })
    const dropoff = verifyGeocodingSelection({
      label: reservation.dropoff,
      lat: reservation.dropoffLat,
      lng: reservation.dropoffLng,
      placeId: reservation.dropoffPlaceId,
      countryCode: reservation.dropoffCountryCode,
      verificationToken: reservation.dropoffVerificationToken,
    })
    const verifiedLocations = pickup && dropoff
    const pricing = await priceClientRequestSegment({
      rateGroupId: user.client?.rateGroupId ?? null,
      requestedVehicleClass: reservation.requestedVehicleClass,
      pickupCountryCode: verifiedLocations ? pickup.countryCode : undefined,
      pickupPlaceId: verifiedLocations ? pickup.placeId : undefined,
      dropoffCountryCode: verifiedLocations ? dropoff.countryCode : undefined,
      dropoffPlaceId: verifiedLocations ? dropoff.placeId : undefined,
      requestedCategory: verifiedLocations ? reservation.category as never : undefined,
      dispositionHours: reservation.dispositionHours,
      waitingHours: reservation.waitingHours,
    })
    return { reservation, pricing, pickup: verifiedLocations ? pickup : null, dropoff: verifiedLocations ? dropoff : null }
  }))

  return createClientPortalRequest({
    submissionId: data.submissionId,
    clientId,
    customerName: user.name,
    customerEmail: user.email,
    customerPhone: user.client?.phone ?? '',
    customerCompany: user.client?.commercialName ?? user.client?.name,
    passengers,
    segments: pricedReservations.map(({ reservation, pricing, pickup, dropoff }) => ({
      passengerKeys: reservation.passengerKeys,
      passengerName: passengers.find(passenger => passenger.key === reservation.passengerKeys[0])?.name ?? passengers[0]!.name,
      pickup: reservation.pickup,
      pickupLat: reservation.pickupLat,
      pickupLng: reservation.pickupLng,
      pickupPlaceId: pickup?.placeId,
      pickupCountryCode: pickup?.countryCode,
      dropoff: reservation.dropoff,
      dropoffLat: reservation.dropoffLat,
      dropoffLng: reservation.dropoffLng,
      dropoffPlaceId: dropoff?.placeId,
      dropoffCountryCode: dropoff?.countryCode,
      scheduledAt: reservation.scheduledAt,
      passengers: reservation.passengers,
      luggage: reservation.luggage ?? 0,
      notes: reservation.notes,
      category: pricing.category,
      dispositionHours: reservation.dispositionHours,
      waitingHours: reservation.waitingHours,
      budgetAmount: pricing.budgetAmount,
      pricingStatus: pricing.metadata.status === 'calculated' ? 'calculated' : 'requires_review',
      pricingSnapshot: pricing.metadata as unknown as Prisma.InputJsonObject,
      requestedVehicleClass: reservation.requestedVehicleClass,
    })),
  }, userId, ip)
}

function clientQuoteTerms(snapshot: unknown) {
  const root = snapshot && typeof snapshot === 'object' ? snapshot as Record<string, unknown> : {}
  const terms = root.terms && typeof root.terms === 'object' ? root.terms as Record<string, unknown> : {}
  const text = (key: string) => typeof terms[key] === 'string' ? terms[key] as string : null
  const list = (key: string) => Array.isArray(terms[key]) ? (terms[key] as unknown[]).filter((value): value is string => typeof value === 'string') : []
  return { paymentTerms: text('paymentTerms'), inclusions: list('inclusions'), exclusions: list('exclusions'), additionalCharges: text('additionalCharges'), cancellationPolicy: text('cancellationPolicy') }
}

export async function getMyServiceRequest(userId: string, id: string, bySubmission = false) {
  const ctx = await getClientContext(userId)
  if (!ctx?.clientId) return null
  return prisma.reservationRequest.findFirst({
    where: { ...(bySubmission ? { submissionId: id } : { id }), clientId: ctx.clientId, origin: 'client_portal' },
    select: {
      id: true, folio: true, status: true, receivedAt: true, updatedAt: true, itineraryId: true,
      rejectedAt: true, rejectionReason: true, cancelledAt: true, cancellationReason: true,
      requestPassengers: { orderBy: { sequence: 'asc' }, select: { id: true, key: true, name: true } },
      segments: { orderBy: { sequence: 'asc' }, select: {
        id: true, sequence: true, pickup: true, dropoff: true, scheduledAt: true, passengers: true, luggage: true, notes: true,
        assignments: { select: { requestPassengerId: true } },
      } },
      resultReservations: { where: { ...clientReservationWhere(ctx.clientId, ctx.email), requestDraft: false, archivedAt: null }, orderBy: { itinerarySequence: 'asc' }, select: { id: true, folio: true, status: true, confirmedAt: true } },
    },
  })
}

export async function getMyRepeatTemplate(userId: string, itineraryId: string) {
  const ctx = await getClientContext(userId)
  if (!ctx?.clientId) return null
  const where = { itineraryId, ...clientReservationWhere(ctx.clientId, ctx.email), requestDraft: false, archivedAt: null }
  const rows = await prisma.reservation.findMany({ where, orderBy: { itinerarySequence: 'asc' }, select: {
    id: true, pickup: true, dropoff: true, scheduledAt: true, passengerName: true, passengers: true, luggage: true,
    category: true, requestedVehicleClass: true, dispositionHours: true, waitingHours: true,
    passengerAssignments: { select: { itineraryPassenger: { select: { id: true, name: true, passenger: { select: { id: true, name: true, clientId: true, active: true } } } } } },
  } })
  if (!rows.length) return null
  const passengers = new Map<string, { key: string; name: string; passengerId?: string }>()
  const segments = rows.map(row => {
    const keys = row.passengerAssignments.map(({ itineraryPassenger: passenger }) => {
      const directoryPassenger = passenger.passenger?.clientId === ctx.clientId && passenger.passenger.active ? passenger.passenger : null
      passengers.set(passenger.id, { key: passenger.id, name: directoryPassenger?.name ?? passenger.name, ...(directoryPassenger ? { passengerId: directoryPassenger.id } : {}) })
      return passenger.id
    })
    if (!keys.length) {
      const key = `legacy-${row.id}`
      passengers.set(key, { key, name: row.passengerName })
      keys.push(key)
    }
    return { id: row.id, pickup: row.pickup, dropoff: row.dropoff, scheduledAt: row.scheduledAt, passengerKeys: keys, luggage: row.luggage, category: row.category, vehicleClass: row.requestedVehicleClass, dispositionHours: row.dispositionHours, waitingHours: row.waitingHours, originalPassengerCount: row.passengers }
  })
  return { sourceId: itineraryId, passengers: [...passengers.values()], segments }
}

export async function getMyServiceRequests(userId: string) {
  const ctx = await getClientContext(userId)
  if (!ctx?.clientId) return []
  return prisma.reservationRequest.findMany({
    where: {
      clientId: ctx.clientId,
      origin: 'client_portal',
      status: { notIn: ['converted', 'rejected', 'cancelled'] },
    },
    select: {
      id: true,
      folio: true,
      status: true,
      receivedAt: true,
      itineraryId: true,
      segments: {
        orderBy: { sequence: 'asc' },
        select: { id: true, sequence: true, pickup: true, dropoff: true, scheduledAt: true },
      },
    },
    orderBy: { receivedAt: 'desc' },
  })
}

type ClientBookingInput = {
  passengerId?: string
  passengerName: string
  passengerPhone?: string
  passengerEmail?: string
  pickup: string
  pickupLat?: number | null
  pickupLng?: number | null
  dropoff: string
  dropoffLat?: number | null
  dropoffLng?: number | null
  scheduledAt: string
  passengers: number
  luggage?: number
  notes?: string
}

export async function createMyBookingsBulk(
  userId: string,
  reservations: ClientBookingInput[],
  ip: string | null,
) {
  const request = await createMyItineraryBooking(userId, {
    passengers: reservations.map((item, index) => ({
      key: `legacy-${index + 1}`,
      passengerId: item.passengerId,
      name: item.passengerName,
      phone: item.passengerPhone,
      email: item.passengerEmail,
    })),
    reservations: reservations.map((item, index) => ({
      passengerKeys: [`legacy-${index + 1}`],
      pickup: item.pickup,
      pickupLat: item.pickupLat,
      pickupLng: item.pickupLng,
      dropoff: item.dropoff,
      dropoffLat: item.dropoffLat,
      dropoffLng: item.dropoffLng,
      scheduledAt: item.scheduledAt,
      passengers: item.passengers,
      luggage: item.luggage,
      notes: item.notes,
    })),
  }, ip)
  return request ? { request } : null
}

export async function listMyPassengers(userId: string, filters: PassengerFilters) {
  const ctx = await getClientContext(userId)
  if (!ctx?.clientId) {
    return { data: [], meta: { page: filters.page, limit: filters.limit, total: 0, totalPages: 0 } }
  }

  const where: Prisma.PassengerWhereInput = {
    clientId: ctx.clientId,
    ...(filters.costCenterId && { costCenterId: filters.costCenterId }),
    ...(filters.frequent !== undefined && { frequent: filters.frequent }),
    ...(filters.active !== undefined && { active: filters.active }),
    ...(filters.search && {
      OR: [
        { name: { contains: filters.search, mode: 'insensitive' } },
        { phone: { contains: filters.search } },
        { email: { contains: filters.search, mode: 'insensitive' } },
        { position: { contains: filters.search, mode: 'insensitive' } },
        { department: { contains: filters.search, mode: 'insensitive' } },
        { costCenter: { contains: filters.search, mode: 'insensitive' } },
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
  const center = data.costCenterId
    ? await prisma.costCenter.findFirst({
        where: { id: data.costCenterId, clientId: ctx.clientId, active: true },
        select: { id: true, code: true, name: true },
      })
    : null
  if (data.costCenterId && !center) throw costCenterError('Centro de costos no válido o inactivo')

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
      costCenterId: center?.id,
      costCenter: center ? costCenterLabel(center) : data.costCenter?.trim(),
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
  const center = data.costCenterId
    ? await prisma.costCenter.findFirst({
        where: { id: data.costCenterId, clientId: ctx.clientId, active: true },
        select: { id: true, code: true, name: true },
      })
    : null
  if (data.costCenterId && !center) throw costCenterError('Centro de costos no válido o inactivo')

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
      ...(data.costCenterId !== undefined && {
        costCenterId: center?.id ?? null,
        costCenter: center ? costCenterLabel(center) : null,
      }),
      ...(data.costCenterId === undefined && data.costCenter !== undefined && { costCenter: data.costCenter?.trim() || null }),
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
