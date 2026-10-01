import { prisma, Prisma } from '@divoc/db'
import type { InvoiceAccountDetail, InvoiceAccountFilters, InvoiceAccountList } from '@divoc/shared-types'
import { getItinerary } from './itineraries.service'
import { getPaymentRequestsForItinerary } from './advance-payments.service'
import { accountInvoiceCollections } from './account-collections.service'

const excluded = ['cancelled', 'no_show', 'merged'] as const
const sum = (values: Prisma.Decimal[]) => values.reduce((total, value) => total.add(value), new Prisma.Decimal(0))

export async function listInvoiceAccounts(filters: InvoiceAccountFilters): Promise<InvoiceAccountList> {
  const open: Prisma.ReservationWhereInput = { archivedAt: null, status: { notIn: [...excluded] }, service: null }
  const where: Prisma.ItineraryWhereInput = {
    mergedIntoId: null,
    serviceQuotes: { some: { status: 'accepted' } },
    ...(filters.state === 'open' ? { reservations: { some: open } }
      : filters.state === 'closed' ? { reservations: { none: open } } : {}),
    ...(filters.search ? { OR: [
      { folio: { contains: filters.search, mode: 'insensitive' } },
      { customerName: { contains: filters.search, mode: 'insensitive' } },
      { customerCompany: { contains: filters.search, mode: 'insensitive' } },
      { client: { name: { contains: filters.search, mode: 'insensitive' } } },
      { serviceQuotes: { some: { status: 'accepted', folio: { contains: filters.search, mode: 'insensitive' } } } },
      { reservations: { some: { folio: { contains: filters.search, mode: 'insensitive' } } } },
    ] } : {}),
  }
  return prisma.$transaction(async tx => {
    const total = await tx.itinerary.count({ where })
    const rows = await tx.itinerary.findMany({
      where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (filters.page - 1) * filters.limit, take: filters.limit,
      select: {
        id: true, folio: true, customerName: true, customerCompany: true, client: { select: { name: true } },
        serviceQuotes: { where: { status: 'accepted' }, orderBy: { acceptedAt: 'desc' }, take: 1,
          select: { folio: true, budgetTotal: true, currency: true } },
        reservations: { where: { archivedAt: null }, select: { status: true, service: { select: { id: true, total: true, paidAt: true } } } },
      },
    })
    const serviceIds = rows.flatMap(row => row.reservations.flatMap(r => r.service ? [r.service.id] : []))
    const charges = serviceIds.length ? await tx.passengerCharge.findMany({
      where: { allocation: { serviceId: { in: serviceIds } } },
      select: { total: true, allocation: { select: { serviceId: true } }, paymentApplications: { select: { amount: true } } },
    }) : []
    const collections = await accountInvoiceCollections(tx, rows.map(row => row.id))
    const data = rows.map(row => {
      const quote = row.serviceQuotes[0]!
      const amounts = row.reservations.flatMap(r => {
        if (!r.service) return []
        const chargeRows = charges.filter(c => c.allocation.serviceId === r.service!.id)
        const closed = chargeRows.length ? sum(chargeRows.map(c => c.total)) : r.service.total
        const paid = r.service.paidAt ? closed : sum(chargeRows.flatMap(c => c.paymentApplications.map(p => p.amount)))
        return [{ closed, paid, outstanding: Prisma.Decimal.max(0, closed.sub(paid)) }]
      })
      const outstanding = sum(amounts.map(a => a.outstanding))
      const invoicePayments = Prisma.Decimal.min(outstanding, collections.get(row.id)!.additionalPaid)
      return {
        id: row.id, folio: row.folio, customer: row.client?.name ?? row.customerCompany ?? row.customerName ?? 'Sin cliente',
        quoteFolio: quote.folio, currency: quote.currency, quoted: quote.budgetTotal.toFixed(2),
        closed: sum(amounts.map(a => a.closed)).toFixed(2), paid: sum(amounts.map(a => a.paid)).add(invoicePayments).toFixed(2),
        outstanding: outstanding.sub(invoicePayments).toFixed(2), segmentCount: row.reservations.length,
        sharedPartialInvoices: collections.get(row.id)!.sharedPartialInvoices,
        closedCount: amounts.length, requiredCount: row.reservations.filter(r => !excluded.some(s => s === r.status)).length,
      }
    })
    return { data, total, page: filters.page, limit: filters.limit }
  }, { isolationLevel: 'RepeatableRead' })
}

export async function getInvoiceAccount(id: string, fiscalAccess: boolean): Promise<InvoiceAccountDetail> {
  const exists = await prisma.itinerary.findFirst({ where: { id, mergedIntoId: null, serviceQuotes: { some: { status: 'accepted' } } }, select: { id: true } })
  if (!exists) throw Object.assign(new Error('Cuenta de servicio aceptado no encontrada'), { statusCode: 404 })
  const [itinerary, paymentRequests, invoices, events] = await Promise.all([
    getItinerary(id), getPaymentRequestsForItinerary(id),
    fiscalAccess ? prisma.invoice.findMany({
      where: { OR: [
        { services: { some: { reservation: { itineraryId: id } } } },
        { serviceNotes: { some: { itineraryId: id } } },
        { lines: { some: { passengerCharge: { allocation: { service: { reservation: { itineraryId: id } } } } } } },
        { paymentRequest: { reservation: { itineraryId: id } } },
      ] },
      orderBy: [{ issuedAt: 'desc' }, { id: 'desc' }],
      select: { id: true, folio: true, uuid: true, status: true, amount: true, amountPaid: true, currency: true },
    }) : Promise.resolve([]),
    prisma.reservationEvent.findMany({ where: { reservation: { itineraryId: id } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 101,
      select: { id: true, type: true, createdAt: true, actorName: true, reason: true, reservation: { select: { folio: true } } },
    }),
  ])
  return { itinerary, paymentRequests,
    invoices: invoices.map(row => ({ ...row, amount: row.amount.toFixed(2), amountPaid: row.amountPaid.toFixed(2) })),
    history: events.slice(0, 100).map(row => ({ id: row.id, type: row.type, at: row.createdAt.toISOString(), actor: row.actorName, reason: row.reason, folio: row.reservation.folio })),
    historyHasMore: events.length > 100,
  }
}
