import { prisma, Prisma } from '@divoc/db'
import { updateServiceScheduleSchema, type UpdateServiceSchedulePayload } from '@divoc/shared-types'
import { createReservationEvent } from './reservation-events.service'
import { findVehiclePatrimonialConflict, findDriverPatrimonialConflict, reservationInterval } from '../lib/resource-availability'
import { findSchedulingConflicts, buildConflictWarnings } from '../lib/conflict-detection'
import { emitToOps, emitDashboardUpdate } from '../realtime/socket'

const fail = (message: string, statusCode = 409) => Object.assign(new Error(message), { statusCode })

export async function updateServiceSchedule(id: string, input: UpdateServiceSchedulePayload, userId: string, ip: string | null) {
  const parsed = updateServiceScheduleSchema.safeParse(input)
  if (!parsed.success) throw fail('Indique una fecha válida, motivo de 3 a 500 caracteres y versión del servicio', 400)
  const data = parsed.data
  const result = await prisma.$transaction(async tx => {
    const actor = await tx.user.findUnique({ where: { id: userId }, select: { role: true, name: true, email: true, active: true } })
    if (!actor?.active || !['admin', 'ops', 'coordinador'].includes(actor.role)) throw fail('No autorizado para ajustar horarios', 403)
    const row = await tx.reservation.findUnique({ where: { id }, include: { stops: { orderBy: { sequence: 'asc' } } } })
    if (!row) throw fail('Reservación no encontrada', 404)
    if (row.requestDraft || row.archivedAt) throw fail('Esta reservación no admite ajustes operativos')
    if (row.updatedAt.toISOString() !== data.expectedUpdatedAt) throw fail('El servicio cambió. Recargue antes de guardar el horario.')

    let changes: Prisma.ReservationUncheckedUpdateManyInput
    let previousValue: string | null
    let newValue: string
    const metadata: Record<string, Prisma.InputJsonValue | null> = {
      field: data.kind === 'actual' ? 'actualServiceAt' : 'scheduledAt',
      status: row.status, operationalStatus: row.operationalStatus,
      reference: data.reference || null,
    }
    let warnings: string[] = []
    if (data.kind === 'actual') {
      if (row.status !== 'completed') throw fail('El horario real se registra en servicios completados')
      const actual = new Date(data.actualServiceAt)
      if (actual > new Date()) throw fail('El horario real no puede estar en el futuro', 422)
      if (row.completedAt && actual > row.completedAt) throw fail('El inicio real no puede ser posterior al cierre operativo', 422)
      previousValue = row.actualServiceAt?.toISOString() ?? null
      newValue = actual.toISOString()
      changes = { actualServiceAt: actual }
      if (previousValue === newValue) return { warnings, changed: false, folio: row.folio }
    } else {
      if (!['pending', 'confirmed', 'assigned', 'in_progress'].includes(row.status)) throw fail('Este estado no permite cambiar el horario programado')
      if (row.consolidationId || row.operationOnly) throw fail('La programación pertenece a una consolidación autorizada. Gestione el cambio desde Consolidar traslados.')
      const scheduledAt = new Date(data.scheduledAt)
      const delta = scheduledAt.getTime() - row.scheduledAt.getTime()
      const scheduledEndAt = data.scheduledEndAt === undefined
        ? row.scheduledEndAt && new Date(row.scheduledEndAt.getTime() + delta)
        : data.scheduledEndAt === null ? null : new Date(data.scheduledEndAt)
      if (row.isMultiDay && !scheduledEndAt) throw fail('El servicio multidía requiere fecha final', 422)
      if (scheduledEndAt && scheduledEndAt <= scheduledAt) throw fail('La fecha final debe ser posterior al inicio', 422)
      if (!delta && (scheduledEndAt?.getTime() ?? null) === (row.scheduledEndAt?.getTime() ?? null)) return { warnings, changed: false, folio: row.folio }
      const interval = reservationInterval(scheduledAt, scheduledEndAt)
      if (row.vehicleId && await findVehiclePatrimonialConflict(row.vehicleId, interval, undefined, tx)) throw fail('La unidad tiene una intervención patrimonial en el nuevo horario', 422)
      if (row.driverId && await findDriverPatrimonialConflict(row.driverId, interval, undefined, tx)) throw fail('El chofer tiene un traslado patrimonial en el nuevo horario', 422)
      if (row.driverId || row.vehicleId) {
        const conflicts = await findSchedulingConflicts({ driverId: row.driverId ?? '', vehicleId: row.vehicleId ?? '', scheduledAt, scheduledEndAt, excludeReservationId: id }, tx)
        warnings = buildConflictWarnings(conflicts, row.driverId ?? '', row.vehicleId ?? '')
      }
      previousValue = row.scheduledAt.toISOString()
      newValue = scheduledAt.toISOString()
      metadata.previousScheduledEndAt = row.scheduledEndAt?.toISOString() ?? null
      metadata.newScheduledEndAt = scheduledEndAt?.toISOString() ?? null
      metadata.warnings = warnings
      changes = { scheduledAt, scheduledEndAt, driverConfirmedAt: null, advanceOverrideAt: null, advanceOverrideById: null, advanceOverrideReason: null }
      const stopChanges = []
      for (const stop of row.stops) {
        if (stop.status !== 'planned') continue
        const plannedAt = stop.sequence === row.stops.at(-1)?.sequence && scheduledEndAt
          ? scheduledEndAt : new Date(stop.plannedAt.getTime() + delta)
        if (plannedAt < scheduledAt || (scheduledEndAt && plannedAt > scheduledEndAt)) throw fail('El nuevo intervalo no contiene todas las paradas pendientes', 422)
        if (plannedAt.getTime() === stop.plannedAt.getTime()) continue
        await tx.reservationStop.update({ where: { id: stop.id }, data: { plannedAt } })
        stopChanges.push({ id: stop.id, previousValue: stop.plannedAt.toISOString(), newValue: plannedAt.toISOString() })
      }
      metadata.stops = stopChanges
    }

    const saved = await tx.reservation.updateMany({ where: { id, updatedAt: row.updatedAt, status: row.status, operationalStatus: row.operationalStatus }, data: changes })
    if (saved.count !== 1) throw fail('El servicio cambió. Recargue antes de guardar el horario.')
    await createReservationEvent(tx, {
      reservationId: id, type: data.kind === 'actual' ? 'actual_service_at_changed' : 'scheduled_at_changed',
      source: 'ops', actorUserId: userId, actorName: actor.name,
      previousValue, newValue, reason: data.reason, metadata,
    })
    await tx.auditLog.create({ data: {
      action: 'UPDATE', resource: 'reservation', resourceId: id, userId, userEmail: actor.email, ip,
      payload: { ...metadata, previousValue, newValue, reason: data.reason },
    } })
    return { warnings, changed: true, folio: row.folio }
  }, { isolationLevel: 'Serializable', timeout: 15000 }).catch(error => {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') throw fail('El servicio cambió. Recargue antes de guardar el horario.')
    throw error
  })
  if (result.changed) {
    emitToOps('reservation:updated', { id, folio: result.folio, fields: [data.kind === 'actual' ? 'actualServiceAt' : 'scheduledAt'] })
    emitDashboardUpdate('reservation:updated')
  }
  return { warnings: result.warnings }
}
