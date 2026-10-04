import { getForaneoClosePricing, calculateForaneoFinancials } from './foraneo-pricing.service'
import { prisma, Prisma } from '@divoc/db'
import type { PaymentMethod, PaymentType, ReservationEventSource } from '@divoc/shared-types'
import { createReservationEvent } from './reservation-events.service'
import { getEstimatedWaitingCost, getTotalWaitingMarksCount } from './waiting-time.service'
import { calculateServiceFinancials } from './financial-calculation'
import type { ClientContractType, VatRate } from '@divoc/shared-types'
import { createInitialPassengerAllocations } from './passenger-billing.service'
import { applyAdvancePaymentsAtClose } from './advance-payments.service'

export async function getFinancialCloseSnapshot(input: {
  reservationId: string
  budgetAmount: Prisma.Decimal | null
  category: string | null
  rateGroupId: string | null
  vehicleCapacity: number | null
}, db: Prisma.TransactionClient = prisma) {
  const waitingMarksAtClose = await getTotalWaitingMarksCount(input.reservationId, db)
  const waitingCostAtClose = await getEstimatedWaitingCost({
    category: input.category,
    rateGroupId: input.rateGroupId,
    vehicleCapacity: input.vehicleCapacity,
    marksCount: waitingMarksAtClose,
  }, db)
  return {
    ...(input.category === 'foraneo' ? { foraneoPricing: await getForaneoClosePricing(input.reservationId, db) } : {}),
    budgetAmountAtClose: input.budgetAmount?.toString() ?? null,
    waitingCostAtClose: waitingCostAtClose?.toString() ?? null,
    waitingMarksAtClose,
  }
}

export async function createFinancialCloseRecords(
  tx: Prisma.TransactionClient,
  input: {
    approvedConsolidationFinancials?: {
      consolidationId: string; costCenter: string; total: string; fare: string; baseAmount: string;
      servicePercent: string; serviceAmount: string; nightPercent: string; nightAmount: string;
      taxBase: string; vatAmount: string;
    }
    historical?: { service: number; night: number }
    reservationId: string
    fare: Prisma.Decimal
    tip: Prisma.Decimal
    tipPercent?: Prisma.Decimal | null
    scheduledAt: Date
    vatRate: VatRate
    contractType: ClientContractType
    paymentMethod: PaymentMethod
    paymentMethodChangeReason?: string
    paymentType: PaymentType
    paidAt: Date | null
    scheduledCollectionAt: Date | null
    startOdometer?: number
    endOdometer?: number
    notes?: string
    source: ReservationEventSource
    userId: string
    ip: string | null
    snapshot: {
      foraneoPricing?: import('@divoc/shared-types').ForaneoPricingView | null
      budgetAmountAtClose: string | null
      waitingCostAtClose: string | null
      waitingMarksAtClose: number
      acceptedQuoteIdAtClose?: string
      acceptedQuoteFolioAtClose?: string
      quotedPaymentMethodAtClose?: PaymentMethod
      creditTermsAtClose?: NonNullable<ReturnType<typeof import('./service-credit-date').creditTermsAtClose>['creditTermsAtClose']>
    }
  },
) {
  if (input.snapshot.foraneoPricing) {
    const row = await tx.reservation.findUniqueOrThrow({ where: { id: input.reservationId }, select: { itineraryId: true } })
    await tx.itinerary.update({ where: { id: row.itineraryId }, data: { updatedAt: new Date() } })
  }
  const foraneoPricing = input.snapshot.foraneoPricing ? await getForaneoClosePricing(input.reservationId, tx) : null
  if (input.snapshot.foraneoPricing && (!foraneoPricing || input.snapshot.foraneoPricing.updatedAt !== foraneoPricing.updatedAt)) {
    throw Object.assign(new Error('El desglose foráneo cambió; recargue antes de cobrar'), { statusCode: 409 })
  }
  if (foraneoPricing && !input.fare.equals(foraneoPricing.chargeSubtotal ?? foraneoPricing.subtotal)) {
    throw Object.assign(new Error('El importe foráneo cambió; recargue el desglose antes de cobrar'), { statusCode: 409 })
  }
  const foraneoFinancials = foraneoPricing ? calculateForaneoFinancials(foraneoPricing, input.tip, input.tipPercent) : null
  const calculated = foraneoFinancials ?? calculateServiceFinancials({
    historicalPercentages: input.historical,
    subtotalBeforeTip: input.fare,
    tip: input.tip,
    tipPercent: input.tipPercent,
    scheduledAt: input.scheduledAt,
    vatRate: input.vatRate,
    contractType: input.contractType,
  })
  if (input.approvedConsolidationFinancials) {
    const approved = input.approvedConsolidationFinancials
    const fields = ['baseAmount', 'servicePercent', 'serviceAmount', 'nightPercent', 'nightAmount', 'taxBase', 'vatAmount', 'total'] as const
    for (const field of fields) calculated[field] = new Prisma.Decimal(approved[field])
  }
  if (foraneoPricing) {
    const discountAmount = foraneoFinancials?.discountAmount ?? new Prisma.Decimal(0)
    foraneoPricing.closeBreakdown = { discountAmount: discountAmount.toFixed(2), serviceAmount: calculated.serviceAmount.toFixed(2), vatAmount: calculated.vatAmount.toFixed(2), total: calculated.total.toFixed(2) }
  }
  const quoteSubtotal = input.snapshot.budgetAmountAtClose == null
    ? null
    : new Prisma.Decimal(input.snapshot.budgetAmountAtClose)
  const waitingAmount = input.snapshot.waitingCostAtClose == null
    ? new Prisma.Decimal(0)
    : new Prisma.Decimal(input.snapshot.waitingCostAtClose)
  const adjustmentAmount = quoteSubtotal == null
    ? new Prisma.Decimal(0)
    : input.fare.sub(quoteSubtotal.add(waitingAmount))
  const service = await tx.service.create({
    data: {
      reservationId: input.reservationId,
      consolidationCostCenter: input.approvedConsolidationFinancials?.costCenter,
      ...(foraneoPricing && { foraneoPricing: foraneoPricing as unknown as Prisma.InputJsonObject }),
      fare: input.fare,
      tip: input.tip,
      quoteSubtotal,
      waitingAmount,
      adjustmentAmount,
      tipPercent: input.tipPercent,
      baseAmount: calculated.baseAmount,
      servicePercent: calculated.servicePercent,
      serviceAmount: calculated.serviceAmount,
      nightPercent: calculated.nightPercent,
      nightAmount: calculated.nightAmount,
      taxBase: calculated.taxBase,
      vatRate: calculated.vatRate,
      vatAmount: calculated.vatAmount,
      total: calculated.total,
      paymentMethod: input.paymentMethod as never,
      startOdometer: input.startOdometer,
      endOdometer: input.endOdometer,
      notes: input.notes,
      paidAt: input.paidAt,
      scheduledCollectionAt: input.scheduledCollectionAt,
    },
  })
  const quotedPaymentMethod = input.snapshot.quotedPaymentMethodAtClose
  if (input.source === 'driver' && quotedPaymentMethod && quotedPaymentMethod !== input.paymentMethod) {
    const reason = input.paymentMethodChangeReason?.trim() || 'Solicitud del pasajero'
    await createReservationEvent(tx, {
      reservationId: input.reservationId,
      type: 'direct_payment_method_set',
      source: 'driver',
      actorUserId: input.userId,
      previousValue: quotedPaymentMethod,
      newValue: input.paymentMethod,
      reason,
      metadata: { scope: 'collection', serviceId: service.id, acceptedQuoteId: input.snapshot.acceptedQuoteIdAtClose ?? null },
    })
    await tx.auditLog.create({ data: {
      action: 'UPDATE', resource: 'reservation', resourceId: input.reservationId,
      userId: input.userId, ip: input.ip ?? undefined,
      payload: { source: 'driver', scope: 'collection', previousPaymentMethod: quotedPaymentMethod,
        paymentMethod: input.paymentMethod, reason, serviceId: service.id },
    } })
  }
  if (input.paymentType === 'direct' && input.paidAt) {
    const payment = await tx.payment.create({
      data: {
        serviceId: service.id,
        kind: 'direct',
        amount: calculated.total,
        method: input.paymentMethod as never,
        receivedAt: input.paidAt,
        recordedById: input.userId,
        notes: input.notes,
      },
    })
    await tx.auditLog.create({
      data: {
        action: 'CREATE',
        resource: 'payment',
        resourceId: payment.id,
        userId: input.userId,
        ip: input.ip ?? undefined,
        payload: {
          kind: 'direct',
          serviceId: service.id,
          reservationId: input.reservationId,
          amount: calculated.total.toString(),
          method: input.paymentMethod,
          receivedAt: input.paidAt.toISOString(),
        },
      },
    })
  }
  const charges = await createInitialPassengerAllocations(tx, service, input.reservationId, input.userId)
  let effectivePaidAt = input.paidAt
  let effectiveScheduledCollectionAt = input.scheduledCollectionAt
  const advanceApplication = await applyAdvancePaymentsAtClose(tx, {
    reservationId: input.reservationId,
    serviceId: service.id,
    paymentType: input.paymentType,
    serviceTotal: calculated.total,
    charges,
    userId: input.userId,
    closedAt: new Date(),
  })
  if (input.paymentType === 'prepaid_50' || input.paymentType === 'prepaid_100') {
    effectivePaidAt = advanceApplication.paidAt
    effectiveScheduledCollectionAt = input.historical && !advanceApplication.paidAt
      ? input.scheduledCollectionAt : advanceApplication.scheduledCollectionAt
    await tx.service.update({
      where: { id: service.id },
      data: { paidAt: effectivePaidAt, scheduledCollectionAt: effectiveScheduledCollectionAt },
    })
  }
  await createReservationEvent(tx, {
    reservationId: input.reservationId,
    type: 'financial_closed',
    source: input.source,
    actorUserId: input.userId,
    newValue: calculated.total.toString(),
    metadata: {
      fare: Number(input.fare.toString()),
      tip: Number(input.tip.toString()),
      tipPercent: input.tipPercent == null ? null : Number(input.tipPercent.toString()),
      serviceAmount: Number(calculated.serviceAmount.toString()),
      nightAmount: Number(calculated.nightAmount.toString()),
      vatRate: calculated.vatRate,
      vatAmount: Number(calculated.vatAmount.toString()),
      total: Number(calculated.total.toString()),
      paymentMethod: input.paymentMethod,
      paymentType: input.paymentType,
      paidAt: effectivePaidAt?.toISOString() ?? null,
      scheduledCollectionAt: effectiveScheduledCollectionAt?.toISOString() ?? null,
      advanceApplied: advanceApplication.appliedAmount.toString(),
      ...input.snapshot,
      ...(foraneoPricing ? { foraneoPricing: foraneoPricing as unknown as Prisma.InputJsonObject } : { foraneoPricing: undefined }),
      registeredBy: input.source,
    },
  })
  await tx.auditLog.create({
    data: {
      action: 'UPDATE',
      resource: 'reservation',
      resourceId: input.reservationId,
      userId: input.userId,
      ip: input.ip ?? undefined,
      payload: {
        financialClosed: true,
        source: input.source,
        fare: Number(input.fare.toString()),
        tip: Number(input.tip.toString()),
        tipPercent: input.tipPercent == null ? null : Number(input.tipPercent.toString()),
        serviceAmount: Number(calculated.serviceAmount.toString()),
        nightAmount: Number(calculated.nightAmount.toString()),
        vatRate: calculated.vatRate,
        vatAmount: Number(calculated.vatAmount.toString()),
        total: Number(calculated.total.toString()),
        paymentMethod: input.paymentMethod,
        paymentType: input.paymentType,
        paidAt: effectivePaidAt?.toISOString() ?? null,
        scheduledCollectionAt: effectiveScheduledCollectionAt?.toISOString() ?? null,
        advanceApplied: advanceApplication.appliedAmount.toString(),
        ...input.snapshot,
      ...(foraneoPricing ? { foraneoPricing: foraneoPricing as unknown as Prisma.InputJsonObject } : { foraneoPricing: undefined }),
      },
    },
  })
  return service
}
