import { prisma, Prisma } from '@divoc/db'
import { DIRECT_PAYMENT_METHODS, type DirectPaymentMethod } from '@divoc/shared-types'
import { createFinancialCloseRecords, getFinancialCloseSnapshot } from './financial-close.service'
import { calculateServiceFinancials, resolveTipSelection } from './financial-calculation'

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

export async function prepareDeferredCollection(
  itineraryId: string,
  reservationId: string,
  db: Prisma.TransactionClient = prisma,
) {
  const segments = await db.reservation.findMany({
    where: { itineraryId, ...activeSegments },
    orderBy: { itinerarySequence: 'asc' },
    include: {
      service: true,
      itinerary: { select: { rateGroupId: true } },
      client: { select: { rateGroupId: true } },
      vehicle: { select: { capacity: true } },
    },
  })
  if (segments.at(-1)?.id !== reservationId) throw conflict('El cobro se realiza en el último tramo del servicio.')
  if (segments.some((segment) => segment.paymentType !== 'direct'))
    throw conflict('Todo al Final requiere Cobro Directo en todos los tramos.')
  if (segments.some((segment) => segment.id !== reservationId && segment.operationalStatus !== 'completed')) {
    throw conflict('Complete los tramos anteriores antes de cobrar el servicio.')
  }
  const pending = segments.filter((segment) => !segment.service)
  if (pending.length !== segments.length)
    throw conflict('El servicio ya tiene un cierre financiero. Revise el cobro registrado.')
  const lines = []
  for (const segment of pending) {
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
    lines.push({
      segment,
      paymentMethod: method as DirectPaymentMethod,
      fare: quoteLine.budgetAmount.plus(waitingAmount),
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
          const tip = resolveTipSelection({
            subtotal: line.fare,
            submittedTip: 0,
            tipPercent: line.segment.contractTypeSnapshot === 'service_included' ? 0 : percent,
            contractType: line.segment.contractTypeSnapshot,
            tipAllowed: line.segment.tipAllowedSnapshot,
            requiresPercent: true,
          })
          return calculateServiceFinancials({
            subtotalBeforeTip: line.fare,
            ...tip,
            scheduledAt: line.segment.scheduledAt,
            vatRate: line.segment.vatRateSnapshot,
            contractType: line.segment.contractTypeSnapshot,
          }).total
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
    allowsTip: lines.some((line) => line.segment.contractTypeSnapshot !== 'service_included'),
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
  },
) {
  for (const line of lines) {
    const tip = resolveTipSelection({
      subtotal: line.fare,
      submittedTip: 0,
      tipPercent: line.segment.contractTypeSnapshot === 'service_included' ? 0 : (input.tipPercent ?? 0),
      contractType: line.segment.contractTypeSnapshot,
      tipAllowed: line.segment.tipAllowedSnapshot,
      requiresPercent: true,
    })
    await createFinancialCloseRecords(tx, {
      reservationId: line.segment.id,
      fare: line.fare,
      ...tip,
      scheduledAt: line.segment.scheduledAt,
      vatRate: line.segment.vatRateSnapshot,
      contractType: line.segment.contractTypeSnapshot,
      paymentMethod: line.paymentMethod,
      paymentType: 'direct',
      paidAt: input.paidAt,
      scheduledCollectionAt: null,
      notes: input.notes,
      source: input.source,
      userId: input.userId,
      ip: input.ip,
      snapshot: line.snapshot,
    })
  }
}
