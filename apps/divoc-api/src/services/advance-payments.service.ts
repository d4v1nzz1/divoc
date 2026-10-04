import { prisma, Prisma } from '@divoc/db'
import {
  isPrepaidPaymentType,
  type FiscalTreatment,
  type PaymentRequestView,
  type PaymentType,
  type RecordAdvancePaymentPayload,
  type RegisterPaymentRequestFiscalDocumentPayload,
  type UpdatePaymentRequestPayload,
} from '@divoc/shared-types'
import { emitDashboardUpdate, emitToOps } from '../realtime/socket'
import { createReservationEvent } from './reservation-events.service'
import { readQuoteAdvanceBasis } from './quote-advance-basis'

const ACTIVE_REQUEST_STATUSES = ['pending', 'partially_paid', 'paid'] as const
const PAYMENT_REQUEST_SEQUENCE_KEY = 'payment-request'

const paymentRequestSelect = {
  id: true,
  folio: true,
  reservationId: true,
  version: true,
  percentage: true,
  baseAmount: true,
  requiredAmount: true,
  currency: true,
  dueAt: true,
  fiscalTreatment: true,
  status: true,
  createdAt: true,
  payments: {
    where: { kind: 'advance' as const },
    orderBy: [{ receivedAt: 'asc' as const }, { createdAt: 'asc' as const }],
    select: {
      id: true,
      amount: true,
      method: true,
      reference: true,
      receivedAt: true,
      notes: true,
      applications: { select: { amount: true } },
    },
  },
  fiscalDocuments: {
    where: { purpose: { in: ['advance', 'payment_receipt'] } },
    orderBy: { issuedAt: 'asc' as const },
    select: {
      id: true,
      purpose: true,
      folio: true,
      uuid: true,
      issuedAt: true,
      pdfUrl: true,
      xmlUrl: true,
    },
  },
} satisfies Prisma.PaymentRequestSelect

type PaymentRequestRow = Prisma.PaymentRequestGetPayload<{ select: typeof paymentRequestSelect }>

function decimalSum(values: Prisma.Decimal[]): Prisma.Decimal {
  return values.reduce((sum, value) => sum.add(value), new Prisma.Decimal(0))
}

function percentageFor(paymentType: PaymentType): 50 | 100 {
  if (paymentType === 'prepaid_50') return 50
  if (paymentType === 'prepaid_100') return 100
  throw Object.assign(new Error('La reservación no utiliza pago anticipado'), { statusCode: 422 })
}

function requiredAmount(baseAmount: Prisma.Decimal, percentage: number): Prisma.Decimal {
  return baseAmount.mul(percentage).div(100).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
}

function serializePaymentRequest(row: PaymentRequestRow): PaymentRequestView {
  const paid = decimalSum(row.payments.map(payment => payment.amount))
  const applied = decimalSum(row.payments.flatMap(payment => payment.applications.map(application => application.amount)))
  return {
    id: row.id,
    folio: row.folio,
    reservationId: row.reservationId,
    version: row.version,
    percentage: row.percentage,
    baseAmount: row.baseAmount.toFixed(2),
    requiredAmount: row.requiredAmount.toFixed(2),
    paidAmount: paid.toFixed(2),
    appliedAmount: applied.toFixed(2),
    unappliedAmount: Prisma.Decimal.max(paid.sub(applied), 0).toFixed(2),
    balance: Prisma.Decimal.max(row.requiredAmount.sub(paid), 0).toFixed(2),
    currency: row.currency,
    dueAt: row.dueAt.toISOString(),
    fiscalTreatment: row.fiscalTreatment,
    status: row.status,
    payments: row.payments.map(payment => ({
      id: payment.id,
      amount: payment.amount.toFixed(2),
      method: payment.method,
      reference: payment.reference,
      receivedAt: payment.receivedAt.toISOString(),
      notes: payment.notes,
    })),
    fiscalDocuments: row.fiscalDocuments.map(document => ({
      id: document.id,
      purpose: document.purpose as 'advance' | 'payment_receipt',
      folio: document.folio,
      uuid: document.uuid,
      issuedAt: document.issuedAt.toISOString(),
      pdfUrl: document.pdfUrl,
      xmlUrl: document.xmlUrl,
    })),
    createdAt: row.createdAt.toISOString(),
  }
}

async function allocateFolio(tx: Prisma.TransactionClient, date = new Date()): Promise<string> {
  const sequence = await tx.folioSequence.upsert({
    where: { key: PAYMENT_REQUEST_SEQUENCE_KEY },
    create: { key: PAYMENT_REQUEST_SEQUENCE_KEY, lastValue: 1 },
    update: { lastValue: { increment: 1 } },
    select: { lastValue: true },
  })
  const month = date.toISOString().slice(0, 7).replace('-', '')
  return `ANT-${month}-${String(sequence.lastValue).padStart(6, '0')}`
}

async function latestAcceptedQuote(tx: Prisma.TransactionClient, itineraryId: string, reservationId: string) {
  const quote = await tx.serviceQuote.findFirst({
    where: { itineraryId, status: 'accepted', lines: { some: { reservationId } } },
    orderBy: { version: 'desc' },
    select: { id: true, snapshot: true, budgetTotal: true, currency: true,
      lines: { select: { reservationId: true, sequence: true } } },
  })
  return quote
}

export async function getPaymentRequestForReservation(reservationId: string): Promise<PaymentRequestView | null> {
  const request = await prisma.paymentRequest.findFirst({
    where: { reservationId, status: { in: [...ACTIVE_REQUEST_STATUSES] } },
    orderBy: { version: 'desc' },
    select: paymentRequestSelect,
  })
  return request ? serializePaymentRequest(request) : null
}

export async function getPaymentRequestsForItinerary(itineraryId: string, db: Pick<Prisma.TransactionClient, 'paymentRequest'> = prisma): Promise<PaymentRequestView[]> {
  const requests = await db.paymentRequest.findMany({
    where: { reservation: { itineraryId } },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    select: paymentRequestSelect,
  })
  return requests.map(serializePaymentRequest)
}

export async function assertAdvanceTermsCanChange(
  reservationId: string,
  nextPaymentType: PaymentType | undefined,
  nextBudgetAmount: number | null | undefined,
  nextClientId: string | null | undefined,
) {
  if (nextPaymentType === undefined && nextBudgetAmount === undefined && nextClientId === undefined) return
  const current = await prisma.reservation.findUnique({
    where: { id: reservationId },
    select: { paymentType: true, budgetAmount: true, clientId: true },
  })
  if (!current) return
  if (!isPrepaidPaymentType(current.paymentType) && (!nextPaymentType || !isPrepaidPaymentType(nextPaymentType))) return
  const paymentTypeChanges = nextPaymentType !== undefined && nextPaymentType !== current.paymentType
  const budgetChanges = nextBudgetAmount !== undefined
    && (nextBudgetAmount === null ? current.budgetAmount != null : !current.budgetAmount?.equals(nextBudgetAmount))
  const clientChanges = nextClientId !== undefined && nextClientId !== current.clientId
  if (!paymentTypeChanges && !budgetChanges && !clientChanges) return
  const received = await prisma.payment.aggregate({
    where: { paymentRequest: { reservationId, status: { in: [...ACTIVE_REQUEST_STATUSES] } }, kind: 'advance' },
    _sum: { amount: true },
  })
  if (received._sum.amount?.greaterThan(0)) {
    throw Object.assign(
      new Error('No se puede cambiar el esquema o presupuesto después de recibir un anticipo; primero registre su resolución administrativa'),
      { statusCode: 409 },
    )
  }
}

export async function syncPaymentRequestForReservation(
  reservationId: string,
  userId: string | null,
  ip: string | null,
  strict = true,
): Promise<PaymentRequestView | null> {
  const requestId = await prisma.$transaction(tx => syncPaymentRequestInTransaction(tx, reservationId, userId, ip, strict),
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
  if (!requestId) return null
  const request = await prisma.paymentRequest.findUniqueOrThrow({ where: { id: requestId }, select: paymentRequestSelect })
  return serializePaymentRequest(request)
}

export async function syncPaymentRequestInTransaction(
  tx: Prisma.TransactionClient, reservationId: string, userId: string | null, ip: string | null, strict = true,
): Promise<string | null> {
    const reservation = await tx.reservation.findUnique({
      where: { id: reservationId },
      select: {
        id: true,
        requestDraft: true,
        status: true,
        paymentType: true,
        budgetAmount: true,
        scheduledAt: true,
        clientId: true,
        itineraryId: true,
      },
    })
    if (!reservation) throw Object.assign(new Error('Reservación no encontrada'), { statusCode: 404 })
    const existing = await tx.paymentRequest.findFirst({
      where: { reservationId, status: { in: [...ACTIVE_REQUEST_STATUSES] } },
      orderBy: { version: 'desc' },
      include: { payments: { where: { kind: 'advance' }, select: { amount: true } } },
    })
    const terminalReservation = ['cancelled', 'no_show', 'merged', 'completed'].includes(reservation.status)
    if (reservation.requestDraft || !isPrepaidPaymentType(reservation.paymentType) || terminalReservation) {
      if (existing && existing.payments.length === 0) {
        await tx.paymentRequest.update({
          where: { id: existing.id },
          data: {
            status: 'cancelled',
            cancelledAt: new Date(),
            cancelledById: userId,
            cancellationReason: reservation.requestDraft
              ? 'La reservación permanece como diseño'
              : terminalReservation
                ? `La reservación terminó con estado ${reservation.status}`
                : 'El esquema de pago dejó de ser anticipado',
          },
        })
      }
      return existing?.payments.length ? existing.id : null
    }
    const quote = await latestAcceptedQuote(tx, reservation.itineraryId, reservationId)
    const basis = readQuoteAdvanceBasis(quote?.snapshot)
    const percentage = percentageFor(reservation.paymentType)
    let baseAmount = reservation.budgetAmount
    let required: Prisma.Decimal
    let currency = 'MXN'
    if (basis && quote) {
      const quoteLine = quote.lines.find(line => line.reservationId === reservationId)
      const frozen = basis.lines.find(line => line.sequence === quoteLine?.sequence)
      if (!frozen || frozen.percentage !== percentage || basis.total !== quote.budgetTotal.toFixed(2)
        || basis.currency !== quote.currency || basis.lines.length !== quote.lines.length) {
        throw Object.assign(new Error('Las condiciones del anticipo no coinciden con la cotización aceptada; revise la cuenta'), { statusCode: 409 })
      }
      baseAmount = new Prisma.Decimal(frozen.baseAmount)
      required = new Prisma.Decimal(frozen.requiredAmount)
      currency = basis.currency
    } else required = baseAmount ? requiredAmount(baseAmount, percentage) : new Prisma.Decimal(0)
    if (basis && required.lessThanOrEqualTo(0)) {
      throw Object.assign(new Error('El anticipo de cada tramo debe ser mayor a cero; revise el esquema de pago de la cotización'), { statusCode: 422 })
    }
    if (!baseAmount || baseAmount.lessThanOrEqualTo(0)) {
      if (strict) {
        throw Object.assign(new Error('Capture un presupuesto mayor a cero para generar la solicitud de anticipo'), { statusCode: 422 })
      }
      return existing?.id ?? null
    }
    if (existing) {
      const paid = decimalSum(existing.payments.map(payment => payment.amount))
      const changed = existing.percentage !== percentage
        || !existing.baseAmount.equals(baseAmount)
        || (basis != null && (!existing.requiredAmount.equals(required) || existing.currency !== currency || existing.quoteId !== quote?.id))
        || existing.dueAt.getTime() !== reservation.scheduledAt.getTime()
        || existing.clientId !== reservation.clientId
      if (!changed) return existing.id
      const financialBasisChanged = existing.percentage !== percentage
        || !existing.baseAmount.equals(baseAmount)
        || (basis != null && (!existing.requiredAmount.equals(required) || existing.currency !== currency || existing.quoteId !== quote?.id))
        || existing.clientId !== reservation.clientId
      if (paid.greaterThan(0) && financialBasisChanged) {
        throw Object.assign(new Error('La solicitud con pagos recibidos no puede recalcularse'), { statusCode: 409 })
      }
      if (paid.greaterThan(0)) return existing.id
      await tx.paymentRequest.update({
        where: { id: existing.id },
        data: {
          status: 'cancelled',
          cancelledAt: new Date(),
          cancelledById: userId,
          cancellationReason: 'Reemplazada por cambio de esquema, presupuesto o fecha del servicio',
        },
      })
    }
    const latest = await tx.paymentRequest.findFirst({
      where: { reservationId },
      orderBy: { version: 'desc' },
      select: { version: true },
    })
    const created = await tx.paymentRequest.create({
      data: {
        folio: await allocateFolio(tx),
        reservationId,
        clientId: reservation.clientId,
        quoteId: quote?.id ?? null,
        version: (latest?.version ?? 0) + 1,
        percentage,
        baseAmount,
        requiredAmount: required,
        currency,
        status: 'pending',
        dueAt: reservation.scheduledAt,
        createdById: userId,
      },
    })
    await tx.auditLog.create({
      data: {
        action: 'CREATE',
        resource: 'payment_request',
        resourceId: created.id,
        userId: userId ?? undefined,
        ip: ip ?? undefined,
        payload: {
          reservationId,
          percentage,
          baseAmount: baseAmount.toFixed(2),
          requiredAmount: required.toFixed(2),
          basisVersion: basis?.version ?? 'reservation-budget.legacy',
          quoteId: quote?.id ?? null,
          currency,
          dueAt: reservation.scheduledAt.toISOString(),
          nonFiscal: true,
        },
      },
    })
    return created.id
}

export async function updatePaymentRequest(
  id: string,
  data: UpdatePaymentRequestPayload,
  userId: string,
  ip: string | null,
): Promise<PaymentRequestView> {
  const updated = await prisma.$transaction(async tx => {
    const existing = await tx.paymentRequest.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        fiscalTreatment: true,
        _count: { select: { fiscalDocuments: true } },
      },
    })
    if (!existing) throw Object.assign(new Error('Solicitud de anticipo no encontrada'), { statusCode: 404 })
    if (existing.status === 'cancelled') throw Object.assign(new Error('La solicitud está cancelada'), { statusCode: 422 })
    if (data.fiscalTreatment !== existing.fiscalTreatment && existing._count.fiscalDocuments > 0) {
      throw Object.assign(new Error('El tratamiento fiscal no puede cambiar después de registrar un documento fiscal'), { statusCode: 409 })
    }
    const row = await tx.paymentRequest.update({
      where: { id },
      data: { fiscalTreatment: data.fiscalTreatment as FiscalTreatment },
      select: paymentRequestSelect,
    })
    await tx.auditLog.create({
      data: {
        action: 'UPDATE', resource: 'payment_request', resourceId: id, userId, ip: ip ?? undefined,
        payload: { fields: Object.keys(data) },
      },
    })
    return row
  })
  return serializePaymentRequest(updated)
}

export async function recordAdvancePayment(
  paymentRequestId: string,
  data: RecordAdvancePaymentPayload,
  userId: string,
  ip: string | null,
): Promise<PaymentRequestView> {
  const request = await prisma.$transaction(async tx => {
    const existing = await tx.paymentRequest.findUnique({
      where: { id: paymentRequestId },
      include: {
        payments: { where: { kind: 'advance' }, select: { id: true, amount: true, idempotencyKey: true, method: true, reference: true, receivedAt: true, notes: true } },
        reservation: { select: { id: true, status: true, startedAt: true, service: { select: { id: true } } } },
      },
    })
    if (!existing) throw Object.assign(new Error('Solicitud de anticipo no encontrada'), { statusCode: 404 })
    const amount = new Prisma.Decimal(data.amount)
    const receivedAt = new Date(data.receivedAt)
    if (receivedAt.getTime() > Date.now() + 60_000) {
      throw Object.assign(new Error('La fecha del pago no puede estar en el futuro'), { statusCode: 422 })
    }
    if (existing.reservation.startedAt && receivedAt > existing.reservation.startedAt) {
      throw Object.assign(new Error('Un pago posterior al inicio debe registrarse contra la factura final'), { statusCode: 422 })
    }
    const replay = existing.payments.find(payment => payment.idempotencyKey === data.idempotencyKey)
    if (replay) {
      const same = replay.amount.equals(amount) && replay.method === data.method
        && (replay.reference ?? null) === (data.reference ?? null)
        && replay.receivedAt.getTime() === receivedAt.getTime()
        && (replay.notes ?? null) === (data.notes ?? null)
      if (!same) throw Object.assign(new Error('La clave de reintento ya fue utilizada para otro pago'), { statusCode: 409 })
      return tx.paymentRequest.findUniqueOrThrow({ where: { id: paymentRequestId }, select: paymentRequestSelect })
    }
    if (existing.status === 'cancelled') throw Object.assign(new Error('No se puede pagar una solicitud cancelada'), { statusCode: 422 })
    if (['cancelled', 'no_show', 'merged'].includes(existing.reservation.status)) {
      throw Object.assign(new Error('No se puede registrar un anticipo para una reservación terminada'), { statusCode: 422 })
    }
    if (existing.reservation.service) throw Object.assign(new Error('El cierre financiero ya existe; registre el saldo desde la factura'), { statusCode: 409 })
    const paid = decimalSum(existing.payments.map(payment => payment.amount))
    const balance = existing.requiredAmount.sub(paid)
    if (amount.greaterThan(balance)) {
      throw Object.assign(new Error(`El pago excede el anticipo pendiente de ${balance.toFixed(2)}`), { statusCode: 422 })
    }
    const payment = await tx.payment.create({
      data: {
        paymentRequestId,
        kind: 'advance',
        idempotencyKey: data.idempotencyKey,
        amount,
        method: data.method,
        reference: data.reference,
        receivedAt,
        recordedById: userId,
        notes: data.notes,
      },
    })
    const nextPaid = paid.add(amount)
    await tx.paymentRequest.update({
      where: { id: paymentRequestId },
      data: { status: nextPaid.equals(existing.requiredAmount) ? 'paid' : 'partially_paid' },
    })
    await createReservationEvent(tx, {
      reservationId: existing.reservation.id,
      type: 'advance_payment_recorded',
      source: 'ops',
      actorUserId: userId,
      newValue: amount.toFixed(2),
      metadata: { paymentRequestId, paymentId: payment.id, method: data.method, receivedAt: receivedAt.toISOString() },
    })
    await tx.auditLog.create({
      data: {
        action: 'CREATE', resource: 'payment', resourceId: payment.id, userId, ip: ip ?? undefined,
        payload: { paymentRequestId, amount: amount.toFixed(2), method: data.method, reference: data.reference ?? null, receivedAt: receivedAt.toISOString() },
      },
    })
    return tx.paymentRequest.findUniqueOrThrow({ where: { id: paymentRequestId }, select: paymentRequestSelect })
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
  emitToOps('payment:received', { paymentRequestId, reservationId: request.reservationId })
  emitDashboardUpdate('advance-payment:received')
  return serializePaymentRequest(request)
}

export async function overrideAdvanceRequirement(
  reservationId: string,
  reason: string,
  userId: string,
  ip: string | null,
) {
  const reservation = await prisma.$transaction(async tx => {
    const existing = await tx.reservation.findUnique({
      where: { id: reservationId },
      select: { id: true, paymentType: true, startedAt: true, status: true },
    })
    if (!existing) throw Object.assign(new Error('Reservación no encontrada'), { statusCode: 404 })
    if (!isPrepaidPaymentType(existing.paymentType)) {
      throw Object.assign(new Error('La excepción solo aplica a reservaciones con pago anticipado'), { statusCode: 422 })
    }
    if (existing.startedAt || ['cancelled', 'no_show', 'merged', 'completed'].includes(existing.status)) {
      throw Object.assign(new Error('La excepción solo puede autorizarse antes de iniciar el servicio'), { statusCode: 409 })
    }
    const updated = await tx.reservation.update({
      where: { id: reservationId },
      data: { advanceOverrideAt: new Date(), advanceOverrideById: userId, advanceOverrideReason: reason },
      select: { id: true, advanceOverrideAt: true, advanceOverrideReason: true, advanceOverrideBy: { select: { id: true, name: true } } },
    })
    await createReservationEvent(tx, {
      reservationId,
      type: 'advance_requirement_overridden',
      source: 'ops',
      actorUserId: userId,
      reason,
    })
    await tx.auditLog.create({
      data: {
        action: 'UPDATE', resource: 'reservation', resourceId: reservationId, userId, ip: ip ?? undefined,
        payload: { advanceRequirementOverridden: true, reason },
      },
    })
    return updated
  })
  emitToOps('reservation:updated', { id: reservationId, fields: ['advanceOverrideAt', 'advanceOverrideReason'] })
  return reservation
}

export async function registerPaymentRequestFiscalDocument(
  paymentRequestId: string,
  data: RegisterPaymentRequestFiscalDocumentPayload,
  userId: string,
  ip: string | null,
): Promise<PaymentRequestView> {
  await prisma.$transaction(async tx => {
    const request = await tx.paymentRequest.findUnique({
      where: { id: paymentRequestId },
      include: {
        payments: { where: { kind: 'advance' }, select: { amount: true } },
        fiscalDocuments: { where: { purpose: 'advance' }, select: { amount: true } },
        reservation: {
          select: {
            passengerName: true,
            passengerId: true,
            clientId: true,
            client: { select: { name: true } },
          },
        },
      },
    })
    if (!request) throw Object.assign(new Error('Solicitud de anticipo no encontrada'), { statusCode: 404 })
    if (request.status === 'cancelled') throw Object.assign(new Error('La solicitud está cancelada'), { statusCode: 422 })
    if (data.purpose === 'advance' && request.fiscalTreatment !== 'tax_advance') {
      throw Object.assign(new Error('Seleccione tratamiento fiscal de anticipo antes de registrar este CFDI'), { statusCode: 422 })
    }
    if (data.purpose === 'payment_receipt' && request.fiscalTreatment !== 'partial_payment') {
      throw Object.assign(new Error('El complemento de pago corresponde al tratamiento de parcialidad'), { statusCode: 422 })
    }
    const paid = decimalSum(request.payments.map(payment => payment.amount))
    if (paid.lessThanOrEqualTo(0)) {
      throw Object.assign(new Error('Registre al menos un pago recibido antes del documento fiscal'), { statusCode: 422 })
    }
    const documentedAdvance = decimalSum(request.fiscalDocuments.map(document => document.amount))
    const amount = data.purpose === 'advance'
      ? Prisma.Decimal.max(paid.sub(documentedAdvance), 0)
      : new Prisma.Decimal(0)
    if (data.purpose === 'advance' && amount.lessThanOrEqualTo(0)) {
      throw Object.assign(new Error('Los pagos recibidos ya están cubiertos por CFDI de anticipo registrados'), { statusCode: 409 })
    }
    const amountPaid = data.purpose === 'advance' ? amount : new Prisma.Decimal(0)
    const responsibleName = request.reservation.client?.name ?? request.reservation.passengerName
    const created = await tx.invoice.create({
      data: {
        documentType: 'invoice',
        purpose: data.purpose,
        paymentRequestId,
        clientId: request.reservation.clientId,
        responsiblePassengerId: request.reservation.clientId ? null : request.reservation.passengerId,
        recipientType: request.reservation.clientId ? 'client' : 'passenger',
        recipientClientId: request.reservation.clientId,
        recipientPassengerId: request.reservation.clientId ? null : request.reservation.passengerId,
        recipientName: responsibleName,
        amount,
        amountPaid,
        issuedAt: new Date(data.issuedAt),
        dueAt: data.purpose === 'advance' ? request.dueAt : null,
        status: data.purpose === 'advance' ? 'paid' : 'emitted',
        folio: data.folio,
        uuid: data.uuid,
        pdfUrl: data.pdfUrl,
        xmlUrl: data.xmlUrl,
        notes: data.notes,
      },
    })
    await tx.auditLog.create({
      data: {
        action: 'CREATE', resource: 'invoice', resourceId: created.id, userId, ip: ip ?? undefined,
        payload: { paymentRequestId, purpose: data.purpose, uuid: data.uuid, externalFiscalDocument: true },
      },
    })
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
  emitToOps('invoice:created', { paymentRequestId, purpose: data.purpose })
  emitDashboardUpdate('advance-fiscal-document:created')
  const request = await prisma.paymentRequest.findUniqueOrThrow({ where: { id: paymentRequestId }, select: paymentRequestSelect })
  return serializePaymentRequest(request)
}

interface ChargeTarget {
  id: string
  total: Prisma.Decimal
}

function splitAppliedCents(totalCents: number, charges: ChargeTarget[]): number[] {
  const weights = charges.map(charge => Math.max(0, Math.round(Number(charge.total.toString()) * 100)))
  const weightTotal = weights.reduce((sum, value) => sum + value, 0)
  if (weightTotal === 0) return weights.map(() => 0)
  let assigned = 0
  return weights.map((weight, index) => {
    const share = index === weights.length - 1 ? totalCents - assigned : Math.floor(totalCents * weight / weightTotal)
    assigned += share
    return share
  })
}

export async function applyAdvancePaymentsAtClose(
  tx: Prisma.TransactionClient,
  input: {
    reservationId: string
    serviceId: string
    paymentType: PaymentType
    serviceTotal: Prisma.Decimal
    charges: ChargeTarget[]
    userId: string
    closedAt: Date
  },
): Promise<{ appliedAmount: Prisma.Decimal; paidAt: Date | null; scheduledCollectionAt: Date | null }> {
  if (!isPrepaidPaymentType(input.paymentType)) {
    return { appliedAmount: new Prisma.Decimal(0), paidAt: null, scheduledCollectionAt: null }
  }
  const request = await tx.paymentRequest.findFirst({
    where: { reservationId: input.reservationId, status: { in: [...ACTIVE_REQUEST_STATUSES] } },
    orderBy: { version: 'desc' },
    include: {
      payments: {
        where: { kind: 'advance' },
        orderBy: [{ receivedAt: 'asc' }, { createdAt: 'asc' }],
        include: { applications: { select: { amount: true } } },
      },
    },
  })
  if (!request) return { appliedAmount: new Prisma.Decimal(0), paidAt: null, scheduledCollectionAt: input.closedAt }
  const availableByPayment = request.payments.map(payment => ({
    payment,
    cents: Math.max(0, Math.round(Number(payment.amount.sub(decimalSum(payment.applications.map(row => row.amount))).toString()) * 100)),
  }))
  const availableCents = availableByPayment.reduce((sum, row) => sum + row.cents, 0)
  const serviceCents = Math.max(0, Math.round(Number(input.serviceTotal.toString()) * 100))
  const appliedCents = Math.min(availableCents, serviceCents)
  const targetByCharge = splitAppliedCents(appliedCents, input.charges)
  let paymentIndex = 0
  let latestPaymentAt: Date | null = null
  for (const [chargeIndex, charge] of input.charges.entries()) {
    let remaining = targetByCharge[chargeIndex] ?? 0
    while (remaining > 0 && paymentIndex < availableByPayment.length) {
      const source = availableByPayment[paymentIndex]!
      if (source.cents === 0) { paymentIndex += 1; continue }
      const cents = Math.min(remaining, source.cents)
      await tx.paymentApplication.create({
        data: {
          paymentId: source.payment.id,
          passengerChargeId: charge.id,
          amount: new Prisma.Decimal((cents / 100).toFixed(2)),
          createdById: input.userId,
        },
      })
      if (latestPaymentAt === null || source.payment.receivedAt.getTime() > latestPaymentAt.getTime()) {
        latestPaymentAt = source.payment.receivedAt
      }
      source.cents -= cents
      remaining -= cents
      if (source.cents === 0) paymentIndex += 1
    }
  }
  const fullyPaid = appliedCents >= serviceCents && serviceCents > 0
  return {
    appliedAmount: new Prisma.Decimal((appliedCents / 100).toFixed(2)),
    paidAt: fullyPaid ? latestPaymentAt ?? input.closedAt : null,
    scheduledCollectionAt: fullyPaid ? null : input.closedAt,
  }
}

export function advancePercentageForPaymentType(paymentType: PaymentType): 50 | 100 | null {
  return isPrepaidPaymentType(paymentType) ? percentageFor(paymentType) : null
}
