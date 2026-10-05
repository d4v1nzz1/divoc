import { createHash } from 'node:crypto'
import { creditTermsAtClose } from './service-credit-date'
import { accountInvoiceCollections } from './account-collections.service'
import { prisma, Prisma } from '@divoc/db'
import {
  DIRECT_PAYMENT_METHODS, isPrepaidPaymentType,
  type ServiceInvoicePreviewInput, type CloseServiceInvoiceInput, type ServiceInvoiceView,
} from '@divoc/shared-types'
import { createFinancialCloseRecords, getFinancialCloseSnapshot } from './financial-close.service'
import { calculateServiceFinancials, resolveTipSelection } from './financial-calculation'
import { calculateForaneoFinancials } from './foraneo-pricing.service'
import { readQuotedGlobalConcepts } from './quoted-global-concepts'
import { previewAcceptedQuoteAllocation } from './accepted-quote-allocation'
import { createReservationEvent } from './reservation-events.service'
import { emitDashboardUpdate, emitToOps, emitToDriver, emitToPassenger } from '../realtime/socket'

const excluded = ['cancelled', 'no_show', 'merged']
const sum = (values: Prisma.Decimal[]) => values.reduce((n, v) => n.add(v), new Prisma.Decimal(0))
const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const fail = (message: string, statusCode = 422): never => { throw Object.assign(new Error(message), { statusCode }) }

async function buildInvoice(db: Prisma.TransactionClient, itineraryId: string, input: ServiceInvoicePreviewInput) {
  const itinerary = await db.itinerary.findUnique({
    where: { id: itineraryId },
    include: {
      serviceQuotes: { where: { status: 'accepted' }, orderBy: { acceptedAt: 'desc' }, take: 1, include: { lines: true } },
      reservations: {
        where: { archivedAt: null }, orderBy: { itinerarySequence: 'asc' },
        include: {
          service: true,
          client: { select: { rateGroupId: true, creditDays: true } },
          vehicle: { select: { capacity: true } },
          events: { where: { type: 'service_cancelled', metadata: { path: ['invoiceEarlyClosure'], equals: true } }, select: { id: true } },
        },
      },
    },
  })
  if (!itinerary) return fail('Servicio no encontrado', 404)
  const quote = itinerary.serviceQuotes[0]
  const segments = itinerary.reservations
  const completed = segments.filter(row => row.status === 'completed' && row.operationalStatus === 'completed')
  const through = input.throughReservationId
    ? segments.find(row => row.id === input.throughReservationId)
    : completed.at(-1)
  if (input.throughReservationId && !through) return fail('El tramo no pertenece al servicio')
  const blocks: string[] = []
  if (!quote) blocks.push('Se requiere una cotización aceptada.')
  if (itinerary.mergedIntoId) blocks.push('Abra la cuenta del servicio destino de la fusión.')
  if (!through || through.status !== 'completed' || through.operationalStatus !== 'completed') {
    blocks.push('Finalice operativamente el tramo del corte antes de cerrar la cuenta.')
  }
  const selected = segments.filter(row => through && row.itinerarySequence <= through.itinerarySequence && !excluded.includes(row.status))
  if (selected.some(row => row.status !== 'completed' || row.operationalStatus !== 'completed')) {
    blocks.push('Hay tramos anteriores al corte que todavía no han finalizado.')
  }
  const cancel = input.mode === 'early'
    ? segments.filter(row => through && row.itinerarySequence > through.itinerarySequence && !excluded.includes(row.status))
    : []
  if (input.mode === 'early' && !cancel.length) blocks.push('No hay tramos posteriores pendientes para cancelar.')
  if (cancel.some(row => row.service || row.startedAt || !['pending', 'confirmed', 'assigned'].includes(row.status)
    || (row.operationalStatus !== null && row.operationalStatus !== 'assigned'))) {
    blocks.push('Un tramo posterior ya inició o tiene cierre. Revise su operación antes de terminar el servicio.')
  }
  if ([...selected, ...cancel].some(row => row.consolidationId)) {
    blocks.push('Los tramos consolidados deben cerrarse desde su consolidación.')
  }
  const pending = selected.filter(row => !row.service && row.status === 'completed' && row.operationalStatus === 'completed')
  const quotedGlobalConcepts = quote ? readQuotedGlobalConcepts(quote.snapshot) : null
  if (pending.length && quotedGlobalConcepts?.status === 'invalid') {
    blocks.push('No se pueden verificar los extras o descuentos de la cotización aceptada. Revise sus importes antes de registrar nuevos cierres.')
  } else if (pending.length && quotedGlobalConcepts?.items.length) {
    blocks.push('La cotización tiene extras o descuentos globales. Falta revisar su reparto por tramo; el cierre de estos conceptos aún no está disponible aquí.')
  }
  if (quote && quote.currency !== 'MXN') blocks.push('Revise la moneda de la cotización antes de cerrar en MXN.')
  if (input.mode === 'partial' && itinerary.directCollectionMode === 'at_end'
    && pending.some(row => row.paymentType === 'direct')
    && segments.some(row => through && row.itinerarySequence > through.itinerarySequence && !excluded.includes(row.status))) {
    blocks.push('Todo al final: finalice el servicio o seleccione la terminación anticipada para cobrar los tramos realizados.')
  }
  const charges = await db.passengerCharge.findMany({
    where: { allocation: { service: { reservation: { itineraryId } } } },
    include: { allocation: { select: { serviceId: true } }, paymentApplications: { select: { amount: true } } },
  })
  const advances = await db.payment.findMany({
    where: { kind: 'advance', paymentRequest: { reservation: { itineraryId } } },
    include: { applications: { select: { amount: true } } },
  })
  const closeInputs: Array<Parameters<typeof createFinancialCloseRecords>[1]> = []
  const rows: ServiceInvoiceView['rows'] = []
  for (const row of segments) {
    const quoteLine = quote?.lines.find(line => line.reservationId === row.id)
    const isSelected = selected.some(item => item.id === row.id)
    const closing = pending.some(item => item.id === row.id)
    const service = row.service
    const rowCharges = charges.filter(charge => charge.allocation.serviceId === service?.id)
    const total = service ? sum(rowCharges.map(charge => charge.total)) : null
    const closedTotal = service ? (rowCharges.length ? total! : service.total) : null
    const applied = sum(rowCharges.flatMap(charge => charge.paymentApplications.map(app => app.amount)))
    const paid = service?.paidAt ? closedTotal! : applied
    const covered = (field: 'activeNoteId' | 'activeInvoiceId') => sum(rowCharges.filter(charge => charge[field]).map(charge => charge.total))
    const documentState = (field: 'activeNoteId' | 'activeInvoiceId') => !service ? 'No disponible'
      : closedTotal!.eq(0) ? 'Sin cargo'
      : covered(field).eq(closedTotal!) ? (field === 'activeNoteId' ? 'Completa' : 'Facturado')
      : covered(field).eq(0) ? 'Pendiente' : 'Parcial'
    const view: ServiceInvoiceView['rows'][number] = {
      id: row.id, folio: row.folio, sequence: row.itinerarySequence, scheduledAt: row.scheduledAt.toISOString(),
      status: row.status, pickup: row.pickup, dropoff: row.dropoff, closed: !!service, selected: isSelected,
      cancel: cancel.some(item => item.id === row.id), quoted: quoteLine?.budgetAmount.toFixed(2) ?? null,
      waiting: service?.waitingAmount.toFixed(2) ?? null, adjustment: service?.adjustmentAmount.toFixed(2) ?? '0.00',
      tip: service?.tip.toFixed(2) ?? '0.00', serviceAmount: service?.serviceAmount.toFixed(2) ?? '0.00',
      nightAmount: service?.nightAmount.toFixed(2) ?? '0.00', vat: service?.vatAmount.toFixed(2) ?? '0.00',
      total: closedTotal?.toFixed(2) ?? null, paid: paid.toFixed(2),
      outstanding: closedTotal ? Prisma.Decimal.max(0, closedTotal.sub(paid)).toFixed(2) : '0.00',
      paymentMethod: service?.paymentMethod ?? quoteLine?.paymentMethod ?? row.authorizedPaymentMethod,
      note: documentState('activeNoteId'), invoice: documentState('activeInvoiceId'), block: null,
    }
    if (closing) {
      if (!quoteLine) view.block = 'El tramo no está incluido en la cotización aceptada.'
      else if (row.requestDraft) view.block = 'La solicitud todavía no es una reservación.'
      else {
        const snapshot = await getFinancialCloseSnapshot({
          reservationId: row.id, budgetAmount: quoteLine.budgetAmount, category: row.category,
          rateGroupId: itinerary.rateGroupId ?? row.client?.rateGroupId ?? null, vehicleCapacity: row.vehicle?.capacity ?? null,
        }, db)
        const waiting = new Prisma.Decimal(snapshot.waitingCostAtClose ?? 0)
        if (snapshot.waitingMarksAtClose > 0 && snapshot.waitingCostAtClose == null) view.block = 'Falta configurar la tarifa de Waiting Time.'
        const foraneo = snapshot.foraneoPricing
        if (row.category === 'foraneo' && !foraneo) view.block = 'Falta el desglose foráneo.'
        const fare = row.paymentType === 'courtesy' ? new Prisma.Decimal(0)
          : foraneo ? new Prisma.Decimal(foraneo.chargeSubtotal ?? foraneo.subtotal) : quoteLine.budgetAmount.add(waiting)
        const contractType = foraneo?.settlement?.servicePercent === 10 ? 'service_included' : row.contractTypeSnapshot ?? 'without_service'
        const tip = resolveTipSelection({
          subtotal: fare, submittedTip: 0,
          tipPercent: contractType === 'service_included' || row.paymentType === 'courtesy' ? 0 : input.tipPercent,
          contractType, tipAllowed: row.tipAllowedSnapshot ?? true, requiresPercent: true,
        })
        const vatRate = row.vatRateSnapshot ?? 'standard_16'
        const financials = foraneo ? calculateForaneoFinancials(foraneo, tip.tip, tip.tipPercent)
          : calculateServiceFinancials({ subtotalBeforeTip: fare, ...tip, contractType, vatRate, scheduledAt: row.scheduledAt })
        const method = quoteLine.paymentMethod ?? row.authorizedPaymentMethod
        if (row.paymentType === 'direct' && (!method || !DIRECT_PAYMENT_METHODS.includes(method as typeof DIRECT_PAYMENT_METHODS[number]))) {
          view.block = 'Defina la forma de cobro directo antes del cierre.'
        }
        Object.assign(view, {
          waiting: snapshot.waitingCostAtClose == null && snapshot.waitingMarksAtClose > 0 ? null : waiting.toFixed(2),
          total: financials.total.toFixed(2), tip: tip.tip.toFixed(2), vat: financials.vatAmount.toFixed(2),
          serviceAmount: financials.serviceAmount.toFixed(2), nightAmount: financials.nightAmount.toFixed(2),
          adjustment: fare.sub(quoteLine.budgetAmount).sub(waiting).toFixed(2),
        })
        let creditTerms: ReturnType<typeof creditTermsAtClose> = { scheduledCollectionAt: null }
        try {
          creditTerms = creditTermsAtClose(row.completedAt, row.client?.creditDays ?? 0,
            row.paymentType !== 'direct' && !isPrepaidPaymentType(row.paymentType) && financials.total.gt(0), row.creditAgreement, row.clientId)
        } catch (error) { view.block = (error as Error).message }
        closeInputs.push({
          reservationId: row.id, fare, ...tip, scheduledAt: row.scheduledAt, vatRate, contractType,
          paymentMethod: method ?? 'transfer', paymentType: row.paymentType,
          paidAt: null, scheduledCollectionAt: creditTerms.scheduledCollectionAt, source: 'ops', userId: '', ip: null,
          snapshot: { ...snapshot, creditTermsAtClose: creditTerms.creditTermsAtClose, acceptedQuoteIdAtClose: quote!.id, acceptedQuoteFolioAtClose: quote!.folio },
        })
      }
      if (view.block) blocks.push('Tramo ' + row.itinerarySequence + ': ' + view.block)
    }
    rows.push(view)
  }
  if (!pending.length && !cancel.length) blocks.push('No hay cierres pendientes en este corte.')
  const rowSum = (list: typeof rows, field: 'total' | 'paid' | 'outstanding' | 'waiting') =>
    sum(list.map(row => new Prisma.Decimal(row[field] ?? 0))).toFixed(2)
  const collections = (await accountInvoiceCollections(db, [itineraryId])).get(itineraryId)!
  const invoicePayments = Prisma.Decimal.min(rowSum(rows, 'outstanding'), collections.additionalPaid)
  const view: ServiceInvoiceView = {
    itineraryId, folio: itinerary.folio,
    quote: quote ? { id: quote.id, folio: quote.folio, total: quote.budgetTotal.toFixed(2), currency: quote.currency } : null,
    quotedGlobalConcepts,
    quoteAllocation: quote ? previewAcceptedQuoteAllocation(quote) : null,
    version: '', throughReservationId: through?.id ?? null, terminatedEarly: segments.some(row => row.events.length > 0),
    blocks, closeIds: pending.map(row => row.id), cancelIds: cancel.map(row => row.id),
    directPaymentTotal: rowSum(rows.filter(row => pending.some(item => item.id === row.id && item.paymentType === 'direct')), 'total'),
    totals: {
      newCharges: rowSum(rows.filter(row => pending.some(item => item.id === row.id)), 'total'),
      closed: rowSum(rows.filter(row => row.closed), 'total'), selected: rowSum(rows.filter(row => row.selected), 'total'),
      waiting: rowSum(rows.filter(row => row.selected), 'waiting'), paid: new Prisma.Decimal(rowSum(rows, 'paid')).add(invoicePayments).toFixed(2),
      outstanding: new Prisma.Decimal(rowSum(rows, 'outstanding')).sub(invoicePayments).toFixed(2),
      invoicePayments: invoicePayments.toFixed(2), sharedPartialInvoices: collections.sharedPartialInvoices,
      unappliedAdvances: sum(advances.map(payment => Prisma.Decimal.max(0, payment.amount.sub(sum(payment.applications.map(app => app.amount)))))).toFixed(2),
    },
    rows,
  }
  view.version = hash({ input, view, updated: segments.map(row => [row.id, row.updatedAt, row.startedAt, row.driverId, row.vehicleId]),
    closeInputs, quoteUpdated: quote?.updatedAt })
  return { view, closeInputs, segments, pending, cancel }
}

export async function readServiceInvoicePreview(itineraryId: string, input: ServiceInvoicePreviewInput, db: Prisma.TransactionClient) {
  return (await buildInvoice(db, itineraryId, input)).view
}

export async function previewServiceInvoice(itineraryId: string, input: ServiceInvoicePreviewInput) {
  return prisma.$transaction(tx => readServiceInvoicePreview(itineraryId, input, tx),
    { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 30000 })
}

export async function closeServiceInvoice(itineraryId: string, input: CloseServiceInvoiceInput, userId: string, ip: string | null) {
  const previewInput = { mode: input.mode, throughReservationId: input.throughReservationId, tipPercent: input.tipPercent }
  const commandHash = hash(input)
  try {
    const result = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM itineraries WHERE id = ${itineraryId}::uuid FOR UPDATE`
      const previous = await tx.auditLog.findFirst({
        where: { resource: 'service_invoice', resourceId: itineraryId, payload: { path: ['requestId'], equals: input.requestId } },
        select: { payload: true },
      })
      if (previous) {
        if ((previous.payload as { commandHash?: string }).commandHash !== commandHash) return fail('La clave de confirmación ya se utilizó para otro corte.', 409)
        return { replayed: true, closedIds: [] as string[], cancelledIds: [] as string[] }
      }
      await tx.$queryRaw`SELECT id FROM reservations WHERE itinerary_id = ${itineraryId}::uuid ORDER BY id FOR UPDATE`
      const plan = await buildInvoice(tx, itineraryId, previewInput)
      if (plan.view.version !== input.expectedVersion) return fail('La cuenta cambió. Actualice la vista previa antes de confirmar.', 409)
      if (plan.view.blocks.length) return fail(plan.view.blocks.join(' '))
      if (new Prisma.Decimal(plan.view.directPaymentTotal).gt(0) && !input.confirmDirectPayment) {
        return fail('Confirme expresamente que recibió el cobro directo mostrado.')
      }
      const now = new Date()
      for (const close of plan.closeInputs) {
        const row = plan.pending.find(item => item.id === close.reservationId)!
        await createFinancialCloseRecords(tx, {
          ...close, userId, ip, notes: input.reason,
          paidAt: row.paymentType === 'direct' ? now : null,
        })
      }
      for (const row of plan.cancel) {
        const changed = await tx.reservation.updateMany({
          where: { id: row.id, updatedAt: row.updatedAt, startedAt: null, service: null },
          data: { status: 'cancelled', operationalStatus: 'cancelled', cancelledAt: now, cancellationReason: input.reason },
        })
        if (changed.count !== 1) return fail('Un tramo cambió durante el cierre. Recargue la cuenta.', 409)
        await createReservationEvent(tx, {
          reservationId: row.id, type: 'service_cancelled', source: 'ops', actorUserId: userId,
          previousValue: row.operationalStatus ?? row.status, newValue: 'cancelled', reason: input.reason,
          metadata: { invoiceEarlyClosure: true, earlyClosureReservationId: plan.view.throughReservationId, requestId: input.requestId },
        })
        await tx.auditLog.create({ data: { action: 'UPDATE', resource: 'reservation', resourceId: row.id, userId, ip: ip ?? undefined,
          payload: { invoiceEarlyClosure: true, reason: input.reason, status: 'cancelled', requestId: input.requestId } } })
        // Cancel unpaid requests, retaining all receipts/applications for reconciliation.
        await tx.paymentRequest.updateMany({
          where: { reservationId: row.id, status: { in: ['pending', 'partially_paid', 'paid'] } },
          data: { status: 'cancelled', cancelledAt: now, cancelledById: userId, cancellationReason: input.reason },
        })
      }
      await tx.auditLog.create({ data: {
        action: 'UPDATE', resource: 'service_invoice', resourceId: itineraryId, userId, ip: ip ?? undefined,
        payload: { requestId: input.requestId, commandHash, mode: input.mode, reason: input.reason,
          throughReservationId: plan.view.throughReservationId, closedIds: plan.view.closeIds, cancelledIds: plan.view.cancelIds,
          total: plan.view.totals.selected, directPaymentConfirmed: input.confirmDirectPayment },
      } })
      return { replayed: false, closedIds: plan.view.closeIds, cancelledIds: plan.view.cancelIds }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 30000 })
    for (const id of result.closedIds) emitToOps('reservation:financial_closed', { id, timestamp: new Date().toISOString() })
    for (const id of result.cancelledIds) {
      emitToOps('reservation:status_changed', { id, to: 'cancelled', timestamp: new Date().toISOString() })
      emitToPassenger(id, 'trip:status_changed', { status: 'cancelled', reason: input.reason, timestamp: new Date().toISOString() })
      const reservation = await prisma.reservation.findUnique({ where: { id }, select: { folio: true, driverId: true } })
      if (reservation?.driverId) {
        const driverUser = await prisma.user.findFirst({ where: { driverId: reservation.driverId }, select: { id: true } })
        if (driverUser) emitToDriver(driverUser.id, 'trip:cancelled', { id, folio: reservation.folio })
      }
    }
    emitDashboardUpdate('service_invoice:closed')
    return result
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2034', 'P2002'].includes(error.code)) {
      return fail('Otro usuario actualizó la cuenta. Recargue antes de confirmar; no se duplicó el cierre.', 409)
    }
    throw error
  }
}
