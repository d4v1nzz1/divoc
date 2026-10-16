import { invoiceServiceReceipts } from './service-receipts'
import { createHash } from 'node:crypto'
import { prisma, Prisma } from '@divoc/db'
import { canRegularizeServices, serviceCreditDate, serviceCreditAgreementSchema, regularizationProposalSchema, type RegularizationProposal, type RegularizationCommand, type RegularizationCollection, type RegularizationPreview } from '@divoc/shared-types'
import { calculateServiceFinancials } from './financial-calculation'
import { createFinancialCloseRecords } from './financial-close.service'

const fail = (message: string, statusCode = 409) => Object.assign(new Error(message), { statusCode })
const json = (v: unknown) => JSON.parse(JSON.stringify(v)) as Prisma.InputJsonValue
const hash = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex')
const sum = (values: Array<Prisma.Decimal | number>) => values.reduce<Prisma.Decimal>((s, v) => s.add(v), new Prisma.Decimal(0))
const include = {
  client: true, driver: true, vehicle: true, itinerary: true,
  stops: { orderBy: { sequence: 'asc' as const } },
  passengerAssignments: { orderBy: { itineraryPassenger: { sequence: 'asc' as const } }, include: { itineraryPassenger: true } },
  service: { include: { passengerAllocations: { include: { charges: { include: { paymentApplications: { include: { payment: true } } } } } }, tipSettlement: true, payment: true } },
  paymentRequests: { orderBy: { version: 'asc' as const }, include: { payments: { include: { applications: true } } } },
  regularization: { include: { evidence: { select: { id: true, name: true, size: true, mime: true } } } },
} as const

export async function requireRegularizationAccess(userId: string, db: Prisma.TransactionClient = prisma) {
  const user = await db.user.findUnique({ where: { id: userId }, select: { id: true, name: true, role: true, active: true } })
  if (!user?.active || !canRegularizeServices(user)) throw fail('Su rol no permite regularizar servicios', 403)
  return user
}
async function row(id: string, db: Prisma.TransactionClient) {
  const r = await db.reservation.findUnique({ where: { id }, include })
  if (!r) throw fail('Reservación no encontrada', 404)
  return r
}
function eligible(r: Awaited<ReturnType<typeof row>>) {
  if (r.regularization || r.manuallyRegularizedAt) throw fail('Esta reservación ya fue regularizada')
  if (!['cancelled','pending','confirmed','assigned'].includes(r.status) || r.requestDraft || r.archivedAt || r.mergedIntoId || r.itinerary.mergedIntoId || r.consolidationId || r.operationOnly) {
    throw fail('La reservación no admite regularización: revise su estado, archivo, fusión o consolidación')
  }
  if (r.operationalStatus && !['assigned', 'cancelled'].includes(r.operationalStatus)) throw fail('Hay una operación iniciada; finalícela desde el flujo operativo')
}
export async function regularizationContext(id: string, userId: string) {
  await requireRegularizationAccess(userId)
  const r = await row(id, prisma)
  const snapshot = r.pricingSnapshot as Record<string, unknown> | null
  const agreement = serviceCreditAgreementSchema.safeParse(r.creditAgreement)
  const agreedDueAt = agreement.success && agreement.data.clientId === r.clientId ? agreement.data.agreedDueAt : null
  const proposal = {
    driverId: r.driverId ?? '', vehicleId: r.vehicleId ?? '', clientId: r.clientId ?? '',
    startedAt: (r.startedAt ?? r.actualServiceAt)?.toISOString() ?? '',
    completedAt: r.completedAt?.toISOString() ?? '',
    pickup: r.pickup, dropoff: r.dropoff, category: r.category ?? 'local',
    passengers: r.passengerAssignments.length ? r.passengerAssignments.map(a => ({
      itineraryPassengerId: a.itineraryPassengerId, passengerId: a.itineraryPassenger.passengerId ?? undefined,
      name: a.itineraryPassenger.name, pickupStopId: a.pickupStopId ?? undefined, dropoffStopId: a.dropoffStopId ?? undefined,
    })) : [{ name: r.passengerName, passengerId: r.passengerId ?? undefined }],
    fare: Number(r.service?.quoteSubtotal ?? r.service?.fare ?? r.budgetAmount ?? 0), waitingMinutes: 0,
    waitingAmount: Number(r.service?.waitingAmount ?? 0), extraKm: 0, extraKmAmount: 0, extras: [],
    servicePercent: Number(r.service?.servicePercent ?? snapshot?.servicePercent ?? (r.contractTypeSnapshot === 'service_included' ? 10 : 0)),
    nightPercent: Number(r.service?.nightPercent ?? snapshot?.nightPercent ?? 0),
    commissionPercent: Number(r.service?.commissionPercent ?? r.driver?.commissionPct ?? 0),
    dueAt: r.service ? r.service.scheduledCollectionAt?.toISOString() ?? '' : agreedDueAt ?? '',
    dueDateBasis: r.service ? 'stored' as const : agreedDueAt ? 'agreement' as const : 'completedAt' as const,
    reason: '', notes: '', evidenceIds: [],
  }
  let issue: string | null = null
  try { eligible(r) } catch (e) { issue = (e as Error).message }
  const charges = r.service?.passengerAllocations.flatMap(a => a.charges) ?? []
  const invoices = r.service ? await invoiceServiceReceipts([r.service.id]) : new Map()
  const paid = sum(charges.flatMap(c => c.paymentApplications.map(a => a.amount))).add(sum((invoices.get(r.service?.id ?? '') ?? []).map((v: { amount: Prisma.Decimal }) => v.amount))).add(r.service?.payment?.amount ?? 0)
  return { reservation: { id: r.id, folio: r.folio, status: r.status, paymentType: r.paymentType, clientName: r.client?.name,
    driverName: r.driver?.name, vehicleName: r.vehicle?.plate, scheduledAt: r.scheduledAt, vatRate: r.vatRateSnapshot,
    stops: r.stops.map(s => ({ id: s.id, address: s.address })), hasClose: !!r.service,
    total: r.service?.total.toFixed(2) ?? null, paid: paid.toFixed(2), balance: r.service?.total.sub(paid).toFixed(2) ?? null,
    invoiced: charges.some(c => c.activeInvoiceId) || !!r.service?.invoiceId }, proposal, issue, regularization: r.regularization }
}

async function prepare(id: string, input: RegularizationProposal, userId: string, db: Prisma.TransactionClient) {
  const p = regularizationProposalSchema.parse(input)
  const actor = await requireRegularizationAccess(userId, db)
  const r = await row(id, db)
  eligible(r)
  const [driver, vehicle, client, evidence] = await Promise.all([
    db.driver.findUnique({ where: { id: p.driverId } }), db.vehicle.findUnique({ where: { id: p.vehicleId } }),
    db.client.findUnique({ where: { id: p.clientId } }),
    db.regularizationEvidence.findMany({ where: { id: { in: p.evidenceIds } }, select: { id: true, actorId: true, regularizationId: true, sha256: true } }),
  ])
  if (!driver || !vehicle || !client) throw fail('Seleccione chofer, unidad y cliente existentes', 422)
  const dueDateBasis = p.dueDateBasis ?? 'agreement'
  if (r.service) {
    if (dueDateBasis === 'completedAt' || (p.dueAt || null) !== (r.service.scheduledCollectionAt?.toISOString() ?? null)) {
      throw fail('El cierre existente conserva su vencimiento. Utilice el procedimiento de corrección de fechas.')
    }
  } else if (dueDateBasis === 'stored') throw fail('No existe un cierre del cual conservar la fecha.', 422)
  const dueAt = r.service ? r.service.scheduledCollectionAt : dueDateBasis === 'completedAt'
    ? serviceCreditDate({ completedAt: p.completedAt, creditDays: client.creditDays }) : new Date(p.dueAt)
  if (evidence.length !== p.evidenceIds.length || evidence.some(e => e.actorId !== userId || e.regularizationId)) throw fail('Una evidencia no está disponible o pertenece a otra captura')
  const passengerIds = p.passengers.flatMap(v => v.passengerId ? [v.passengerId] : [])
  if (new Set(passengerIds).size !== passengerIds.length) throw fail('Hay pasajeros repetidos', 422)
  if (passengerIds.length && await db.passenger.count({ where: { id: { in: passengerIds } } }) !== passengerIds.length) throw fail('Un pasajero del catálogo no existe', 422)
  for (const passenger of p.passengers) {
    if (passenger.itineraryPassengerId && !r.passengerAssignments.some(a => a.itineraryPassengerId === passenger.itineraryPassengerId)) throw fail('El pasajero no pertenece a este tramo')
    if (r.stops.length > 2 || passenger.pickupStopId || passenger.dropoffStopId) {
      const start = r.stops.findIndex(s => s.id === passenger.pickupStopId)
      const end = r.stops.findIndex(s => s.id === passenger.dropoffStopId)
      if (start < 0 || end <= start) throw fail('Indique las paradas de subida y bajada de cada pasajero', 422)
    }
  }
  const receipts = r.paymentRequests.flatMap(q => q.payments)
  if (p.clientId !== r.clientId && (receipts.length || r.service)) throw fail('El cliente tiene movimientos financieros; resuelva su corrección antes de cambiarlo')
  if (receipts.some(v => v.kind === 'refund')) throw fail('Existen devoluciones: concilie el anticipo antes de regularizar')
  if (r.paymentRequests.some(q => q.status === 'cancelled' && q.payments.some(v => v.kind === 'advance'))) throw fail('Hay anticipos en una solicitud cancelada; concilie su disponibilidad antes de regularizar')
  const fare = sum([p.fare, p.waitingAmount, p.extraKmAmount, ...p.extras.map(e => e.amount)])
  const financials = calculateServiceFinancials({ subtotalBeforeTip: fare, tip: r.service?.tip ?? new Prisma.Decimal(0),
    scheduledAt: new Date(p.startedAt), contractType: r.contractTypeSnapshot, vatRate: r.vatRateSnapshot,
    historicalPercentages: { service: p.servicePercent, night: p.nightPercent } })
  if (fare.gt('99999999.99') || financials.total.gt('99999999.99')) throw fail('El total excede el límite permitido por servicio', 422)
  if (r.service) {
    const oldPassengers = r.passengerAssignments.length ? r.passengerAssignments.map(a => ({ itineraryPassengerId: a.itineraryPassengerId,
      passengerId: a.itineraryPassenger.passengerId ?? undefined, name: a.itineraryPassenger.name,
      pickupStopId: a.pickupStopId ?? undefined, dropoffStopId: a.dropoffStopId ?? undefined })) : [{ name: r.passengerName, passengerId: r.passengerId ?? undefined }]
    if (!r.service.fare.eq(fare) || !r.service.total.eq(financials.total) || hash(oldPassengers) !== hash(p.passengers)) throw fail('El cierre existente debe conservar importe y pasajeros; utilice el procedimiento de ajuste')
    if ((r.service.tipSettlement || r.service.paidAt) && r.driverId !== p.driverId) throw fail('Hay una liquidación al chofer; resuelva la atribución antes de cambiarlo')
    if (r.service.commissionPercent && (!r.service.commissionPercent.eq(p.commissionPercent) || r.service.commissionDriverId !== p.driverId)) throw fail('La comisión del cierre existente debe conservarse')
  }
  const available = r.paymentRequests.filter(q => ['paid','partially_paid','pending'].includes(q.status))
    .flatMap(q => q.payments.filter(v => v.kind === 'advance')).map(v => Prisma.Decimal.max(0, v.amount.sub(sum(v.applications.map(a => a.amount)))))
  const invoiceReceipts = r.service ? await invoiceServiceReceipts([r.service.id], db) : new Map()
  const invoicePaid = sum((invoiceReceipts.get(r.service?.id ?? '') ?? []).map((v: { amount: Prisma.Decimal }) => v.amount))
  const paid = r.service ? sum(r.service.passengerAllocations.flatMap(a => a.charges.flatMap(c => c.paymentApplications.map(a => a.amount)))).add(invoicePaid).add(r.service.payment?.amount ?? 0)
    : (r.paymentType.startsWith('prepaid_') ? Prisma.Decimal.min(financials.total, sum(available)) : new Prisma.Decimal(0))
  if (r.service?.paidAt && paid.lt(r.service.total)) throw fail('El cierre tiene un cobro previo sin aplicaciones completas. Concilie ese cobro antes de regularizar')
  const commissionBase = financials.taxBase.sub(r.service?.tip ?? 0)
  const changes = [
    ['Estado', r.status, 'Realizado – regularización manual'], ['Chofer', r.driver?.name ?? 'Sin asignar', driver.name],
    ['Unidad', r.vehicle?.plate ?? 'Sin asignar', vehicle.plate], ['Cliente', r.client?.name ?? 'Sin cliente', client.name],
    ['Inicio real', r.startedAt?.toISOString() ?? 'Sin registrar', p.startedAt], ['Término real', r.completedAt?.toISOString() ?? 'Sin registrar', p.completedAt],
    ['Origen', r.pickup, p.pickup], ['Destino', r.dropoff, p.dropoff], ['Tipo', r.category ?? '', p.category],
    ['Pasajeros', r.passengerAssignments.map(a => a.itineraryPassenger.name).join(', ') || r.passengerName, p.passengers.map(a => a.name).join(', ')],
    ['Tarifa y adicionales sin impuestos/recargos', r.service?.fare.toFixed(2) ?? r.budgetAmount?.toFixed(2) ?? 'Sin importe', fare.toFixed(2)],
    ['Vencimiento del saldo', r.service?.scheduledCollectionAt?.toISOString() ?? 'Sin registrar', dueAt?.toISOString() ?? 'Sin registrar'],
  ].map(([field, before, after]) => ({ field: field!, before: before!, after: after! }))
  const preview: RegularizationPreview = { previewHash: hash({ p, r: json(r), driver: json(driver), vehicle: json(vehicle), client: json(client), evidence }),
    reservationId: id, folio: r.folio, previousStatus: r.status, fare: fare.toFixed(2), total: financials.total.toFixed(2),
    paid: paid.toFixed(2), balance: financials.total.sub(paid).toFixed(2), vatAmount: financials.vatAmount.toFixed(2),
    serviceAmount: financials.serviceAmount.toFixed(2), nightAmount: financials.nightAmount.toFixed(2),
    commissionBase: commissionBase.toFixed(2), commissionPercent: p.commissionPercent,
    commissionPotential: commissionBase.mul(p.commissionPercent).div(100).toFixed(2), changes,
    dueAt: dueAt?.toISOString() ?? null, dueDateBasis: r.service ? 'stored' : dueDateBasis, creditDays: client.creditDays }
  return { r, p, actor, driver, fare, preview }
}
export async function previewRegularization(id: string, p: RegularizationProposal, userId: string) {
  return prisma.$transaction(async tx => (await prepare(id, p, userId, tx)).preview, { isolationLevel: 'RepeatableRead', timeout: 20000 })
}
async function serial<T>(work: (tx: Prisma.TransactionClient) => Promise<T>, timeout: number): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try { return await prisma.$transaction(work, { isolationLevel: 'Serializable', timeout }) }
    catch (error) { const e = error as { code?: string; meta?: { code?: string } }; if (!['P2034'].includes(e.code ?? '') && !['40001','40P01'].includes(e.meta?.code ?? '') || attempt >= 2) throw error }
  }
}
async function lock(id: string, tx: Prisma.TransactionClient) {
  const r = await tx.reservation.findUniqueOrThrow({ where: { id }, select: { itineraryId: true } })
  await tx.$queryRaw`SELECT id FROM itineraries WHERE id = ${r.itineraryId}::uuid FOR UPDATE`
  await tx.$queryRaw`SELECT id FROM reservations WHERE id = ${id}::uuid FOR UPDATE`
}
export async function confirmRegularization(id: string, input: RegularizationCommand, userId: string, ip: string | null) {
  const payloadHash = hash({ id, proposal: input.proposal })
  return serial(async tx => {
    await requireRegularizationAccess(userId, tx)
    await lock(id, tx)
    const prior = await tx.reservationRegularization.findUnique({ where: { idempotencyKey: input.idempotencyKey }, include: { reservation: { select: { folio: true } } } })
    if (prior) {
      if (prior.payloadHash !== payloadHash || prior.actorId !== userId) throw fail('La clave ya se utilizó con otros datos o usuario')
      return { reservationId: prior.reservationId, folio: prior.reservation.folio, regularizationId: prior.id }
    }
    const { r, p, actor, driver, fare, preview } = await prepare(id, input.proposal, userId, tx)
    if (preview.previewHash !== input.previewHash) throw fail('Los datos cambiaron. Revise una nueva vista previa antes de confirmar')
    await tx.$queryRaw`SELECT set_config('divoc.regularization_write', 'on', true)`
    if (!r.service) {
      let stops = r.stops
      if (stops.length < 2) {
        if (stops.length) throw fail('La ruta está incompleta; revise las paradas')
        stops = [await tx.reservationStop.create({ data: { reservationId: id, sequence: 1, address: p.pickup, plannedAt: r.scheduledAt } }),
          await tx.reservationStop.create({ data: { reservationId: id, sequence: 2, address: p.dropoff, plannedAt: r.scheduledEndAt ?? r.scheduledAt } })]
      }
      await tx.reservationStop.update({ where: { id: stops[0]!.id }, data: { address: p.pickup, ...(p.pickup !== r.pickup ? { lat: null, lng: null } : {}) } })
      await tx.reservationStop.update({ where: { id: stops.at(-1)!.id }, data: { address: p.dropoff, ...(p.dropoff !== r.dropoff ? { lat: null, lng: null } : {}) } })
      await tx.reservationPassenger.deleteMany({ where: { reservationId: id } })
      const max = await tx.itineraryPassenger.aggregate({ where: { itineraryId: r.itineraryId }, _max: { sequence: true } })
      let seq = max._max.sequence ?? 0
      for (const passenger of p.passengers) {
        const old = r.passengerAssignments.find(a => a.itineraryPassengerId === passenger.itineraryPassengerId)?.itineraryPassenger
        const person = old && old.name === passenger.name && old.passengerId === (passenger.passengerId ?? null) ? old
          : await tx.itineraryPassenger.create({ data: { itineraryId: r.itineraryId, sequence: ++seq, name: passenger.name, passengerId: passenger.passengerId } })
        await tx.reservationPassenger.create({ data: { reservationId: id, itineraryPassengerId: person.id,
          pickupStopId: passenger.pickupStopId ?? stops[0]!.id, dropoffStopId: passenger.dropoffStopId ?? stops.at(-1)!.id } })
      }
    }
    await tx.reservation.update({ where: { id }, data: {
      clientId: p.clientId, driverId: p.driverId, vehicleId: p.vehicleId, pickup: p.pickup, dropoff: p.dropoff, category: p.category,
      ...(p.driverId !== r.driverId ? { driverConfirmedAt: null } : {}),
      ...(p.pickup !== r.pickup ? { pickupLat: null, pickupLng: null, pickupPlaceId: null } : {}),
      ...(p.dropoff !== r.dropoff ? { dropoffLat: null, dropoffLng: null, dropoffPlaceId: null } : {}),
      passengerName: p.passengers[0]!.name, passengerId: p.passengers[0]!.passengerId ?? null, passengers: p.passengers.length,
      startedAt: new Date(p.startedAt), actualServiceAt: new Date(p.startedAt), completedAt: new Date(p.completedAt),
      status: 'completed', operationalStatus: 'completed', manuallyRegularizedAt: new Date(),
    } })
    if (!r.service) await createFinancialCloseRecords(tx, {
      reservationId: id, fare, tip: new Prisma.Decimal(0), scheduledAt: new Date(p.startedAt),
      vatRate: r.vatRateSnapshot, contractType: r.contractTypeSnapshot, historical: { service: p.servicePercent, night: p.nightPercent },
      paymentMethod: 'credit', paymentType: r.paymentType, paidAt: null, scheduledCollectionAt: preview.dueAt ? new Date(preview.dueAt) : null,
      source: 'ops', userId, ip, notes: p.notes,
      snapshot: { budgetAmountAtClose: String(p.fare), waitingCostAtClose: String(p.waitingAmount), waitingMarksAtClose: 0,
        creditTermsAtClose: { version: 'service-credit-date.v1', basis: preview.dueDateBasis === 'completedAt' ? 'completedAt' : 'agreement',
          completedAt: p.completedAt, creditDays: preview.creditDays!, dueAt: preview.dueAt!, timeZone: 'America/Ciudad_Juarez' } },
    })
    const service = await tx.service.update({ where: { reservationId: id }, data: {
      commissionPercent: p.commissionPercent, commissionBase: preview.commissionBase, commissionDriverId: driver.id, commissionDriverName: driver.name,
    } })
    const charges = await tx.passengerCharge.findMany({ where: { allocation: { serviceId: service.id } }, include: { paymentApplications: true } })
    const actualPaid = sum(charges.flatMap(c => c.paymentApplications.map(a => a.amount)))
    if (!r.service && !actualPaid.eq(preview.paid)) throw fail('El saldo de anticipos cambió; vuelva a revisar la vista previa')
    const after = await tx.reservation.findUniqueOrThrow({ where: { id }, include: { service: true, stops: true, passengerAssignments: true } })
    const record = await tx.reservationRegularization.create({ data: { reservationId: id, idempotencyKey: input.idempotencyKey,
      payloadHash, actorId: userId, actorName: actor.name, reason: p.reason, notes: p.notes, before: json(r), after: json(after),
      proposal: json({ ...p, dueAt: preview.dueAt ?? '', dueDateBasis: preview.dueDateBasis }) } })
    if (p.evidenceIds.length) {
      const linked = await tx.regularizationEvidence.updateMany({ where: { id: { in: p.evidenceIds }, actorId: userId, regularizationId: null }, data: { regularizationId: record.id } })
      if (linked.count !== p.evidenceIds.length) throw fail('Una evidencia cambió; vuelva a revisar')
    }
    await tx.reservationEvent.create({ data: { reservationId: id, type: 'service_manually_regularized', source: 'ops', actorUserId: userId,
      actorName: actor.name, previousValue: r.status, newValue: 'completed', reason: p.reason,
      metadata: json({ regularizationId: record.id, changes: preview.changes, total: preview.total, paid: preview.paid, balance: preview.balance }) } })
    await tx.auditLog.create({ data: { action: 'UPDATE', resource: 'reservation_regularization', resourceId: id, userId, ip: ip ?? undefined,
      payload: json({ regularizationId: record.id, reason: p.reason, before: record.before, after: record.after, proposal: p }) } })
    return { reservationId: id, folio: r.folio, regularizationId: record.id }
  }, 30000)
}

export async function collectRegularizedService(id: string, input: RegularizationCollection, userId: string) {
  return serial(async tx => {
    await requireRegularizationAccess(userId, tx); await lock(id, tx)
    const payloadHash = hash({ id, input })
    const prior = await tx.regularizationCollection.findUnique({ where: { id: input.idempotencyKey } })
    if (prior) { if (prior.payloadHash !== payloadHash || prior.actorId !== userId) throw fail('Clave de cobro reutilizada'); return prior.result }
    const r = await row(id, tx)
    if (!r.manuallyRegularizedAt || !r.service) throw fail('Regularice y cierre el servicio antes de registrar el cobro')
    if (r.service.paidAt || r.service.payment) throw fail('El servicio ya tiene un cobro registrado; revise su saldo en Facturación')
    const charges = r.service.passengerAllocations.flatMap(a => a.charges)
    if (r.service.invoiceId || charges.some(c => c.activeInvoiceId)) throw fail('Registre este pago desde Facturación para actualizar el documento')
    const available = charges.map(c => ({ id: c.id, balance: c.total.sub(sum(c.paymentApplications.map(a => a.amount))) }))
    const balance = sum(available.map(c => c.balance))
    if (new Prisma.Decimal(input.amount).gt(balance)) throw fail('El importe supera el saldo pendiente')
    const payment = await tx.payment.create({ data: { kind: 'historical', amount: input.amount, method: input.method,
      receivedAt: new Date(input.receivedAt), reference: input.reference, recordedById: userId,
      idempotencyKey: input.idempotencyKey, notes: `Cobro de servicio regularizado ${r.folio}` } })
    let remaining = new Prisma.Decimal(input.amount)
    for (const c of available) {
      const amount = Prisma.Decimal.min(remaining, c.balance)
      if (amount.lte(0)) continue
      await tx.paymentApplication.create({ data: { paymentId: payment.id, passengerChargeId: c.id, amount, createdById: userId } })
      remaining = remaining.sub(amount)
    }
    if (!remaining.eq(0)) throw fail('No se pudo distribuir el pago')
    const outstanding = balance.sub(input.amount)
    const receipts = charges.flatMap(c => c.paymentApplications.map(a => a.payment.receivedAt.getTime()))
    await tx.service.update({ where: { id: r.service.id }, data: { paidAt: outstanding.eq(0) ? new Date(Math.max(Date.parse(input.receivedAt), ...receipts)) : null,
      ...(outstanding.eq(0) ? { scheduledCollectionAt: null } : {}) } })
    const result = { paymentId: payment.id, balance: outstanding.toFixed(2) }
    await tx.regularizationCollection.create({ data: { id: input.idempotencyKey, reservationId: id, actorId: userId, payloadHash, result } })
    await tx.reservationEvent.create({ data: { reservationId: id, type: 'payment_collected', source: 'ops', actorUserId: userId, newValue: String(input.amount), metadata: json({ ...input, ...result }) } })
    await tx.auditLog.create({ data: { action: 'CREATE', resource: 'payment', resourceId: payment.id, userId, payload: json({ reservationId: id, ...input, ...result }) } })
    return result
  }, 20000)
}
