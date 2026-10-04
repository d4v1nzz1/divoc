import { createHash, randomUUID } from 'node:crypto'
import { creditTermsAtClose } from './service-credit-date'
import { prisma, Prisma } from '@divoc/db'
import type { ConsolidationPayload, ConfirmConsolidationPayload, ConsolidationPreview, PaymentMethod } from '@divoc/shared-types'
import { findDriverPatrimonialConflict, findVehiclePatrimonialConflict, findCurrentVehicleImmediateHold } from '../lib/resource-availability'
import { allocateFinancials, inclusiveFinancials } from './consolidation-money'
import { createFinancialCloseRecords } from './financial-close.service'
import { emitDashboardUpdate, emitToOps, emitToPassenger, emitToDriver } from '../realtime/socket'

const fail = (message: string, statusCode = 409) => Object.assign(new Error(message), { statusCode })
const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const json = (value: unknown) => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue
const eligible = ['pending', 'confirmed', 'assigned'] as const
const include = {
  stops: { orderBy: { sequence: 'asc' as const } },
  passengerAssignments: { orderBy: { itineraryPassenger: { sequence: 'asc' as const } }, include: { itineraryPassenger: { include: { passenger: { include: { costCenterRecord: true } } } } } },
  client: true, service: true,
  itinerary: { include: { serviceNotes: { where: { status: 'issued' as const }, select: { id: true } } } },
  paymentRequests: { where: { status: { not: 'cancelled' as const } }, select: { id: true } },
} as const

export async function consolidationCandidates() {
  const rows = await prisma.reservation.findMany({
    where: { operationOnly: false, consolidationId: null, requestDraft: false, archivedAt: null, mergedIntoId: null,
      status: { in: [...eligible] }, clientId: { not: null }, service: null },
    include, orderBy: [{ scheduledAt: 'desc' }, { id: 'asc' }], take: 300,
  })
  return rows.map(r => ({ id: r.id, folio: r.folio, clientId: r.clientId, clientName: r.client?.name ?? '', passengers: r.passengers,
    pickup: r.pickup, dropoff: r.dropoff, scheduledAt: r.scheduledAt.toISOString(), budgetAmount: r.budgetAmount?.toFixed(2) ?? null,
    stops: r.stops.map(s => ({ id: s.id, address: s.address, plannedAt: s.plannedAt.toISOString() })),
    costCenter: [...new Set(r.passengerAssignments.map(a => a.itineraryPassenger.passenger?.costCenterRecord?.name ?? a.itineraryPassenger.passenger?.costCenter).filter(Boolean))].join(' / '),
  }))
}

async function prepare(payload: ConsolidationPayload, db: Prisma.TransactionClient) {
  const ids = [...payload.reservationIds].sort()
  const rows = await db.reservation.findMany({ where: { id: { in: ids } }, include, orderBy: { id: 'asc' } })
  if (rows.length !== ids.length) throw fail('No se encontraron todas las reservaciones', 404)
  const first = rows[0]!
  if (first.paymentType === 'direct' && !payload.collectionMethod) throw fail('Seleccione la forma de pago pactada para el cobro directo', 400)
  for (const r of rows) {
    if (r.operationOnly || r.consolidationId || r.requestDraft || r.archivedAt || r.mergedIntoId || r.itinerary.mergedIntoId
      || !eligible.includes(r.status as typeof eligible[number]) || (r.operationalStatus && r.operationalStatus !== 'assigned')
      || r.startedAt || r.service) throw fail(`${r.folio}: ya inició, tiene cierre o pertenece a otra consolidación`)
    if (!r.clientId || r.clientId !== first.clientId || r.paymentType !== first.paymentType || r.category !== first.category
      || r.vatRateSnapshot !== first.vatRateSnapshot || r.contractTypeSnapshot !== first.contractTypeSnapshot
      || r.itinerary.directCollectionMode !== first.itinerary.directCollectionMode) throw fail('Seleccione el mismo cliente y condiciones de cobro, contrato e impuestos compatibles')
    if (r.itinerary.serviceNotes.length || r.paymentRequests.length) throw fail(`${r.folio}: resuelva la Nota o solicitud de pago/anticipo antes de consolidar`)
    if (r.paymentType.startsWith('prepaid_') || (r.paymentType === 'direct' && r.itinerary.directCollectionMode === 'at_end')) throw fail('Resuelva el esquema de anticipo o Todo al Final antes de consolidar estos tramos')
    if (r.category === 'foraneo') throw fail(`${r.folio}: los foráneos con desglose requieren revisión administrativa previa`)
    if (r.passengers < 1 || r.passengerAssignments.length !== r.passengers) throw fail(`${r.folio}: complete el manifiesto de pasajeros antes de consolidar`)
    if (r.stops.length < 2) throw fail(`${r.folio}: faltan paradas`)
  }
  if (new Date(payload.authorization.authorizedAt).getTime() > Date.now() + 60_000) throw fail('La autorización no puede tener fecha futura', 400)
  const centers = new Map(payload.costCenters.map(c => [c.reservationId, c.name]))
  if (centers.size !== ids.length || payload.costCenters.length !== ids.length || ids.some(id => !centers.has(id))) throw fail('Capture un centro de costo o referencia administrativa para cada reservación', 400)
  const stopMap = new Map(rows.flatMap(r => r.stops.map(s => [s.id, s] as const)))
  if (payload.stops.length !== stopMap.size || new Set(payload.stops.map(s => s.reservationStopId)).size !== stopMap.size || payload.stops.some(s => !stopMap.has(s.reservationStopId))) throw fail('La ruta debe incluir exactamente todas las paradas de las reservaciones', 400)
  const stops = payload.stops.map(s => ({ ...stopMap.get(s.reservationStopId)!, plannedAt: new Date(s.plannedAt) }))
  if (stops.some((s, i) => i > 0 && s.plannedAt < stops[i - 1]!.plannedAt)) throw fail('Los horarios deben seguir el orden de las paradas', 400)
  if (stops.at(-1)!.plannedAt <= stops[0]!.plannedAt) throw fail('La hora final debe ser posterior al inicio', 400)
  const identities = new Set<string>()
  const occupancy = stops.map(() => 0)
  for (const r of rows) for (const a of r.passengerAssignments) {
    const p = a.itineraryPassenger
    const identity = p.passengerId ?? `${p.name.trim().toLowerCase()}|${p.phone ?? ''}|${p.email ?? ''}`
    if (identities.has(identity)) throw fail('Hay pasajeros repetidos entre reservaciones; resuelva su pertenencia antes de consolidar')
    identities.add(identity)
    const pickup = stops.findIndex(s => s.id === a.pickupStopId)
    const dropoff = stops.findIndex(s => s.id === a.dropoffStopId)
    if (pickup < 0 || dropoff <= pickup) throw fail(`${r.folio}: cada pasajero debe subir antes de bajar`)
    for (let i = pickup; i < dropoff; i++) occupancy[i]!++
  }
  const [vehicle, driver] = await Promise.all([
    db.vehicle.findUnique({ where: { id: payload.vehicleId } }), db.driver.findUnique({ where: { id: payload.driverId } }),
  ])
  if (!vehicle || vehicle.status !== 'available' || vehicle.capacity < Math.max(...occupancy)) throw fail('La unidad no está disponible o no tiene capacidad suficiente')
  if (!driver || driver.status !== 'available') throw fail('El chofer no está disponible')
  const start = stops[0]!.plannedAt, end = stops.at(-1)!.plannedAt
  const occupied = await db.reservation.findFirst({ where: {
    id: { notIn: ids }, consolidationId: null, requestDraft: false, archivedAt: null,
    status: { in: ['pending', 'confirmed', 'assigned', 'in_progress'] },
    AND: [{ OR: [{ vehicleId: vehicle.id }, { driverId: driver.id }] }, { scheduledAt: { lt: end } },
      { OR: [{ scheduledEndAt: { gt: start } }, { scheduledEndAt: null, scheduledAt: { gt: new Date(start.getTime() - 120 * 60_000) } }, { status: 'in_progress' }] }],
  }, select: { folio: true } })
  if (occupied) throw fail(`Unidad o chofer ocupados por ${occupied.folio}`)
  if (await findVehiclePatrimonialConflict(vehicle.id, { start, end }, undefined, db) || await findDriverPatrimonialConflict(driver.id, { start, end }, undefined, db)) throw fail('Existe un movimiento patrimonial en ese horario')
  const financials = inclusiveFinancials(payload.total, first.vatRateSnapshot, first.contractTypeSnapshot, start)
  const amounts = allocateFinancials(financials, rows.map(r => r.passengers))
  const passengers = rows.reduce((n, r) => n + r.passengers, 0)
  const preview: ConsolidationPreview = {
    previewHash: digest({ payload, rows: json(rows), driver: json(driver), vehicle: json(vehicle) }), total: financials.total, passengers, financials,
    participants: rows.map((r, i) => ({ reservationId: r.id, folio: r.folio, passengers: r.passengers,
      percentage: new Prisma.Decimal(r.passengers).mul(100).div(passengers).toFixed(2), amount: amounts[i]!.total, costCenter: centers.get(r.id)! })),
  }
  return { rows, stops, amounts, financials, preview }
}
export async function previewConsolidation(payload: ConsolidationPayload) {
  return prisma.$transaction(async tx => (await prepare(payload, tx)).preview, { isolationLevel: 'Serializable', timeout: 20000 })
}

const viewInclude = { operation: { select: { id: true, folio: true, status: true, operationalStatus: true, scheduledAt: true, passengers: true, driver: { select: { name: true } }, vehicle: { select: { plate: true } } } },
  participations: { include: { reservation: { select: { folio: true } } }, orderBy: { reservationId: 'asc' as const } } } as const
export async function listConsolidations() { return prisma.consolidation.findMany({ include: viewInclude, orderBy: { createdAt: 'desc' }, take: 100 }) }
export async function getConsolidation(id: string) {
  const row = await prisma.consolidation.findUnique({ where: { id }, include: viewInclude })
  if (!row) throw fail('Consolidación no encontrada', 404)
  return row
}

export async function confirmConsolidation(input: ConfirmConsolidationPayload, userId: string) {
  const hash = digest(input.proposal)
  const execute = () => prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT set_config('divoc.consolidation_write', 'on', true)`
    // Common resource locks serialize consolidations before availability reads.
    for (const resource of [...input.proposal.reservationIds, input.proposal.vehicleId, input.proposal.driverId, input.idempotencyKey].sort()) {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${resource}, 0))::text`
    }
    const previous = await tx.consolidation.findUnique({ where: { idempotencyKey: input.idempotencyKey } })
    if (previous) { if (previous.payloadHash !== hash) throw fail('La clave ya se utilizó con otra propuesta'); return previous.id }
    const prepared = await prepare(input.proposal, tx)
    if (prepared.preview.previewHash !== input.previewHash) throw fail('Las condiciones cambiaron; vuelva a validar la propuesta y autorización')
    const { rows, stops, amounts, financials, preview } = prepared
    const first = rows[0]!, cid = randomUUID()
    const seq = await tx.folioSequence.upsert({ where: { key: 'consolidation' }, create: { key: 'consolidation', lastValue: 1 }, update: { lastValue: { increment: 1 } } })
    const folio = `CON-${String(seq.lastValue).padStart(6, '0')}`
    const itinerary = await tx.itinerary.create({ data: { folio, designStatus: 'confirmed', clientId: first.clientId, customerName: first.client?.name, createdById: userId } })
    const operation = await tx.reservation.create({ data: {
      folio, itineraryId: itinerary.id, itinerarySequence: 1, operationOnly: true, clientId: first.clientId,
      status: 'assigned', operationalStatus: 'assigned', driverId: input.proposal.driverId, vehicleId: input.proposal.vehicleId,
      passengerName: `Traslado consolidado · ${preview.passengers} pasajeros`, passengers: preview.passengers,
      luggage: rows.reduce((n, r) => n + r.luggage, 0), passengerPhone: first.passengerPhone,
      pickup: stops[0]!.address, pickupLat: stops[0]!.lat, pickupLng: stops[0]!.lng,
      dropoff: stops.at(-1)!.address, dropoffLat: stops.at(-1)!.lat, dropoffLng: stops.at(-1)!.lng,
      scheduledAt: stops[0]!.plannedAt, scheduledEndAt: stops.at(-1)!.plannedAt,
      paymentType: first.paymentType, channel: 'phone', category: first.category, budgetAmount: financials.fare,
      authorizedPaymentMethod: input.proposal.collectionMethod,
      vatRateSnapshot: first.vatRateSnapshot, contractTypeSnapshot: first.contractTypeSnapshot, tipAllowedSnapshot: false,
      createdById: userId, notes: `Reservaciones: ${rows.map(r => r.folio).join(', ')}. Importe total autorizado: $${financials.total}.`,
    } })
    const stopIds = new Map<string, string>()
    for (const [index, s] of stops.entries()) {
      const created = await tx.reservationStop.create({ data: { reservationId: operation.id, sourceStopId: s.id, sequence: index + 1, address: s.address, lat: s.lat, lng: s.lng, plannedAt: s.plannedAt } })
      stopIds.set(s.id, created.id)
    }
    let sequence = 0
    for (const r of rows) for (const a of r.passengerAssignments) {
      const p = a.itineraryPassenger
      const passenger = await tx.itineraryPassenger.create({ data: { itineraryId: itinerary.id, sequence: ++sequence, name: p.name, phone: p.phone, email: p.email, passengerId: p.passengerId } })
      await tx.reservationPassenger.create({ data: { reservationId: operation.id, itineraryPassengerId: passenger.id, pickupStopId: stopIds.get(a.pickupStopId!)!, dropoffStopId: stopIds.get(a.dropoffStopId!)! } })
    }
    await tx.consolidation.create({ data: {
      id: cid, operationReservationId: operation.id, total: financials.total, financials: json(financials),
      authorization: json(input.proposal.authorization), snapshot: json(rows), idempotencyKey: input.idempotencyKey, payloadHash: hash, createdById: userId,
      participations: { create: rows.map((r, i) => ({ reservationId: r.id, passengers: r.passengers, amount: amounts[i]!.total, financials: json(amounts[i]), costCenter: preview.participants[i]!.costCenter })) },
    } })
    await tx.reservation.updateMany({ where: { id: { in: rows.map(r => r.id) }, consolidationId: null }, data: { consolidationId: cid, driverId: null, vehicleId: null, status: 'assigned', operationalStatus: 'assigned' } })
    for (const r of rows) {
      const ownStops = r.stops.map(s => stops.find(stop => stop.id === s.id)!)
      for (const stop of ownStops) await tx.reservationStop.update({ where: { id: stop.id }, data: { plannedAt: stop.plannedAt } })
      await tx.reservation.update({ where: { id: r.id }, data: { scheduledAt: ownStops[0]!.plannedAt, scheduledEndAt: ownStops.at(-1)!.plannedAt } })
    }
    await tx.auditLog.create({ data: { action: 'CREATE', resource: 'consolidation', resourceId: cid, userId, payload: json({ ...preview, authorization: input.proposal.authorization, operationId: operation.id }) } })
    return cid
  }, { isolationLevel: 'Serializable', timeout: 30000 })
  let id: string
  try { id = await execute() } catch (e) {
    if ((e as { code?: string }).code !== 'P2034') throw e
    id = await execute()
  }
  emitDashboardUpdate('reservation:updated'); emitToOps('reservation:updated', { id })
  const result = await getConsolidation(id)
  const driverUser = await prisma.user.findFirst({ where: { driverId: input.proposal.driverId }, select: { id: true } })
  if (driverUser) emitToDriver(driverUser.id, 'trip:assigned', { id: result.operation.id, folio: result.operation.folio, scheduledAt: result.operation.scheduledAt })
  for (const p of result.participations) emitToPassenger(p.reservationId, 'trip:status_changed', { status: result.operation.status, timestamp: new Date().toISOString() })
  return result
}

export async function reverseConsolidation(id: string, userId: string) {
  await prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT set_config('divoc.consolidation_write', 'on', true)`
    const c = await tx.consolidation.findUnique({ where: { id }, include: { operation: true, members: { include: { service: true } } } })
    if (!c || c.status !== 'active') throw fail('La consolidación ya no está activa')
    if (c.operation.startedAt || !eligible.includes(c.operation.status as typeof eligible[number]) || c.members.some(r => r.service)) throw fail('El viaje ya inició o tiene cierre; registre una incidencia para corregirlo')
    const original = c.snapshot as unknown as Array<{ id: string; driverId: string | null; vehicleId: string | null; status: string; operationalStatus: string | null; scheduledAt: string; scheduledEndAt: string | null; stops: Array<{ id: string; plannedAt: string }> }>
    // Return to confirmed/unassigned: old resources may now be occupied.
    for (const r of original) {
      await tx.reservation.update({ where: { id: r.id }, data: { consolidationId: null, status: 'confirmed', operationalStatus: null, driverId: null, vehicleId: null, scheduledAt: new Date(r.scheduledAt), scheduledEndAt: r.scheduledEndAt ? new Date(r.scheduledEndAt) : null } })
      for (const stop of r.stops) await tx.reservationStop.update({ where: { id: stop.id }, data: { plannedAt: new Date(stop.plannedAt) } })
    }
    await tx.reservation.update({ where: { id: c.operationReservationId }, data: { status: 'cancelled', operationalStatus: 'cancelled', cancelledAt: new Date(), cancellationReason: 'Consolidación deshecha', driverId: null, vehicleId: null } })
    await tx.consolidation.update({ where: { id }, data: { status: 'reversed', reversedAt: new Date() } })
    await tx.auditLog.create({ data: { action: 'UPDATE', resource: 'consolidation', resourceId: id, userId, payload: { reversed: true, reassignmentRequired: true } } })
  }, { isolationLevel: 'Serializable' })
  emitDashboardUpdate('reservation:updated')
  return getConsolidation(id)
}

export async function closeConsolidation(id: string, userId: string, method: PaymentMethod, notes?: string, driverId?: string) {
  await prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT set_config('divoc.consolidation_write', 'on', true)`
    const c = await tx.consolidation.findUnique({ where: { id }, include: { operation: true, participations: { include: { reservation: { include: { client: true, service: true } } } } } })
    if (!c || (driverId && c.operation.driverId !== driverId)) throw fail('Consolidación no encontrada', 404)
    if (c.status === 'closed') return
    if (c.status !== 'active') throw fail('Consolidación deshecha')
    const op = c.operation
    if (op.paymentType === 'direct' && method === 'credit') throw fail('Seleccione la forma de pago realmente recibida', 400)
    if (driverId && op.paymentType !== 'direct') throw fail('El cierre de CxC se registra desde Operaciones', 403)
    if (op.operationalStatus !== 'completed' && !(op.paymentType === 'direct' && op.operationalStatus === 'finishing')) throw fail('Complete el recorrido antes del cierre financiero')
    const now = new Date()
    for (const p of c.participations) {
      const r = p.reservation
      if (r.service) throw fail(`${r.folio}: ya tiene cierre financiero`)
      const f = p.financials as unknown as ReturnType<typeof inclusiveFinancials>
      const creditTerms = creditTermsAtClose(op.completedAt, r.client?.creditDays ?? 0,
        r.paymentType !== 'direct' && new Prisma.Decimal(f.total).gt(0), r.creditAgreement, r.clientId)
      await createFinancialCloseRecords(tx, {
        reservationId: r.id, fare: new Prisma.Decimal(f.fare), tip: new Prisma.Decimal(0),
        scheduledAt: op.scheduledAt, vatRate: r.vatRateSnapshot, contractType: r.contractTypeSnapshot,
        paymentMethod: method, paymentType: r.paymentType, paidAt: r.paymentType === 'direct' ? now : null,
        scheduledCollectionAt: creditTerms.scheduledCollectionAt,
        source: driverId ? 'driver' : 'ops', userId, ip: null, notes,
        approvedConsolidationFinancials: { ...f, consolidationId: id, costCenter: p.costCenter },
        snapshot: { budgetAmountAtClose: r.budgetAmount?.toFixed(2) ?? null, waitingCostAtClose: '0.00', waitingMarksAtClose: 0, creditTermsAtClose: creditTerms.creditTermsAtClose },
      })
    }
    await tx.reservation.updateMany({ where: { consolidationId: id }, data: { driverId: op.driverId, vehicleId: op.vehicleId } })
    await tx.reservation.updateMany({ where: { OR: [{ consolidationId: id }, { id: op.id }] }, data: { status: 'completed', operationalStatus: 'completed', completedAt: op.completedAt ?? now } })
    if (op.operationalStatus !== 'completed') {
      if (op.driverId) await tx.driver.update({ where: { id: op.driverId }, data: { status: 'available' } })
      if (op.vehicleId) {
        const hold = await findCurrentVehicleImmediateHold(op.vehicleId, tx)
        await tx.vehicle.update({ where: { id: op.vehicleId }, data: { status: hold ? 'maintenance' : 'available' } })
      }
    }
    await tx.consolidation.update({ where: { id }, data: { status: 'closed', closedAt: now, financials: { ...(c.financials as Prisma.InputJsonObject), closedPaymentMethod: method } } })
    await tx.auditLog.create({ data: { action: 'UPDATE', resource: 'consolidation', resourceId: id, userId, payload: { closed: true, total: c.total.toFixed(2), paymentMethod: method } } })
  }, { isolationLevel: 'Serializable', timeout: 30000 })
  emitDashboardUpdate('reservation:financial_closed')
  const closed = await getConsolidation(id)
  for (const p of closed.participations) emitToPassenger(p.reservationId, 'trip:status_changed', { status: 'completed', timestamp: new Date().toISOString() })
  emitToPassenger(closed.operation.id, 'trip:status_changed', { status: 'completed', timestamp: new Date().toISOString() })
  return getConsolidation(id)
}
