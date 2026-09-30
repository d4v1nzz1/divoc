import { getForaneoClosePricing, calculateForaneoFinancials } from './foraneo-pricing.service'
import { prisma, Prisma } from '@divoc/db'
import { DIRECT_PAYMENT_METHODS, type DirectPaymentMethod } from '@divoc/shared-types'
import { createFinancialCloseRecords, getFinancialCloseSnapshot } from './financial-close.service'
import { calculateServiceFinancials, resolveTipSelection } from './financial-calculation'
import { createReservationEvent } from './reservation-events.service'

const activeSegments = {
  archivedAt: null,
  status: { notIn: ['cancelled', 'no_show', 'merged'] as Array<'cancelled' | 'no_show' | 'merged'> },
}

export async function getDeferredCollectionPosition(itineraryId: string, reservationId: string) {
  const last = await prisma.reservation.findFirst({
    where: { itineraryId, ...activeSegments },
    orderBy: { itinerarySequence: 'desc' },
    select: { id: true },
  })
  return { deferred: last?.id !== reservationId }
}

function conflict(message: string) {
  return Object.assign(new Error(message), { statusCode: 422 })
}

export async function getEarlyClosureSegments(itineraryId: string, reservationId: string, db: Prisma.TransactionClient = prisma) {
  const current = await db.reservation.findFirst({
    where: { id: reservationId, itineraryId, ...activeSegments },
    select: { itinerarySequence: true, operationalStatus: true },
  })
  if (!current || !['finishing', 'completed'].includes(current.operationalStatus ?? '')) {
    throw conflict('Finalice el recorrido del tramo actual antes de cerrar el servicio.')
  }
  const remaining = await db.reservation.findMany({
    where: { itineraryId, itinerarySequence: { gt: current.itinerarySequence }, ...activeSegments },
    orderBy: { itinerarySequence: 'asc' },
    select: { id: true, folio: true, itinerarySequence: true, status: true, operationalStatus: true,
      driverId: true, vehicleId: true, startedAt: true, service: { select: { id: true } } },
  })
  if (remaining.some(row => row.service || row.startedAt || !['pending', 'confirmed', 'assigned'].includes(row.status)
    || (row.operationalStatus !== null && row.operationalStatus !== 'assigned'))) {
    throw conflict('Un tramo posterior ya inició o tiene cierre financiero. Contacte a Operaciones para revisar el servicio.')
  }
  return remaining
}

export async function cancelEarlyClosureSegments(
  tx: Prisma.TransactionClient, segments: Awaited<ReturnType<typeof getEarlyClosureSegments>>,
  input: { reservationId: string; userId: string; reason: string; now: Date },
) {
  for (const segment of segments) {
    const changed = await tx.reservation.updateMany({
      where: { id: segment.id, status: segment.status, operationalStatus: segment.operationalStatus,
        driverId: segment.driverId, vehicleId: segment.vehicleId, startedAt: null, service: null },
      data: { status: 'cancelled', operationalStatus: 'cancelled', cancelledAt: input.now, cancellationReason: input.reason },
    })
    if (changed.count !== 1) throw conflict('Cambió un tramo posterior. Recargue el servicio antes de confirmar el cierre.')
    await createReservationEvent(tx, {
      reservationId: segment.id, type: 'service_cancelled', source: 'driver', actorUserId: input.userId,
      previousValue: segment.operationalStatus ?? segment.status, newValue: 'cancelled', reason: input.reason,
      metadata: { earlyClosureReservationId: input.reservationId },
    })
    await tx.auditLog.create({ data: {
      action: 'UPDATE', resource: 'reservation', resourceId: segment.id, userId: input.userId,
      payload: { status: 'cancelled', source: 'driver', reason: input.reason, earlyClosureReservationId: input.reservationId },
    } })
  }
}

export async function prepareDeferredCollection(
  itineraryId: string,
  reservationId: string,
  db: Prisma.TransactionClient = prisma,
  throughCurrentSegment = false,
) {
  const allSegments = await db.reservation.findMany({
    where: { itineraryId, ...activeSegments },
    orderBy: { itinerarySequence: 'asc' },
    include: {
      service: true,
      itinerary: { select: { rateGroupId: true } },
      client: { select: { rateGroupId: true } },
      vehicle: { select: { capacity: true } },
    },
  })
  const current = allSegments.find(segment => segment.id === reservationId)
  const segments = throughCurrentSegment && current
    ? allSegments.filter(segment => segment.itinerarySequence <= current.itinerarySequence)
    : allSegments
  if (segments.at(-1)?.id !== reservationId) throw conflict('El cobro se realiza en el último tramo del servicio.')
  if (segments.some((segment) => segment.paymentType !== 'direct'))
    throw conflict('Todo al Final requiere Cobro Directo en todos los tramos.')
  if (segments.some((segment) => segment.id !== reservationId && segment.operationalStatus !== 'completed')) {
    throw conflict('Complete los tramos anteriores antes de cobrar el servicio.')
  }
  const pending = segments.filter((segment) => !segment.service || segment.manuallyRegularizedAt)
  if (pending.length !== segments.length)
    throw conflict('El servicio ya tiene un cierre financiero. Revise el cobro registrado.')
  const lines = []
  for (const segment of pending) {
    if (segment.manuallyRegularizedAt && segment.service) {
      const charges = await db.passengerCharge.findMany({ where: { allocation: { serviceId: segment.service.id } }, include: { paymentApplications: true } })
      if (charges.some(c => c.activeInvoiceId)) throw conflict('Un tramo regularizado ya está facturado. Gestione el cobro conjunto desde Facturación.')
      const balance = charges.reduce((n,c) => n.add(c.total).sub(c.paymentApplications.reduce((paid,a) => paid.add(a.amount),new Prisma.Decimal(0))),new Prisma.Decimal(0))
      if (balance.lte(0)) continue
      const ratio = balance.div(segment.service.total)
      lines.push({ segment, manualBalance: balance, paymentMethod: (segment.authorizedPaymentMethod && DIRECT_PAYMENT_METHODS.includes(segment.authorizedPaymentMethod as DirectPaymentMethod) ? segment.authorizedPaymentMethod : 'cash') as DirectPaymentMethod,
        foraneoPricing: null, fare: segment.service.fare.mul(ratio).toDecimalPlaces(2), waitingAmount: segment.service.waitingAmount.mul(ratio).toDecimalPlaces(2), quotedAmount: (segment.service.quoteSubtotal ?? segment.service.fare).mul(ratio).toDecimalPlaces(2),
        snapshot: { budgetAmountAtClose: segment.service.quoteSubtotal?.toFixed(2) ?? null, waitingCostAtClose: segment.service.waitingAmount.toFixed(2), waitingMarksAtClose: 0, acceptedQuoteIdAtClose: '', acceptedQuoteFolioAtClose: 'Regularización manual' } })
      continue
    }
    const quote = await db.serviceQuote.findFirst({
      where: { status: 'accepted', lines: { some: { reservationId: segment.id } } },
      orderBy: { acceptedAt: 'desc' },
      select: {
        id: true,
        folio: true,
        lines: { where: { reservationId: segment.id }, take: 1, select: { budgetAmount: true, paymentMethod: true } },
      },
    })
    const quoteLine = quote?.lines[0]
    if (!quote || !quoteLine) throw conflict(`El tramo ${segment.folio} no tiene una cotización aceptada.`)
    const method = quoteLine.paymentMethod ?? segment.authorizedPaymentMethod
    if (!method || !DIRECT_PAYMENT_METHODS.includes(method as DirectPaymentMethod))
      throw conflict(`El tramo ${segment.folio} no tiene una forma de pago definida.`)
    const snapshot = await getFinancialCloseSnapshot({
      reservationId: segment.id,
      budgetAmount: segment.budgetAmount,
      category: segment.category,
      rateGroupId: segment.itinerary.rateGroupId ?? segment.client?.rateGroupId ?? null,
      vehicleCapacity: segment.vehicle?.capacity ?? null,
    })
    if (snapshot.waitingMarksAtClose > 0 && snapshot.waitingCostAtClose == null)
      throw conflict(`Falta la tarifa de Waiting Time del tramo ${segment.folio}.`)
    const waitingAmount = new Prisma.Decimal(snapshot.waitingCostAtClose ?? 0)
    const foraneoPricing = snapshot.foraneoPricing ?? null
    lines.push({
      segment, manualBalance: null as Prisma.Decimal | null,
      paymentMethod: method as DirectPaymentMethod,
      foraneoPricing,
      fare: foraneoPricing ? new Prisma.Decimal(foraneoPricing.chargeSubtotal ?? foraneoPricing.subtotal) : quoteLine.budgetAmount.plus(waitingAmount),
      waitingAmount,
      quotedAmount: quoteLine.budgetAmount,
      snapshot: {
        ...snapshot,
        budgetAmountAtClose: quoteLine.budgetAmount.toFixed(2),
        acceptedQuoteIdAtClose: quote.id,
        acceptedQuoteFolioAtClose: quote.folio,
      },
    })
  }
  return lines
}

type CollectionLines = Awaited<ReturnType<typeof prepareDeferredCollection>>

function collectionTotals(lines: CollectionLines) {
  const sum = (values: Prisma.Decimal[]) =>
    values.reduce((total, amount) => total.plus(amount), new Prisma.Decimal(0)).toFixed(2)
  return Object.fromEntries(
    ([0, 10, 15, 20] as const).map((percent) => [
      percent,
      sum(
        lines.map((line) => {
          if (line.manualBalance) return line.manualBalance
          const tip = resolveTipSelection({
            subtotal: line.fare,
            submittedTip: 0,
            tipPercent: (line.foraneoPricing?.settlement?.servicePercent === 10 || line.segment.contractTypeSnapshot === 'service_included') ? 0 : percent,
            contractType: line.foraneoPricing?.settlement?.servicePercent === 10 ? 'service_included' : line.segment.contractTypeSnapshot,
            tipAllowed: line.segment.tipAllowedSnapshot,
            requiresPercent: true,
          })
          return (line.foraneoPricing ? calculateForaneoFinancials(line.foraneoPricing, tip.tip, tip.tipPercent) : calculateServiceFinancials({
            subtotalBeforeTip: line.fare,
            ...tip,
            scheduledAt: line.segment.scheduledAt,
            vatRate: line.segment.vatRateSnapshot,
            contractType: line.segment.contractTypeSnapshot,
          })).total
        }),
      ),
    ]),
  )
}

export function deferredCollectionPreview(lines: CollectionLines) {
  const first = lines[0]
  if (!first) throw conflict('No hay tramos pendientes de cobro.')
  const sum = (values: Prisma.Decimal[]) =>
    values.reduce((total, amount) => total.plus(amount), new Prisma.Decimal(0)).toFixed(2)
  return {
    quoteId: first.snapshot.acceptedQuoteIdAtClose,
    quoteFolio: first.snapshot.acceptedQuoteFolioAtClose,
    quotedAmount: sum(lines.map((line) => line.quotedAmount)),
    waitingAmount: sum(lines.map((line) => line.waitingAmount)),
    waitingMarks: lines.reduce((total, line) => total + line.snapshot.waitingMarksAtClose, 0),
    subtotal: sum(lines.map((line) => line.fare)),
    paymentMethod: first.paymentMethod,
    segmentCount: lines.length,
    totalsByTipPercent: collectionTotals(lines),
    paymentBreakdown: [...new Set(lines.map((line) => line.paymentMethod))].map((paymentMethod) => ({
      paymentMethod,
      totalsByTipPercent: collectionTotals(lines.filter((line) => line.paymentMethod === paymentMethod)),
    })),
    allowsTip: lines.some((line) => !line.manualBalance && line.foraneoPricing?.settlement?.servicePercent !== 10 && line.segment.contractTypeSnapshot !== 'service_included'),
    segments: lines.map(line => ({
      id: line.segment.id, folio: line.segment.folio, sequence: line.segment.itinerarySequence,
      quotedAmount: line.quotedAmount.toFixed(2), waitingAmount: line.waitingAmount.toFixed(2), subtotal: line.fare.toFixed(2),
    })),
  }
}

export async function closeDeferredCollection(
  tx: Prisma.TransactionClient,
  lines: CollectionLines,
  input: {
    userId: string
    ip: string | null
    source: 'driver' | 'ops'
    tipPercent?: 0 | 10 | 15 | 20
    notes?: string
    paidAt: Date
    paymentMethod?: DirectPaymentMethod
    paymentMethodChangeReason?: string
  },
) {
  for (const line of lines) {
    if (line.manualBalance && line.segment.service) {
      const serviceId = line.segment.service.id
      await tx.$queryRaw`SELECT id FROM services WHERE id = ${serviceId}::uuid FOR UPDATE`
      const charges = await tx.passengerCharge.findMany({ where: { allocation: { serviceId } }, include: { paymentApplications: true } })
      if (charges.some(c => c.activeInvoiceId)) throw conflict('El tramo regularizado fue facturado. Recargue el cobro.')
      const balances = charges.map(c => ({ id:c.id, amount:c.total.sub(c.paymentApplications.reduce((n,a) => n.add(a.amount),new Prisma.Decimal(0))) }))
      const total = balances.reduce((n,c) => n.add(c.amount),new Prisma.Decimal(0))
      if (!total.eq(line.manualBalance)) throw conflict('El saldo regularizado cambió. Recargue el cobro.')
      const payment = await tx.payment.create({ data: { kind:'historical',amount:total,method:input.paymentMethod ?? line.paymentMethod,receivedAt:input.paidAt,recordedById:input.userId,notes:`Todo al Final: tramo regularizado ${line.segment.folio}` } })
      for (const c of balances) if (c.amount.gt(0)) await tx.paymentApplication.create({data:{paymentId:payment.id,passengerChargeId:c.id,amount:c.amount,createdById:input.userId}})
      await tx.service.update({where:{id:serviceId},data:{paidAt:input.paidAt,scheduledCollectionAt:null}})
      await createReservationEvent(tx,{reservationId:line.segment.id,type:'payment_collected',source:input.source,actorUserId:input.userId,newValue:total.toFixed(2),metadata:{paymentId:payment.id,regularized:true,deferred:true}})
      await tx.auditLog.create({data:{action:'CREATE',resource:'payment',resourceId:payment.id,userId:input.userId,payload:{reservationId:line.segment.id,amount:total.toFixed(2),receivedAt:input.paidAt.toISOString(),source:input.source}}})
      continue
    }
    const tip = resolveTipSelection({
      subtotal: line.fare,
      submittedTip: 0,
      tipPercent: (line.foraneoPricing?.settlement?.servicePercent === 10 || line.segment.contractTypeSnapshot === 'service_included') ? 0 : (input.tipPercent ?? 0),
      contractType: line.foraneoPricing?.settlement?.servicePercent === 10 ? 'service_included' : line.segment.contractTypeSnapshot,
      tipAllowed: line.segment.tipAllowedSnapshot,
      requiresPercent: true,
    })
    await createFinancialCloseRecords(tx, {
      reservationId: line.segment.id,
      fare: line.fare,
      ...tip,
      scheduledAt: line.segment.scheduledAt,
      vatRate: line.segment.vatRateSnapshot,
      contractType: line.foraneoPricing?.settlement?.servicePercent === 10 ? 'service_included' : line.segment.contractTypeSnapshot,
      paymentMethod: input.paymentMethod ?? line.paymentMethod,
      paymentMethodChangeReason: input.paymentMethodChangeReason,
      paymentType: 'direct',
      paidAt: input.paidAt,
      scheduledCollectionAt: null,
      notes: input.notes,
      source: input.source,
      userId: input.userId,
      ip: input.ip,
      snapshot: { ...line.snapshot, quotedPaymentMethodAtClose: line.paymentMethod },
    })
  }
}
