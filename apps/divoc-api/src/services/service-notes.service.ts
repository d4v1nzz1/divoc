import { prisma, Prisma } from '@divoc/db'
import type { ServiceNoteView } from '@divoc/shared-types'
import { businessDateKey } from '@divoc/shared-types'
import { getEstimatedWaitingCost, getTotalWaitingMarksCount } from './waiting-time.service'

const TERMINAL = ['completed', 'cancelled', 'no_show'] as const

const noteSelect = {
  id: true,
  folio: true,
  version: true,
  status: true,
  itineraryId: true,
  itinerary: { select: { folio: true } },
  clientId: true,
  client: { select: { name: true } },
  invoiceId: true,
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
  issuedBy: { select: { name: true } },
  cancelledAt: true,
  cancellationReason: true,
  lines: {
    orderBy: { sequence: 'asc' as const },
    select: {
      id: true,
      reservationId: true,
      serviceId: true,
      sequence: true,
      reservationFolio: true,
      scheduledAt: true,
      passengerName: true,
      pickup: true,
      dropoff: true,
      driverName: true,
      paymentType: true,
      paymentMethod: true,
      terminalStatus: true,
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
    },
  },
} as const

type NoteRow = Prisma.ServiceNoteGetPayload<{ select: typeof noteSelect }>

export function serializeServiceNote(note: NoteRow): ServiceNoteView {
  return {
    id: note.id,
    folio: note.folio,
    version: note.version,
    status: note.status,
    itineraryId: note.itineraryId,
    itineraryFolio: note.itinerary.folio,
    clientId: note.clientId,
    clientName: note.client.name,
    invoiceId: note.invoiceId,
    currency: note.currency,
    budgetTotal: note.budgetTotal?.toFixed(2) ?? null,
    waitingTotal: note.waitingTotal.toFixed(2),
    adjustmentTotal: note.adjustmentTotal?.toFixed(2) ?? null,
    fareTotal: note.fareTotal.toFixed(2),
    tipTotal: note.tipTotal.toFixed(2),
    baseTotal: note.baseTotal.toFixed(2),
    serviceTotal: note.serviceTotal.toFixed(2),
    nightTotal: note.nightTotal.toFixed(2),
    taxBaseTotal: note.taxBaseTotal.toFixed(2),
    vatTotal: note.vatTotal.toFixed(2),
    total: note.total.toFixed(2),
    issuedAt: note.issuedAt.toISOString(),
    issuedByName: note.issuedBy.name,
    cancelledAt: note.cancelledAt?.toISOString() ?? null,
    cancellationReason: note.cancellationReason,
    lines: note.lines.map(line => ({
      id: line.id,
      reservationId: line.reservationId,
      serviceId: line.serviceId,
      sequence: line.sequence,
      reservationFolio: line.reservationFolio,
      scheduledAt: line.scheduledAt.toISOString(),
      passengerName: line.passengerName,
      pickup: line.pickup,
      dropoff: line.dropoff,
      driverName: line.driverName,
      paymentType: line.paymentType,
      paymentMethod: line.paymentMethod,
      terminalStatus: line.terminalStatus,
      budgetAmount: line.budgetAmount?.toFixed(2) ?? null,
      waitingCost: line.waitingCost?.toFixed(2) ?? null,
      fare: line.fare.toFixed(2),
      adjustment: line.adjustment?.toFixed(2) ?? null,
      tip: line.tip.toFixed(2),
      tipPercent: line.tipPercent?.toFixed(2) ?? null,
      baseAmount: line.baseAmount.toFixed(2),
      servicePercent: line.servicePercent.toFixed(2),
      serviceAmount: line.serviceAmount.toFixed(2),
      nightPercent: line.nightPercent.toFixed(2),
      nightAmount: line.nightAmount.toFixed(2),
      taxBase: line.taxBase.toFixed(2),
      vatRate: line.vatRate,
      vatAmount: line.vatAmount.toFixed(2),
      total: line.total.toFixed(2),
    })),
  }
}

export async function getLatestNoteForItinerary(itineraryId: string): Promise<ServiceNoteView | null> {
  const note = await prisma.serviceNote.findFirst({
    where: { itineraryId },
    orderBy: { version: 'desc' },
    select: noteSelect,
  })
  return note ? serializeServiceNote(note) : null
}

export async function getServiceNote(noteId: string): Promise<ServiceNoteView> {
  const note = await prisma.serviceNote.findUnique({ where: { id: noteId }, select: noteSelect })
  if (!note) throw Object.assign(new Error('Nota no encontrada'), { statusCode: 404 })
  return serializeServiceNote(note)
}

type DraftLine = {
  reservationId: string
  serviceId: string | null
  sequence: number
  reservationFolio: string
  scheduledAt: Date
  passengerName: string
  pickup: string
  dropoff: string
  driverName: string | null
  paymentType: 'cxc' | 'direct' | 'courtesy'
  paymentMethod: 'cash' | 'card_zettle' | 'transfer' | 'check' | 'credit' | null
  terminalStatus: 'completed' | 'cancelled' | 'no_show'
  budgetAmount: Prisma.Decimal | null
  waitingCost: Prisma.Decimal | null
  fare: Prisma.Decimal
  adjustment: Prisma.Decimal | null
  tip: Prisma.Decimal
  tipPercent: Prisma.Decimal | null
  baseAmount: Prisma.Decimal
  servicePercent: Prisma.Decimal
  serviceAmount: Prisma.Decimal
  nightPercent: Prisma.Decimal
  nightAmount: Prisma.Decimal
  taxBase: Prisma.Decimal
  vatRate: 'reduced_8' | 'standard_16'
  vatAmount: Prisma.Decimal
  total: Prisma.Decimal
}

async function buildDraft(itineraryId: string) {
  const itinerary = await prisma.itinerary.findUnique({
    where: { id: itineraryId },
    select: {
      id: true,
      folio: true,
      reservations: {
        orderBy: { itinerarySequence: 'asc' },
        select: {
          id: true,
          folio: true,
          itinerarySequence: true,
          scheduledAt: true,
          passengerName: true,
          pickup: true,
          dropoff: true,
          status: true,
          paymentType: true,
          budgetAmount: true,
          category: true,
          clientId: true,
          vatRateSnapshot: true,
          client: { select: { rateGroupId: true } },
          driver: { select: { name: true } },
          vehicle: { select: { capacity: true } },
          service: { select: {
            id: true, fare: true, tip: true, tipPercent: true, baseAmount: true,
            servicePercent: true, serviceAmount: true, nightPercent: true, nightAmount: true,
            taxBase: true, vatRate: true, vatAmount: true, total: true, paymentMethod: true,
          } },
        },
      },
    },
  })
  if (!itinerary) throw Object.assign(new Error('Servicio no encontrado'), { statusCode: 404 })
  if (itinerary.reservations.length === 0) {
    throw Object.assign(new Error('El Servicio no contiene tramos'), { statusCode: 422 })
  }
  const open = itinerary.reservations.find(row => !TERMINAL.includes(row.status as never))
  if (open) throw Object.assign(new Error(`El tramo ${open.folio} todavía no está terminado`), { statusCode: 422 })
  const missingClose = itinerary.reservations.find(row => row.status === 'completed' && !row.service)
  if (missingClose) {
    throw Object.assign(new Error(`El tramo ${missingClose.folio} no tiene cierre financiero`), { statusCode: 422 })
  }
  const completed = itinerary.reservations.filter(row => row.status === 'completed')
  if (completed.length === 0) throw Object.assign(new Error('No hay tramos ejecutados para emitir la Nota'), { statusCode: 422 })
  const clientIds = new Set(completed.map(row => row.clientId).filter(Boolean))
  if (clientIds.size !== 1 || completed.some(row => !row.clientId)) {
    throw Object.assign(new Error('Los tramos facturables deben pertenecer al mismo cliente corporativo'), { statusCode: 422 })
  }
  const paymentTypes = new Set(completed.map(row => row.paymentType))
  if (paymentTypes.size !== 1) {
    throw Object.assign(
      new Error('Los tramos ejecutados deben tener el mismo tipo de pago para emitir la Nota'),
      { statusCode: 422 },
    )
  }

  const events = await prisma.reservationEvent.findMany({
    where: { reservationId: { in: completed.map(row => row.id) }, type: 'financial_closed' },
    orderBy: { createdAt: 'desc' },
    select: { reservationId: true, metadata: true },
  })
  const metadata = new Map<string, { waitingCostAtClose?: string | null }>()
  for (const event of events) {
    if (!metadata.has(event.reservationId)) {
      metadata.set(event.reservationId, (event.metadata ?? {}) as { waitingCostAtClose?: string | null })
    }
  }

  const lines: DraftLine[] = await Promise.all(itinerary.reservations.map(async row => {
    const executed = row.status === 'completed' && row.service != null
    let waitingCost: Prisma.Decimal | null = null
    if (executed) {
      const snapshot = metadata.get(row.id)?.waitingCostAtClose
      if (snapshot != null) {
        waitingCost = new Prisma.Decimal(snapshot)
      } else {
        const marks = await getTotalWaitingMarksCount(row.id)
        waitingCost = await getEstimatedWaitingCost({
          category: row.category,
          rateGroupId: row.client?.rateGroupId,
          vehicleCapacity: row.vehicle?.capacity,
          marksCount: marks,
        })
      }
    }
    const fare = executed ? row.service!.fare : new Prisma.Decimal(0)
    const tip = executed ? row.service!.tip : new Prisma.Decimal(0)
    const total = executed ? row.service!.total : new Prisma.Decimal(0)
    const tipPercent = executed ? (row.service!.tipPercent ?? null) : null
    // Fallbacks preserve readability for pre-migration financial rows and for
    // imported historical records, which intentionally remain tax-neutral.
    const legacyBase = fare.add(tip)
    const baseAmount = executed ? (row.service!.baseAmount ?? legacyBase) : new Prisma.Decimal(0)
    const servicePercent = executed ? (row.service!.servicePercent ?? new Prisma.Decimal(0)) : new Prisma.Decimal(0)
    const serviceAmount = executed ? (row.service!.serviceAmount ?? new Prisma.Decimal(0)) : new Prisma.Decimal(0)
    const nightPercent = executed ? (row.service!.nightPercent ?? new Prisma.Decimal(0)) : new Prisma.Decimal(0)
    const nightAmount = executed ? (row.service!.nightAmount ?? new Prisma.Decimal(0)) : new Prisma.Decimal(0)
    const taxBase = executed ? (row.service!.taxBase ?? legacyBase) : new Prisma.Decimal(0)
    const vatRate = executed ? (row.service!.vatRate ?? 'standard_16') : (row.vatRateSnapshot ?? 'standard_16')
    const vatAmount = executed ? (row.service!.vatAmount ?? new Prisma.Decimal(0)) : new Prisma.Decimal(0)
    const expected = row.budgetAmount != null && waitingCost != null
      ? row.budgetAmount.add(waitingCost)
      : row.budgetAmount
    const adjustment = executed && expected != null
      ? new Prisma.Decimal(Number(fare.toString()) - Number(expected.toString()))
      : null
    return {
      reservationId: row.id,
      serviceId: row.service?.id ?? null,
      sequence: row.itinerarySequence,
      reservationFolio: row.folio,
      scheduledAt: row.scheduledAt,
      passengerName: row.passengerName,
      pickup: row.pickup,
      dropoff: row.dropoff,
      driverName: row.driver?.name ?? null,
      paymentType: row.paymentType,
      paymentMethod: row.service?.paymentMethod ?? null,
      terminalStatus: row.status as DraftLine['terminalStatus'],
      budgetAmount: row.budgetAmount,
      waitingCost,
      fare,
      adjustment,
      tip,
      tipPercent,
      baseAmount,
      servicePercent,
      serviceAmount,
      nightPercent,
      nightAmount,
      taxBase,
      vatRate,
      vatAmount,
      total,
    }
  }))

  const executedLines = lines.filter(line => line.serviceId)
  const add = (field: 'waitingCost' | 'fare' | 'tip' | 'baseAmount' | 'serviceAmount' | 'nightAmount' | 'taxBase' | 'vatAmount' | 'total') =>
    executedLines.reduce((sum, line) => sum.add(line[field] ?? 0), new Prisma.Decimal(0))
  const hasBudget = executedLines.every(line => line.budgetAmount != null)
  const budgetTotal = hasBudget
    ? executedLines.reduce((sum, line) => sum.add(line.budgetAmount ?? 0), new Prisma.Decimal(0))
    : null
  const hasAdjustment = executedLines.every(line => line.adjustment != null)
  const adjustmentTotal = hasAdjustment
    ? executedLines.reduce((sum, line) => sum.add(line.adjustment ?? 0), new Prisma.Decimal(0))
    : null

  return {
    itinerary,
    clientId: [...clientIds][0]!,
    lines,
    totals: {
      budgetTotal,
      waitingTotal: add('waitingCost'),
      adjustmentTotal,
      fareTotal: add('fare'),
      tipTotal: add('tip'),
      baseTotal: add('baseAmount'),
      serviceTotal: add('serviceAmount'),
      nightTotal: add('nightAmount'),
      taxBaseTotal: add('taxBase'),
      vatTotal: add('vatAmount'),
      total: add('total'),
    },
  }
}

export async function previewServiceNote(itineraryId: string) {
  const draft = await buildDraft(itineraryId)
  return {
    itineraryId,
    itineraryFolio: draft.itinerary.folio,
    clientId: draft.clientId,
    currency: 'MXN',
    budgetTotal: draft.totals.budgetTotal?.toFixed(2) ?? null,
    waitingTotal: draft.totals.waitingTotal.toFixed(2),
    adjustmentTotal: draft.totals.adjustmentTotal?.toFixed(2) ?? null,
    fareTotal: draft.totals.fareTotal.toFixed(2),
    tipTotal: draft.totals.tipTotal.toFixed(2),
    baseTotal: draft.totals.baseTotal.toFixed(2),
    serviceTotal: draft.totals.serviceTotal.toFixed(2),
    nightTotal: draft.totals.nightTotal.toFixed(2),
    taxBaseTotal: draft.totals.taxBaseTotal.toFixed(2),
    vatTotal: draft.totals.vatTotal.toFixed(2),
    total: draft.totals.total.toFixed(2),
    lines: draft.lines.map(line => ({
      ...line,
      scheduledAt: line.scheduledAt.toISOString(),
      budgetAmount: line.budgetAmount?.toFixed(2) ?? null,
      waitingCost: line.waitingCost?.toFixed(2) ?? null,
      fare: line.fare.toFixed(2),
      adjustment: line.adjustment?.toFixed(2) ?? null,
      tip: line.tip.toFixed(2),
      tipPercent: line.tipPercent?.toFixed(2) ?? null,
      baseAmount: line.baseAmount.toFixed(2),
      servicePercent: line.servicePercent.toFixed(2),
      serviceAmount: line.serviceAmount.toFixed(2),
      nightPercent: line.nightPercent.toFixed(2),
      nightAmount: line.nightAmount.toFixed(2),
      taxBase: line.taxBase.toFixed(2),
      vatRate: line.vatRate,
      vatAmount: line.vatAmount.toFixed(2),
      total: line.total.toFixed(2),
    })),
  }
}

function generateNoteFolio(version: number): string {
  const date = businessDateKey().replace(/-/g, '')
  const suffix = crypto.randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase()
  return `NOT-${date}-${suffix}-V${version}`
}

export async function issueServiceNote(itineraryId: string, userId: string, ip: string | null): Promise<ServiceNoteView> {
  const draft = await buildDraft(itineraryId)
  const previous = await prisma.serviceNote.findFirst({
    where: { itineraryId },
    orderBy: { version: 'desc' },
    select: { id: true, version: true, status: true },
  })
  if (previous?.status === 'issued') {
    throw Object.assign(new Error('Este Servicio ya tiene una Nota emitida'), { statusCode: 409 })
  }
  const version = (previous?.version ?? 0) + 1

  try {
    const note = await prisma.$transaction(async tx => {
      const created = await tx.serviceNote.create({
        data: {
          folio: generateNoteFolio(version),
          version,
          itineraryId,
          clientId: draft.clientId,
          replacesNoteId: previous?.id,
          budgetTotal: draft.totals.budgetTotal,
          waitingTotal: draft.totals.waitingTotal,
          adjustmentTotal: draft.totals.adjustmentTotal,
          fareTotal: draft.totals.fareTotal,
          tipTotal: draft.totals.tipTotal,
          baseTotal: draft.totals.baseTotal,
          serviceTotal: draft.totals.serviceTotal,
          nightTotal: draft.totals.nightTotal,
          taxBaseTotal: draft.totals.taxBaseTotal,
          vatTotal: draft.totals.vatTotal,
          total: draft.totals.total,
          issuedById: userId,
          lines: {
            create: draft.lines.map(line => ({
              reservationId: line.reservationId,
              serviceId: line.serviceId,
              sequence: line.sequence,
              reservationFolio: line.reservationFolio,
              scheduledAt: line.scheduledAt,
              passengerName: line.passengerName,
              pickup: line.pickup,
              dropoff: line.dropoff,
              driverName: line.driverName,
              paymentType: line.paymentType,
              paymentMethod: line.paymentMethod,
              terminalStatus: line.terminalStatus,
              budgetAmount: line.budgetAmount,
              waitingCost: line.waitingCost,
              fare: line.fare,
              adjustment: line.adjustment,
              tip: line.tip,
              tipPercent: line.tipPercent,
              baseAmount: line.baseAmount,
              servicePercent: line.servicePercent,
              serviceAmount: line.serviceAmount,
              nightPercent: line.nightPercent,
              nightAmount: line.nightAmount,
              taxBase: line.taxBase,
              vatRate: line.vatRate,
              vatAmount: line.vatAmount,
              total: line.total,
            })),
          },
        },
        select: noteSelect,
      })
      await tx.auditLog.create({
        data: {
          action: 'CREATE',
          resource: 'service_note',
          resourceId: created.id,
          userId,
          ip: ip ?? undefined,
          payload: {
            folio: created.folio,
            itineraryId,
            version,
            fareTotal: created.fareTotal.toString(),
            tipTotal: created.tipTotal.toString(),
            total: created.total.toString(),
          } satisfies Prisma.InputJsonObject,
        },
      })
      return created
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
    return serializeServiceNote(note)
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw Object.assign(new Error('La Nota ya fue emitida por otro usuario; actualiza la vista'), { statusCode: 409 })
    }
    throw error
  }
}

export async function cancelServiceNote(
  noteId: string,
  reason: string,
  userId: string,
  ip: string | null,
): Promise<ServiceNoteView> {
  const existing = await prisma.serviceNote.findUnique({
    where: { id: noteId },
    select: { id: true, status: true, invoice: { select: { id: true, status: true } } },
  })
  if (!existing) throw Object.assign(new Error('Nota no encontrada'), { statusCode: 404 })
  if (existing.status === 'cancelled') throw Object.assign(new Error('La Nota ya está cancelada'), { statusCode: 409 })
  if (existing.invoice && existing.invoice.status !== 'cancelled') {
    throw Object.assign(new Error('Cancela primero la factura activa relacionada'), { statusCode: 422 })
  }
  const note = await prisma.$transaction(async tx => {
    const updated = await tx.serviceNote.update({
      where: { id: noteId },
      data: {
        status: 'cancelled',
        cancelledAt: new Date(),
        cancelledById: userId,
        cancellationReason: reason,
      },
      select: noteSelect,
    })
    await tx.auditLog.create({
      data: {
        action: 'UPDATE',
        resource: 'service_note',
        resourceId: noteId,
        userId,
        ip: ip ?? undefined,
        payload: { status: 'cancelled', reason },
      },
    })
    return updated
  })
  return serializeServiceNote(note)
}

export async function listUninvoicedNotes(clientId: string) {
  const notes = await prisma.serviceNote.findMany({
    where: {
      clientId,
      status: 'issued',
      invoiceId: null,
      lines: {
        some: { serviceId: { not: null }, paymentType: { in: ['cxc', 'courtesy'] } },
        none: { serviceId: { not: null }, paymentType: 'direct' },
      },
    },
    orderBy: { issuedAt: 'asc' },
    select: noteSelect,
  })
  return notes.map(serializeServiceNote)
}
