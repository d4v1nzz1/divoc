import { prisma, Prisma } from '@divoc/db'
import { allocateFinancials } from './consolidation-money'
import type { PassengerBillingAllocationView, SegmentBillingView, UpdatePassengerAllocationPayload } from '@divoc/shared-types'

const MONEY_FIELDS = [
  'quoteSubtotal', 'waitingAmount', 'adjustmentAmount', 'fare', 'tip',
  'baseAmount', 'serviceAmount', 'nightAmount', 'taxBase', 'vatAmount', 'total',
] as const
type MoneyField = (typeof MONEY_FIELDS)[number]
type MoneyRecord = Record<MoneyField, Prisma.Decimal | null>

const cents = (value: Prisma.Decimal | string | number | null | undefined) =>
  value == null ? null : Math.round(Number(value.toString()) * 100)
const decimal = (value: number) => new Prisma.Decimal((value / 100).toFixed(2))

function splitCents(total: number | null, weights: number[]): Array<Prisma.Decimal | null> {
  if (total == null) return weights.map(() => null)
  const weightTotal = weights.reduce((sum, value) => sum + value, 0)
  if (weights.length === 0) return []
  if (weightTotal === 0) {
    const base = Math.trunc(total / weights.length)
    const remainder = total - base * weights.length
    return weights.map((_, index) => decimal(base + (index === weights.length - 1 ? remainder : 0)))
  }
  let assigned = 0
  return weights.map((weight, index) => {
    const share = index === weights.length - 1 ? total - assigned : Math.round(total * weight / weightTotal)
    assigned += share
    return decimal(share)
  })
}

function splitFinancials(source: MoneyRecord, weights: number[]) {
  const result = weights.map(() => ({} as MoneyRecord))
  for (const field of MONEY_FIELDS) {
    const shares = splitCents(cents(source[field]), weights)
    shares.forEach((share, index) => { result[index]![field] = share })
  }
  return result
}

function chargeMoneyData(values: MoneyRecord) {
  return {
    quoteSubtotal: values.quoteSubtotal,
    waitingAmount: values.waitingAmount ?? 0,
    adjustmentAmount: values.adjustmentAmount ?? 0,
    fare: values.fare ?? 0,
    tip: values.tip ?? 0,
    baseAmount: values.baseAmount ?? 0,
    serviceAmount: values.serviceAmount ?? 0,
    nightAmount: values.nightAmount ?? 0,
    taxBase: values.taxBase ?? 0,
    vatAmount: values.vatAmount ?? 0,
    total: values.total ?? 0,
  }
}

export async function createInitialPassengerAllocations(
  tx: Prisma.TransactionClient,
  service: MoneyRecord & { id: string; consolidationCostCenter?: string | null },
  reservationId: string,
  userId: string,
) {
  const reservation = await tx.reservation.findUniqueOrThrow({
    where: { id: reservationId },
    select: {
      id: true,
      driver: { select: { id: true, name: true, commissionPct: true, modality: true } },
      registrationMode: true, manuallyRegularizedAt: true,
      passengerId: true,
      passengerName: true,
      passengerAssignments: {
        orderBy: { itineraryPassenger: { sequence: 'asc' } },
        select: {
          itineraryPassenger: { select: { id: true, passengerId: true, name: true } },
        },
      },
    },
  })
  if (reservation.driver && reservation.registrationMode === 'regular' && !reservation.manuallyRegularizedAt) {
    const driver = reservation.driver
    if (driver.modality === 'salary' || driver.commissionPct !== null) await tx.service.update({ where: { id: service.id }, data: {
      commissionDriverId: driver.id, commissionDriverName: driver.name,
      commissionPercent: driver.modality === 'salary' ? 0 : driver.commissionPct,
      commissionBase: (service.taxBase ?? new Prisma.Decimal(0)).sub(service.tip ?? 0),
    } })
  }
  const subjects = reservation.passengerAssignments.length > 0
    ? reservation.passengerAssignments.map(({ itineraryPassenger }) => ({
        subjectKey: `itinerary:${itineraryPassenger.id}`,
        itineraryPassengerId: itineraryPassenger.id,
        passengerId: itineraryPassenger.passengerId,
        passengerName: itineraryPassenger.name,
      }))
    : [{
        subjectKey: reservation.passengerId ? `passenger:${reservation.passengerId}` : `reservation:${reservation.id}`,
        itineraryPassengerId: null,
        passengerId: reservation.passengerId,
        passengerName: reservation.passengerName,
      }]
  const split = splitFinancials(service, subjects.map(() => 1))
  if (service.consolidationCostCenter) {
    const shares = allocateFinancials({
      total: service.total!.toFixed(2), fare: service.fare!.toFixed(2), tip: '0.00',
      baseAmount: service.baseAmount!.toFixed(2), serviceAmount: service.serviceAmount!.toFixed(2),
      nightAmount: service.nightAmount!.toFixed(2), taxBase: service.taxBase!.toFixed(2),
      vatAmount: service.vatAmount!.toFixed(2), servicePercent: '0', nightPercent: '0',
    }, subjects.map(() => 1))
    shares.forEach((share, i) => {
      for (const field of ['total', 'fare', 'tip', 'baseAmount', 'serviceAmount', 'nightAmount', 'taxBase', 'vatAmount'] as const) split[i]![field] = new Prisma.Decimal(share[field])
      split[i]!.adjustmentAmount = split[i]!.fare!.sub(split[i]!.quoteSubtotal ?? 0).sub(split[i]!.waitingAmount ?? 0)
    })
  }
  const charges: Array<{ id: string; total: Prisma.Decimal }> = []
  for (const [index, subject] of subjects.entries()) {
    const allocation = await tx.passengerServiceAllocation.create({
      data: {
        serviceId: service.id,
        ...subject,
        charges: {
          create: {
            kind: 'base',
            createdById: userId,
            ...chargeMoneyData(split[index]!),
          },
        },
      },
      select: { charges: { select: { id: true, total: true } } },
    })
    // Keep financial close resilient if a transaction adapter omits an empty
    // nested selection.
    charges.push(...(allocation.charges ?? []))
  }
  return charges
}

const allocationSelect = {
  id: true,
  serviceId: true,
  subjectKey: true,
  itineraryPassengerId: true,
  passengerId: true,
  passengerName: true,
  charges: {
    orderBy: { createdAt: 'asc' as const },
    select: {
      id: true,
      kind: true,
      quoteSubtotal: true,
      waitingAmount: true,
      adjustmentAmount: true,
      fare: true,
      tip: true,
      baseAmount: true,
      serviceAmount: true,
      nightAmount: true,
      taxBase: true,
      vatAmount: true,
      total: true,
      activeNoteId: true,
      activeInvoiceId: true,
    },
  },
  service: {
    select: {
      paidAt: true,
      scheduledCollectionAt: true,
      reservation: {
        select: {
          id: true,
          folio: true,
          itinerarySequence: true,
          scheduledAt: true,
          pickup: true,
          dropoff: true,
          paymentType: true,
          clientId: true,
          itinerary: { select: { id: true, folio: true } },
        },
      },
    },
  },
} as const

type AllocationRow = Prisma.PassengerServiceAllocationGetPayload<{ select: typeof allocationSelect }>

const add = (rows: AllocationRow['charges'], field: MoneyField, predicate: (row: AllocationRow['charges'][number]) => boolean = () => true) =>
  rows.filter(predicate).reduce((sum, row) => sum.add(row[field] ?? 0), new Prisma.Decimal(0))

export function serializeBillingAllocation(row: AllocationRow): PassengerBillingAllocationView {
  const reservation = row.service.reservation
  return {
    id: row.id,
    serviceId: row.serviceId,
    reservationId: reservation.id,
    reservationFolio: reservation.folio,
    itineraryId: reservation.itinerary.id,
    itineraryFolio: reservation.itinerary.folio,
    sequence: reservation.itinerarySequence,
    scheduledAt: reservation.scheduledAt.toISOString(),
    pickup: reservation.pickup,
    dropoff: reservation.dropoff,
    subjectKey: row.subjectKey,
    itineraryPassengerId: row.itineraryPassengerId,
    passengerId: row.passengerId,
    passengerName: row.passengerName,
    paymentType: reservation.paymentType,
    paidAt: row.service.paidAt?.toISOString() ?? null,
    scheduledCollectionAt: row.service.scheduledCollectionAt?.toISOString() ?? null,
    total: add(row.charges, 'total').toFixed(2),
    notePending: add(row.charges, 'total', charge => charge.activeNoteId == null).toFixed(2),
    invoicePending: add(row.charges, 'total', charge => charge.activeInvoiceId == null).toFixed(2),
    hasIssuedNote: row.charges.some(charge => charge.activeNoteId != null),
    hasActiveInvoice: row.charges.some(charge => charge.activeInvoiceId != null),
    relatedInvoiceIds: [...new Set(row.charges.flatMap(charge => charge.activeInvoiceId ? [charge.activeInvoiceId] : []))],
  }
}

export async function listItineraryBillingAllocations(itineraryId: string, db: Pick<Prisma.TransactionClient, 'passengerServiceAllocation'> = prisma) {
  const rows = await db.passengerServiceAllocation.findMany({
    where: { service: { reservation: { itineraryId, status: 'completed' } } },
    select: allocationSelect,
    orderBy: [
      { service: { reservation: { itinerarySequence: 'asc' } } },
      { passengerName: 'asc' },
    ],
  })
  return rows.map(serializeBillingAllocation)
}

export async function listInvoiceableAllocations(clientId?: string) {
  const rows = await prisma.passengerServiceAllocation.findMany({
    where: {
      service: { reservation: { status: 'completed', ...(clientId ? { clientId } : {}) } },
      charges: { some: { activeInvoiceId: null } },
    },
    select: allocationSelect,
    orderBy: [{ service: { reservation: { scheduledAt: 'asc' } } }, { passengerName: 'asc' }],
  })
  return rows.map(serializeBillingAllocation).filter(row => Math.abs(Number(row.invoicePending)) >= 0.005)
}

export async function listSegmentBillingAvailability(clientId?: string): Promise<SegmentBillingView[]> {
  const rows = await prisma.passengerServiceAllocation.findMany({
    where: {
      service: { reservation: { status: 'completed', ...(clientId ? { clientId } : {}) } },
    },
    select: allocationSelect,
    orderBy: [{ service: { reservation: { scheduledAt: 'asc' } } }, { passengerName: 'asc' }],
  })
  const groups = new Map<string, AllocationRow[]>()
  for (const row of rows) groups.set(row.serviceId, [...(groups.get(row.serviceId) ?? []), row])

  return [...groups.values()].map(group => {
    const first = group[0]!
    const reservation = first.service.reservation
    const total = group.reduce((sum, row) => sum.add(add(row.charges, 'total')), new Prisma.Decimal(0))
    const notePending = group.reduce(
      (sum, row) => sum.add(add(row.charges, 'total', charge => charge.activeNoteId == null)),
      new Prisma.Decimal(0),
    )
    const invoicePending = group.reduce(
      (sum, row) => sum.add(add(row.charges, 'total', charge => charge.activeInvoiceId == null)),
      new Prisma.Decimal(0),
    )
    return {
      serviceId: first.serviceId,
      reservationId: reservation.id,
      reservationFolio: reservation.folio,
      itineraryId: reservation.itinerary.id,
      itineraryFolio: reservation.itinerary.folio,
      sequence: reservation.itinerarySequence,
      scheduledAt: reservation.scheduledAt.toISOString(),
      pickup: reservation.pickup,
      dropoff: reservation.dropoff,
      clientId: reservation.clientId,
      paymentType: reservation.paymentType,
      paidAt: first.service.paidAt?.toISOString() ?? null,
      scheduledCollectionAt: first.service.scheduledCollectionAt?.toISOString() ?? null,
      passengerCount: group.length,
      total: total.toFixed(2),
      notePending: notePending.toFixed(2),
      invoicePending: invoicePending.toFixed(2),
      noteEligible: !total.equals(0) && notePending.equals(total),
      invoiceEligible: !total.equals(0) && invoicePending.equals(total),
    }
  }).filter(row => Math.abs(Number(row.invoicePending)) >= 0.005)
}

export async function updateServicePassengerAllocations(
  serviceId: string,
  payload: UpdatePassengerAllocationPayload,
  userId: string,
  ip: string | null,
) {
  const service = await prisma.service.findUnique({
    where: { id: serviceId },
    select: {
      id: true,
      quoteSubtotal: true,
      waitingAmount: true,
      adjustmentAmount: true,
      fare: true,
      tip: true,
      baseAmount: true,
      serviceAmount: true,
      nightAmount: true,
      taxBase: true,
      vatAmount: true,
      total: true,
      passengerAllocations: { select: allocationSelect },
      reservation: { select: { registrationMode: true, manuallyRegularizedAt: true } },
    },
  })
  if (!service) throw Object.assign(new Error('Cierre financiero no encontrado'), { statusCode: 404 })
  // Historical receipts already belong to concrete charges. Moving their value
  // requires a payment reallocation, not merely editing the passenger split.
  const historicalReceipts = (service.reservation?.registrationMode === 'historical' || service.reservation?.manuallyRegularizedAt) ? await prisma.paymentApplication.count({ where: {
    passengerCharge: { allocation: { serviceId, service: { reservation: { OR: [{ registrationMode: 'historical' }, { manuallyRegularizedAt: { not: null } }] } } } },
  } }) : 0
  if (historicalReceipts > 0) throw Object.assign(new Error('La distribución del servicio extemporáneo tiene pagos aplicados y no puede modificarse'), { statusCode: 409 })
  const segmentDocumentCount = await prisma.passengerCharge.count({
    where: {
      allocation: { serviceId },
      OR: [
        { activeNote: { billingScope: 'segment', status: 'issued' } },
        { activeInvoice: { billingScope: 'segment', status: { not: 'cancelled' } } },
      ],
    },
  })
  if (segmentDocumentCount > 0) {
    throw Object.assign(
      new Error('La distribución queda bloqueada mientras exista una Nota o factura de tramo completo'),
      { statusCode: 409 },
    )
  }
  const expectedIds = new Set(service.passengerAllocations.map(row => row.id))
  const receivedIds = new Set(payload.allocations.map(row => row.allocationId))
  if (expectedIds.size !== receivedIds.size || [...expectedIds].some(id => !receivedIds.has(id))) {
    throw Object.assign(new Error('La distribución debe incluir a todos los pasajeros del tramo'), { statusCode: 422 })
  }
  const targetCents = payload.allocations.map(row => Math.round(row.total * 100))
  if (targetCents.reduce((sum, value) => sum + value, 0) !== cents(service.total)) {
    throw Object.assign(new Error('La suma por pasajero debe coincidir exactamente con el total del tramo'), { statusCode: 422 })
  }
  const targets = splitFinancials(service, targetCents)
  const batchId = crypto.randomUUID()
  await prisma.$transaction(async tx => {
    // Re-read the ledger inside the serializable transaction. This makes two
    // simultaneous reallocations contend on the same predicate instead of both
    // appending a delta calculated from stale charges.
    const currentAllocations = await tx.passengerServiceAllocation.findMany({
      where: { serviceId }, select: allocationSelect,
    })
    const currentSegmentDocumentCount = await tx.passengerCharge.count({
      where: {
        allocation: { serviceId },
        OR: [
          { activeNote: { billingScope: 'segment', status: 'issued' } },
          { activeInvoice: { billingScope: 'segment', status: { not: 'cancelled' } } },
        ],
      },
    })
    if (currentSegmentDocumentCount > 0) {
      throw Object.assign(new Error('La distribución fue bloqueada por un documento de tramo completo'), { statusCode: 409 })
    }
    const currentIds = new Set(currentAllocations.map(row => row.id))
    if (currentIds.size !== receivedIds.size || [...currentIds].some(id => !receivedIds.has(id))) {
      throw Object.assign(new Error('La distribución cambió; actualiza la vista'), { statusCode: 409 })
    }
    for (const [index, requested] of payload.allocations.entries()) {
      const allocation = currentAllocations.find(row => row.id === requested.allocationId)!
      const current = Object.fromEntries(MONEY_FIELDS.map(field => [field, add(allocation.charges, field)])) as MoneyRecord
      const delta = Object.fromEntries(MONEY_FIELDS.map(field => {
        const target = targets[index]![field]
        if (target == null) return [field, null]
        return [field, target.sub(current[field] ?? 0)]
      })) as MoneyRecord
      if (MONEY_FIELDS.every(field => delta[field] == null || delta[field]!.equals(0))) continue
      await tx.passengerCharge.create({
        data: {
          allocationId: allocation.id,
          kind: 'adjustment',
          adjustmentBatchId: batchId,
          adjustsChargeId: allocation.charges.find(charge => charge.kind === 'base')?.id,
          reason: payload.reason,
          createdById: userId,
          ...chargeMoneyData(delta),
        },
      })
    }
    await tx.auditLog.create({
      data: {
        action: 'UPDATE',
        resource: 'passenger_allocation',
        resourceId: serviceId,
        userId,
        ip: ip ?? undefined,
        payload: { serviceId, adjustmentBatchId: batchId, reason: payload.reason, allocations: payload.allocations },
      },
    })
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
  return listServiceBillingAllocations(serviceId)
}

export async function listServiceBillingAllocations(serviceId: string) {
  const rows = await prisma.passengerServiceAllocation.findMany({
    where: { serviceId },
    select: allocationSelect,
    orderBy: { passengerName: 'asc' },
  })
  return rows.map(serializeBillingAllocation)
}

export { allocationSelect, MONEY_FIELDS }
export type { AllocationRow, MoneyField }
