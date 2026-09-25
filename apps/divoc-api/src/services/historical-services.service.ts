import { createHash } from 'node:crypto'
import { prisma, Prisma } from '@divoc/db'
import { historicalServiceSchema, type HistoricalServicePayload, type HistoricalServicePreview, type HistoricalServiceResult } from '@divoc/shared-types'
import { calculateServiceFinancials } from './financial-calculation'
import { createFinancialCloseRecords } from './financial-close.service'
import { allocateReservationFolios } from './reservations.service'
import { generateItineraryFolio } from './itineraries.service'
import { emitDashboardUpdate } from '../realtime/socket'
import { publishRealtimeChange } from '../realtime/publisher'

const error = (message: string, statusCode = 422) => Object.assign(new Error(message), { statusCode })
const sum = (values: Array<number | string | Prisma.Decimal>) => values.reduce<Prisma.Decimal>((s, n) => s.add(n), new Prisma.Decimal(0))

export function previewHistoricalService(input: HistoricalServicePayload, now = new Date()): HistoricalServicePreview {
  const data = historicalServiceSchema.parse(input)
  const groups = new Map<string, string>()
  for (const p of data.segments.flatMap(s => s.payments)) {
    if (!p.collectionGroup) continue
    const identity = JSON.stringify([p.receivedAt, p.method, p.reference ?? ''])
    if (groups.has(p.collectionGroup) && groups.get(p.collectionGroup) !== identity) throw error('Los tramos de un cobro conjunto deben indicar la misma fecha, medio y referencia')
    groups.set(p.collectionGroup, identity)
  }
  const segments = data.segments.map((s, i) => {
    const fail = (message: string): never => { throw error(`Tramo ${i + 1}: ${message}`) }
    if (Date.parse(s.completedAt) > now.getTime() || Date.parse(s.scheduledAt) > now.getTime()) fail('la ejecución y programación deben estar en el pasado')
    if (s.payments.some(p => Date.parse(p.receivedAt) > now.getTime())) fail('un pago recibido no puede tener fecha futura')
    const calculated = calculateServiceFinancials({ subtotalBeforeTip: new Prisma.Decimal(s.fare), tip: new Prisma.Decimal(s.tip),
      vatRate: s.vatRate, contractType: 'without_service', scheduledAt: new Date(s.scheduledAt),
      historicalPercentages: { service: s.servicePercent, night: s.nightPercent } })
    const paid = sum(s.payments.map(p => p.amount))
    const balance = calculated.total.sub(paid)
    if (balance.lt(0)) fail('los pagos exceden el total; revise importes y adicionales')
    if (s.paymentType === 'courtesy' && !calculated.total.eq(0)) fail('la cortesía íntegra debe tener importe cero')
    if (s.paymentType !== 'courtesy' && calculated.total.lte(0)) fail('el importe debe ser mayor a cero')
    if (s.paymentType === 'direct' && !balance.eq(0)) fail('registre el cobro directo completo')
    if (balance.gt(0) && !s.dueAt) fail('indique el vencimiento pactado del saldo')
    if (s.paymentType.startsWith('prepaid_')) {
      const expected = new Prisma.Decimal(s.agreedAmount!).mul(s.paymentType === 'prepaid_50' ? 0.5 : 1).toDecimalPlaces(2, Prisma.Decimal.ROUND_DOWN)
      if (!sum(s.payments.filter(p => p.kind === 'advance').map(p => p.amount)).eq(expected)) fail(`el pago previo debe sumar ${expected.toFixed(2)} según el importe acordado`)
    }
    return { total: calculated.total.toFixed(2), paid: paid.toFixed(2), balance: balance.toFixed(2),
      vat: calculated.vatAmount.toFixed(2), serviceAmount: calculated.serviceAmount.toFixed(2), nightAmount: calculated.nightAmount.toFixed(2) }
  })
  return { segments, total: sum(segments.map(s => s.total)).toFixed(2), paid: sum(segments.map(s => s.paid)).toFixed(2), balance: sum(segments.map(s => s.balance)).toFixed(2) }
}

async function validateReferences(tx: Prisma.TransactionClient, data: HistoricalServicePayload) {
  if (data.clientId && !await tx.client.findUnique({ where: { id: data.clientId }, select: { id: true } })) throw error('Cliente no encontrado')
  const driverIds = [...new Set(data.segments.map(s => s.driverId))]
  const vehicleIds = [...new Set(data.segments.map(s => s.vehicleId))]
  const passengerIds = [...new Set(data.passengers.flatMap(p => p.passengerId ? [p.passengerId] : []))]
  const [drivers, vehicles, passengers] = await Promise.all([
    tx.driver.count({ where: { id: { in: driverIds } } }),
    tx.vehicle.count({ where: { id: { in: vehicleIds } } }),
    tx.passenger.count({ where: { id: { in: passengerIds } } }),
  ])
  if (drivers !== driverIds.length || vehicles !== vehicleIds.length || passengers !== passengerIds.length) throw error('Uno de los pasajeros, choferes o unidades no existe')
}

export async function createHistoricalService(input: HistoricalServicePayload, userId: string, ip: string | null): Promise<HistoricalServiceResult> {
  const data = historicalServiceSchema.parse(input)
  const hash = createHash('sha256').update(JSON.stringify(data)).digest('hex')
  const replay = (row: { requestHash: string; createdById: string; result: Prisma.JsonValue }) => {
    if (row.requestHash !== hash || row.createdById !== userId) throw error('La clave de captura ya fue utilizada con otros datos o usuario', 409)
    return row.result as unknown as HistoricalServiceResult
  }
  const existing = await prisma.historicalRegistration.findUnique({ where: { id: data.idempotencyKey } })
  if (existing) return replay(existing)
  const preview = previewHistoricalService(data)
  try {
    const result = await prisma.$transaction(async tx => {
      // Claim the command with a transaction-scoped advisory lock; retries wait then read its result.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${data.idempotencyKey}, 0))`
      const prior = await tx.historicalRegistration.findUnique({ where: { id: data.idempotencyKey } })
      if (prior) return replay(prior)
      await validateReferences(tx, data)
      const itinerary = await tx.itinerary.create({ data: { folio: await generateItineraryFolio(),
        clientId: data.clientId, customerName: data.passengers[0]!.name, createdById: userId, designStatus: 'confirmed' } })
      const manifest = new Map<string, { id: string; passengerId: string | null; name: string }>()
      for (const [i, p] of data.passengers.entries()) {
        manifest.set(p.key, await tx.itineraryPassenger.create({ data: { itineraryId: itinerary.id, sequence: i + 1, name: p.name, passengerId: p.passengerId } }))
      }
      const folios = await allocateReservationFolios(tx, data.segments.length)
      const reservations: HistoricalServiceResult['reservations'] = []
      const groupPayments = new Map<string, { id: string }>()
      for (const [i, s] of data.segments.entries()) {
        const lead = manifest.get(s.passengerKeys[0]!)!
        const r = await tx.reservation.create({ data: {
          folio: folios[i]!, itineraryId: itinerary.id, itinerarySequence: i + 1,
          clientId: data.clientId, passengerId: lead.passengerId, passengerName: lead.name,
          passengers: s.passengerKeys.length, pickup: s.pickup, dropoff: s.dropoff,
          scheduledAt: new Date(s.scheduledAt), scheduledEndAt: new Date(s.completedAt), actualServiceAt: new Date(s.startedAt), startedAt: new Date(s.startedAt), completedAt: new Date(s.completedAt),
          driverId: s.driverId, vehicleId: s.vehicleId, category: s.category, paymentType: s.paymentType,
          channel: 'in_person', status: 'completed', operationalStatus: 'completed', registrationMode: 'historical', historicalReason: data.reason,
          createdById: userId, budgetAmount: s.fare, pricingStatus: 'manual_override',
          vatRateSnapshot: s.vatRate, contractTypeSnapshot: s.servicePercent === 10 ? 'service_included' : 'without_service', tipAllowedSnapshot: true,
          pricingSnapshot: { source: 'historical', servicePercent: s.servicePercent, nightPercent: s.nightPercent, vatRate: s.vatRate, agreedAmount: s.agreedAmount ?? null },
        } })
        const pickup = await tx.reservationStop.create({ data: { reservationId: r.id, sequence: 1, address: s.pickup, plannedAt: r.scheduledAt, status: 'completed' } })
        const dropoff = await tx.reservationStop.create({ data: { reservationId: r.id, sequence: 2, address: s.dropoff, plannedAt: new Date(s.completedAt), status: 'completed' } })
        await tx.reservationPassenger.createMany({ data: s.passengerKeys.map(key => ({ reservationId: r.id, itineraryPassengerId: manifest.get(key)!.id, pickupStopId: pickup.id, dropoffStopId: dropoff.id })) })
        if (s.paymentType.startsWith('prepaid_')) {
          const percentage = s.paymentType === 'prepaid_50' ? 50 : 100
          const request = await tx.paymentRequest.create({ data: {
            folio: `ANT-H-${r.folio}`, reservationId: r.id, clientId: data.clientId, version: 1, percentage,
            baseAmount: s.agreedAmount!, requiredAmount: sum(s.payments.filter(p => p.kind === 'advance').map(p => p.amount)),
            dueAt: new Date(s.startedAt), status: 'paid', createdById: userId,
          } })
          for (const p of s.payments.filter(p => p.kind === 'advance')) {
            await tx.payment.create({ data: { paymentRequestId: request.id, kind: 'advance', amount: p.amount, method: p.method, reference: p.reference,
              receivedAt: new Date(p.receivedAt), recordedById: userId, notes: 'Pago previo incorporado con servicio extemporáneo' } })
          }
        }
        const service = await createFinancialCloseRecords(tx, {
          historical: { service: s.servicePercent, night: s.nightPercent }, reservationId: r.id, fare: new Prisma.Decimal(s.fare), tip: new Prisma.Decimal(s.tip),
          scheduledAt: r.scheduledAt, vatRate: s.vatRate, contractType: r.contractTypeSnapshot, paymentMethod: s.payments[0]?.method ?? 'credit',
          paymentType: s.paymentType, paidAt: null, scheduledCollectionAt: s.dueAt ? new Date(s.dueAt) : null,
          source: 'ops', userId, ip, notes: data.reason,
          snapshot: { budgetAmountAtClose: String(s.fare), waitingCostAtClose: null, waitingMarksAtClose: 0 },
        })
        const charges = await tx.passengerCharge.findMany({ where: { allocation: { serviceId: service.id } },
          orderBy: { id: 'asc' }, select: { id: true, total: true, paymentApplications: { select: { amount: true } } } })
        const available = charges.map(c => ({ id: c.id, remaining: c.total.sub(sum(c.paymentApplications.map(a => a.amount))) }))
        for (const p of s.payments.filter(p => p.kind === 'settlement')) {
          let payment = p.collectionGroup ? groupPayments.get(p.collectionGroup) : undefined
          if (!payment) {
            const receiptAmount = p.collectionGroup ? sum(data.segments.flatMap(s => s.payments).filter(v => v.collectionGroup === p.collectionGroup).map(v => v.amount)) : new Prisma.Decimal(p.amount)
            payment = await tx.payment.create({ data: { kind: 'historical', amount: receiptAmount, method: p.method, reference: p.reference,
              receivedAt: new Date(p.receivedAt), recordedById: userId, notes: `Servicio extemporáneo ${itinerary.folio}${p.collectionGroup ? ` · Cobro conjunto ${p.collectionGroup}` : ` · ${r.folio}`}` }, select: { id: true } })
            if (p.collectionGroup) groupPayments.set(p.collectionGroup, payment)
          }
          let remaining = new Prisma.Decimal(p.amount)
          for (const charge of available) {
            const amount = Prisma.Decimal.min(remaining, charge.remaining)
            if (amount.lte(0)) continue
            await tx.paymentApplication.create({ data: { paymentId: payment.id, passengerChargeId: charge.id, amount, createdById: userId } })
            remaining = remaining.sub(amount); charge.remaining = charge.remaining.sub(amount)
          }
          if (!remaining.eq(0)) throw error('No se pudo distribuir el pago entre los cargos')
        }
        const paidAt = preview.segments[i]!.balance === '0.00' && s.payments.length
          ? new Date(Math.max(...s.payments.map(p => Date.parse(p.receivedAt)))) : null
        await tx.service.update({ where: { id: service.id }, data: { paidAt,
          scheduledCollectionAt: preview.segments[i]!.balance === '0.00' ? null : new Date(s.dueAt!) } })
        await tx.reservationEvent.create({ data: { reservationId: r.id, type: 'historical_registered', source: 'ops', actorUserId: userId, reason: data.reason,
          metadata: { startedAt: s.startedAt, completedAt: s.completedAt, payments: s.payments, total: preview.segments[i]!.total, paid: preview.segments[i]!.paid } } })
        reservations.push({ id: r.id, folio: r.folio })
      }
      const result: HistoricalServiceResult = { itineraryId: itinerary.id, itineraryFolio: itinerary.folio, reservations, preview }
      await tx.historicalRegistration.create({ data: { id: data.idempotencyKey, requestHash: hash, createdById: userId, itineraryId: itinerary.id, result: result as unknown as Prisma.InputJsonValue } })
      await tx.auditLog.create({ data: { action: 'CREATE', resource: 'historical_service', resourceId: itinerary.id, userId, ip: ip ?? undefined,
        payload: { reason: data.reason, registrationId: data.idempotencyKey, reservations, payments: data.segments.map(s => s.payments), preview: preview as unknown as Prisma.InputJsonValue } } })
      return result
    }, { timeout: 30000, maxWait: 10000 })
    emitDashboardUpdate('historical-service:created')
    publishRealtimeChange({ entity: 'reservation', entityId: result.reservations[0]!.id, operation: 'created',
      topics: ['reservations', 'itineraries', 'payments', 'invoices', 'accounting', 'dashboard'], audience: { ops: true, clientIds: data.clientId ? [data.clientId] : [] } })
    return result
  } catch (e) {
    if ((e as { code?: string }).code === 'P2002') {
      const prior = await prisma.historicalRegistration.findUnique({ where: { id: data.idempotencyKey } })
      if (prior) return replay(prior)
    }
    throw e
  }
}
