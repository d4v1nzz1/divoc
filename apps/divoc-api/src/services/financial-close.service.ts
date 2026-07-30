import { Prisma } from '@divoc/db'
import type { PaymentMethod, PaymentType, ReservationEventSource } from '@divoc/shared-types'
import { createReservationEvent } from './reservation-events.service'
import { getEstimatedWaitingCost, getTotalWaitingMarksCount } from './waiting-time.service'

export async function getFinancialCloseSnapshot(input: {
  reservationId: string
  budgetAmount: Prisma.Decimal | null
  category: string | null
  rateGroupId: string | null
  vehicleCapacity: number | null
}) {
  const waitingMarksAtClose = await getTotalWaitingMarksCount(input.reservationId)
  const waitingCostAtClose = await getEstimatedWaitingCost({
    category: input.category,
    rateGroupId: input.rateGroupId,
    vehicleCapacity: input.vehicleCapacity,
    marksCount: waitingMarksAtClose,
  })
  return {
    budgetAmountAtClose: input.budgetAmount?.toString() ?? null,
    waitingCostAtClose: waitingCostAtClose?.toString() ?? null,
    waitingMarksAtClose,
  }
}

export async function createFinancialCloseRecords(
  tx: Prisma.TransactionClient,
  input: {
    reservationId: string
    fare: Prisma.Decimal
    tip: Prisma.Decimal
    paymentMethod: PaymentMethod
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
      budgetAmountAtClose: string | null
      waitingCostAtClose: string | null
      waitingMarksAtClose: number
    }
  },
) {
  const total = input.fare.add(input.tip)
  const service = await tx.service.create({
    data: {
      reservationId: input.reservationId,
      fare: input.fare,
      tip: input.tip,
      total,
      paymentMethod: input.paymentMethod as never,
      startOdometer: input.startOdometer,
      endOdometer: input.endOdometer,
      notes: input.notes,
      paidAt: input.paidAt,
      scheduledCollectionAt: input.scheduledCollectionAt,
    },
  })
  await createReservationEvent(tx, {
    reservationId: input.reservationId,
    type: 'financial_closed',
    source: input.source,
    actorUserId: input.userId,
    newValue: total.toString(),
    metadata: {
      fare: Number(input.fare.toString()),
      tip: Number(input.tip.toString()),
      paymentMethod: input.paymentMethod,
      paymentType: input.paymentType,
      paidAt: input.paidAt?.toISOString() ?? null,
      scheduledCollectionAt: input.scheduledCollectionAt?.toISOString() ?? null,
      ...input.snapshot,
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
        paymentMethod: input.paymentMethod,
        paymentType: input.paymentType,
        paidAt: input.paidAt?.toISOString() ?? null,
        scheduledCollectionAt: input.scheduledCollectionAt?.toISOString() ?? null,
        ...input.snapshot,
      },
    },
  })
  return service
}
