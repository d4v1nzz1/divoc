import { prisma, Prisma } from '@divoc/db'
import { serviceCreditAgreementSchema, updateServiceCreditTermsSchema, type UpdateServiceCreditTerms, type ServiceCreditAgreement } from '@divoc/shared-types'
import { createReservationEvent } from './reservation-events.service'

const fail = (message: string, statusCode = 409) => Object.assign(new Error(message), { statusCode })

export async function updateServiceCreditTerms(id: string, input: UpdateServiceCreditTerms, userId: string, ip: string | null) {
  const parsed = updateServiceCreditTermsSchema.safeParse(input)
  if (!parsed.success) throw fail('Complete fecha, motivo, referencia y versión de la reservación.', 400)
  const data = parsed.data
  return prisma.$transaction(async tx => {
    const actor = await tx.user.findUnique({ where: { id: userId }, select: { role: true, active: true, name: true, email: true } })
    if (!actor?.active || !['admin', 'ops', 'coordinador'].includes(actor.role)) throw fail('No autorizado para registrar condiciones de cobro.', 403)
    await tx.$queryRaw`SELECT id FROM reservations WHERE id = ${id}::uuid FOR UPDATE`
    const row = await tx.reservation.findUnique({ where: { id }, include: { service: { select: { id: true } } } })
    if (!row) throw fail('Reservación no encontrada.', 404)
    if (row.updatedAt.toISOString() !== data.expectedUpdatedAt) throw fail('La reservación cambió. Recargue antes de guardar.')
    if (row.service || row.requestDraft || row.archivedAt || row.manuallyRegularizedAt || ['cancelled', 'no_show', 'merged'].includes(row.status)) {
      throw fail('Esta acción sólo aplica a reservaciones vigentes sin cierre financiero.')
    }
    let changes: Prisma.ReservationUncheckedUpdateManyInput
    let previousValue: string | null
    let newValue: string | null
    const metadata: Record<string, Prisma.InputJsonValue | null> = { reference: data.reference, field: data.kind === 'agreement' ? 'creditAgreement' : 'completedAt' }
    if (data.kind === 'agreement') {
      if (!['cxc', 'courtesy'].includes(row.paymentType) || row.operationOnly) throw fail('El acuerdo de crédito se registra en cada tramo CxC o cortesía con cargo.')
      const previous = row.creditAgreement == null ? null : serviceCreditAgreementSchema.safeParse(row.creditAgreement)
      if (previous && !previous.success) throw fail('Las condiciones guardadas no son compatibles. Solicite revisión.')
      previousValue = previous?.data?.agreedDueAt ?? null
      newValue = data.agreedDueAt === null ? null : new Date(data.agreedDueAt).toISOString()
      if (previousValue === newValue && (previous?.data?.clientId ?? row.clientId) === row.clientId) return { changed: false }
      const agreement: ServiceCreditAgreement = { version: 'service-credit-agreement.v1', agreedDueAt: newValue,
        clientId: row.clientId, reason: data.reason, reference: data.reference, recordedAt: new Date().toISOString(), recordedById: userId }
      changes = { creditAgreement: agreement }
      metadata.previousAgreement = row.creditAgreement
      metadata.agreement = agreement
    } else {
      if (row.status !== 'completed' || row.operationalStatus !== 'completed' || row.completedAt) throw fail('Sólo puede completar un fin real ausente de una operación ya finalizada.')
      if (row.consolidationId) throw fail('Registre la evidencia en la operación de la consolidación.')
      if (row.operationOnly && await tx.service.count({ where: { reservation: { consolidation: { operationReservationId: id } } } })) {
        throw fail('La consolidación ya tiene cierres financieros.')
      }
      const completedAt = new Date(data.completedAt)
      if (completedAt > new Date() || [row.startedAt, row.actualServiceAt].some(start => start && completedAt <= start)) {
        throw fail('El fin real debe ser posterior al inicio registrado y no puede ser futuro.', 422)
      }
      previousValue = null
      newValue = completedAt.toISOString()
      changes = { completedAt }
      metadata.confirmed = true
    }
    const saved = await tx.reservation.updateMany({ where: { id, updatedAt: row.updatedAt }, data: changes })
    if (saved.count !== 1) throw fail('La reservación cambió. Recargue antes de guardar.')
    await createReservationEvent(tx, { reservationId: id, type: data.kind === 'agreement' ? 'credit_agreement_changed' : 'completed_at_evidenced',
      source: 'ops', actorUserId: userId, actorName: actor.name, previousValue, newValue, reason: data.reason, metadata })
    await tx.auditLog.create({ data: { action: 'UPDATE', resource: 'reservation', resourceId: id, userId, userEmail: actor.email, ip,
      payload: { ...metadata, previousValue, newValue, reason: data.reason } } })
    return { changed: true }
  }, { isolationLevel: 'Serializable', timeout: 15000 }).catch(error => {
    if (error instanceof Prisma.PrismaClientKnownRequestError && (error.code === 'P2034'
      || (error.code === 'P2010' && ['40001', '40P01'].includes(String(error.meta?.code))))) {
      throw fail('La reservación cambió. Recargue antes de guardar.')
    }
    throw error
  })
}
