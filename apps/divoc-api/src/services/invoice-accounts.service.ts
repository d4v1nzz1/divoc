import { prisma, Prisma } from '@divoc/db'
import { businessDateKey, invoiceAccountFiltersSchema, type InvoiceAccountDetail, type InvoiceAccountFilters, type InvoiceAccountList, type InvoiceAccountSummary, type InvoiceAccountView } from '@divoc/shared-types'
import { getItinerary } from './itineraries.service'
import { getPaymentRequestsForItinerary } from './advance-payments.service'
import { accountInvoiceCollections } from './account-collections.service'
import { invoiceAccountCollectionStatus } from './invoice-account-document'
import { getUnbilledCollections } from './unbilled-collections.service'
import { readServiceInvoicePreview } from './service-invoice.service'
import { accountCoverageSelect, invoiceAccountCoverage } from './invoice-account-coverage'

const excluded = ['cancelled', 'no_show', 'merged'] as const
// Admission is based on existing evidence, never on a passenger name or a draft.
// Keep this predicate identical for the list, client picker and direct links.
export const invoiceAccountEligibility: Prisma.ItineraryWhereInput = {
  mergedIntoId: null,
  OR: [
    { serviceQuotes: { some: { status: 'accepted' } } },
    { reservations: { some: { archivedAt: null, requestDraft: false, service: { isNot: null } } } },
  ],
}
const sum = (values: Prisma.Decimal[]) => values.reduce((total, value) => total.add(value), new Prisma.Decimal(0))

export async function getInvoiceAccountAccess(id: string) {
  const account = await prisma.itinerary.findFirst({ where: { id, AND: [invoiceAccountEligibility] }, select: { id: true } })
  return { accountId: account?.id ?? null }
}

export async function listInvoiceAccountClients() {
  return prisma.client.findMany({
    where: { itineraries: { some: invoiceAccountEligibility } },
    select: { id: true, name: true, commercialName: true }, orderBy: [{ name: 'asc' }, { id: 'asc' }],
  })
}

export async function listInvoiceAccounts(input: InvoiceAccountFilters): Promise<InvoiceAccountList> {
  const filters = invoiceAccountFiltersSchema.parse(input)
  const open: Prisma.ReservationWhereInput = { archivedAt: null, requestDraft: false, status: { notIn: [...excluded] }, service: null }
  const where: Prisma.ItineraryWhereInput = {
    AND: [invoiceAccountEligibility],
    ...(filters.clientId === 'unlinked' ? { clientId: null } : filters.clientId !== 'all' ? { clientId: filters.clientId } : {}),
    ...(filters.state === 'open' ? { reservations: { some: open } }
      : filters.state === 'closed' ? { reservations: { none: open } } : {}),
    ...(filters.search ? { OR: [
      { folio: { contains: filters.search, mode: 'insensitive' } },
      { customerName: { contains: filters.search, mode: 'insensitive' } },
      { customerCompany: { contains: filters.search, mode: 'insensitive' } },
      { client: { name: { contains: filters.search, mode: 'insensitive' } } },
      { client: { commercialName: { contains: filters.search, mode: 'insensitive' } } },
      { serviceQuotes: { some: { status: 'accepted', folio: { contains: filters.search, mode: 'insensitive' } } } },
      { reservations: { some: { folio: { contains: filters.search, mode: 'insensitive' } } } },
    ] } : {}),
  }
  return prisma.$transaction(async tx => {
    // Compute the complete filtered set in bounded batches, then paginate. Ledger
    // status and totals must never be calculated from just the visible page.
    const matching: InvoiceAccountSummary[] = []
    let cursor: string | undefined
    for (;;) {
    const rows = await tx.itinerary.findMany({
      where, orderBy: { id: 'asc' }, take: 200,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: {
        id: true, folio: true, clientId: true, customerName: true, customerCompany: true, client: { select: { name: true } },
        serviceQuotes: { where: { status: 'accepted' }, orderBy: [{ acceptedAt: { sort: 'desc', nulls: 'last' } }, { version: 'desc' }],
          select: { folio: true, budgetTotal: true, currency: true, acceptedAt: true } },
        reservations: { where: { archivedAt: null, requestDraft: false }, select: { status: true, operationalStatus: true, service: { select: { id: true, total: true, paidAt: true, createdAt: true } } } },
      },
    })
    if (!rows.length) break
    cursor = rows.at(-1)!.id
    const dated = rows.map(row => ({
      row,
      // Capture of the first financial close is a listing date, not execution
      // or maturity. Accepted quotes with missing dates still remain undated.
      openedAt: (row.serviceQuotes.length
        ? row.serviceQuotes.map(q => q.acceptedAt?.toISOString())
        : row.reservations.map(r => r.service?.createdAt.toISOString()))
        .filter((d): d is string => !!d).sort()[0] ?? null,
    }))
      .filter(({ openedAt }) => {
        if (!filters.from && !filters.to) return true
        if (!openedAt) return false
        const date = businessDateKey(openedAt)
        return (!filters.from || date >= filters.from) && (!filters.to || date <= filters.to)
      })
    if (!dated.length) continue
    const serviceIds = dated.flatMap(({ row }) => row.reservations.flatMap(r => r.service ? [r.service.id] : []))
    const charges = serviceIds.length ? await tx.passengerCharge.findMany({
      where: { allocation: { serviceId: { in: serviceIds } } },
      select: { total: true, allocation: { select: { serviceId: true } }, paymentApplications: { select: { amount: true } } },
    }) : []
    const ids = dated.map(({ row }) => row.id)
    const unbilled = await getUnbilledCollections({ itineraryIds: ids }, tx)
    const unbilledCounts = new Map<string, number>()
    for (const close of unbilled) unbilledCounts.set(close.itineraryId, (unbilledCounts.get(close.itineraryId) ?? 0) + 1)
    const collections = await accountInvoiceCollections(tx, ids)
    const advances = await tx.payment.findMany({ where: { kind: 'advance', paymentRequest: { reservation: { itineraryId: { in: ids } } } },
      select: { amount: true, applications: { select: { amount: true } }, paymentRequest: { select: { reservation: { select: { itineraryId: true } } } } },
    })
    const chargesByService = new Map<string, typeof charges>()
    for (const charge of charges) { const id = charge.allocation.serviceId; const group = chargesByService.get(id) ?? []; group.push(charge); chargesByService.set(id, group) }
    const unapplied = new Map<string, Prisma.Decimal>()
    for (const payment of advances) {
      const id = payment.paymentRequest?.reservation.itineraryId
      if (id) unapplied.set(id, (unapplied.get(id) ?? new Prisma.Decimal(0)).add(Prisma.Decimal.max(0, payment.amount.sub(sum(payment.applications.map(a => a.amount))))))
    }
    const data = dated.map(({ row, openedAt }): InvoiceAccountSummary => {
      const quote = row.serviceQuotes[0]
      const amounts = row.reservations.flatMap(r => {
        if (!r.service) return []
        const chargeRows = chargesByService.get(r.service.id) ?? []
        const closed = chargeRows.length ? sum(chargeRows.map(c => c.total)) : r.service.total
        const paid = r.service.paidAt ? closed : sum(chargeRows.flatMap(c => c.paymentApplications.map(p => p.amount)))
        return [{ closed, paid, outstanding: Prisma.Decimal.max(0, closed.sub(paid)) }]
      })
      const outstanding = sum(amounts.map(a => a.outstanding))
      const invoicePayments = Prisma.Decimal.min(outstanding, collections.get(row.id)!.additionalPaid)
      const required = row.reservations.filter(r => !excluded.some(s => s === r.status))
      const unappliedAdvances = unapplied.get(row.id) ?? new Prisma.Decimal(0)
      return {
        id: row.id, folio: row.folio, customer: row.client?.name ?? row.customerCompany ?? row.customerName ?? 'Sin cliente',
        clientId: row.clientId, openedAt,
        openedAtSource: quote ? 'quote_acceptance' : 'financial_close',
        inOperation: required.some(r => r.status !== 'completed' || r.operationalStatus !== 'completed'),
        pendingClosure: required.filter(r => r.status === 'completed' && r.operationalStatus === 'completed' && !r.service).length,
        unappliedAdvances: unappliedAdvances.toFixed(2), needsCollection: outstanding.sub(invoicePayments).gt(0),
        needsReconciliation: unappliedAdvances.gt(0) || collections.get(row.id)!.sharedPartialInvoices > 0,
        unbilledCloses: unbilledCounts.get(row.id) ?? 0,
        quoteFolio: quote?.folio ?? null, currency: quote?.currency ?? 'MXN', quoted: quote?.budgetTotal.toFixed(2) ?? null,
        closed: sum(amounts.map(a => a.closed)).toFixed(2), paid: sum(amounts.map(a => a.paid)).add(invoicePayments).toFixed(2),
        outstanding: outstanding.sub(invoicePayments).toFixed(2), segmentCount: row.reservations.length,
        sharedPartialInvoices: collections.get(row.id)!.sharedPartialInvoices,
        closedCount: amounts.length, requiredCount: required.length,
      }
    })
    matching.push(...data)
    }
    const matchesView = (row: InvoiceAccountSummary, view: InvoiceAccountView) => view === 'all'
      || (view === 'operation' && row.inOperation) || (view === 'closing' && row.pendingClosure > 0)
      || (view === 'collection' && row.needsCollection) || (view === 'reconciliation' && row.needsReconciliation)
      || (view === 'unbilled' && row.unbilledCloses > 0)
    const viewCounts: InvoiceAccountList['viewCounts'] = { all: matching.length, operation: 0, closing: 0, collection: 0, unbilled: 0, reconciliation: 0 }
    for (const view of ['operation', 'closing', 'collection', 'unbilled', 'reconciliation'] as const) viewCounts[view] = matching.filter(row => matchesView(row, view)).length
    const filtered = matching.filter(row => matchesView(row, filters.view)).sort((a, b) => {
      if (a.openedAt !== b.openedAt) {
        if (!a.openedAt) return 1
        if (!b.openedAt) return -1
        return a.openedAt.localeCompare(b.openedAt) * (filters.sort === 'newest' ? -1 : 1)
      }
      return a.id.localeCompare(b.id)
    })
    const summary = [...new Set(filtered.map(row => row.currency))].sort().map(currency => {
      const rows = filtered.filter(row => row.currency === currency)
      const amount = (field: 'closed' | 'paid' | 'outstanding' | 'unappliedAdvances') => sum(rows.map(row => new Prisma.Decimal(row[field]))).toFixed(2)
      return { currency, closed: amount('closed'), paid: amount('paid'), outstanding: amount('outstanding'), unappliedAdvances: amount('unappliedAdvances') }
    })
    const total = filtered.length
    const page = filters.page
    return { data: filtered.slice((page - 1) * filters.limit, page * filters.limit), total, page, limit: filters.limit, viewCounts, summary }
  }, { isolationLevel: 'RepeatableRead', timeout: 30000 })
}

export async function getInvoiceAccount(id: string, fiscalAccess: boolean): Promise<InvoiceAccountDetail> {
  return prisma.$transaction(async tx => {
    const exists = await tx.itinerary.findFirst({ where: { id, AND: [invoiceAccountEligibility] }, select: { id: true } })
    if (!exists) throw Object.assign(new Error('Cuenta de servicio no encontrada'), { statusCode: 404 })
    const [itinerary, paymentRequests, invoices, events, unbilledCollections, overview] = await Promise.all([
      getItinerary(id, tx), getPaymentRequestsForItinerary(id, tx),
      fiscalAccess ? tx.invoice.findMany({
        where: { OR: [
          { services: { some: { reservation: { itineraryId: id } } } },
          { serviceNotes: { some: { itineraryId: id } } },
          { lines: { some: { passengerCharge: { allocation: { service: { reservation: { itineraryId: id } } } } } } },
          { paymentRequest: { reservation: { itineraryId: id } } },
        ] },
        orderBy: [{ issuedAt: 'desc' }, { id: 'desc' }],
        select: { id: true, folio: true, uuid: true, status: true, amount: true, amountPaid: true, currency: true,
          documentType: true, purpose: true, issuedAt: true, dueAt: true, ...accountCoverageSelect },
      }) : Promise.resolve([]),
      tx.reservationEvent.findMany({ where: { reservation: { itineraryId: id } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 101,
        select: { id: true, type: true, createdAt: true, actorName: true, reason: true, reservation: { select: { folio: true } } },
      }),
      getUnbilledCollections({ itineraryId: id }, tx),
      readServiceInvoicePreview(id, { mode: 'partial', tipPercent: 0 }, tx),
    ])
    const now = new Date()
    return { itinerary, paymentRequests, overview,
      unbilledCollections: unbilledCollections.map(row => ({ ...row, scheduledCollectionAt: row.scheduledCollectionAt?.toISOString() ?? null })),
      invoices: invoices.map(row => ({ id: row.id, folio: row.folio, uuid: row.uuid, status: row.status,
        documentType: row.documentType, purpose: row.purpose, currency: row.currency,
        coverage: invoiceAccountCoverage(row, id), amount: row.amount.toFixed(2), amountPaid: row.amountPaid.toFixed(2),
        issuedAt: row.issuedAt.toISOString(), dueAt: row.dueAt?.toISOString() ?? null,
        collectionStatus: invoiceAccountCollectionStatus(row, now) })),
      history: events.slice(0, 100).map(row => ({ id: row.id, type: row.type, at: row.createdAt.toISOString(), actor: row.actorName, reason: row.reason, folio: row.reservation.folio })),
      historyHasMore: events.length > 100,
    }
  }, { isolationLevel: 'RepeatableRead', timeout: 30000 })
}
