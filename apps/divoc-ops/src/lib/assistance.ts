import { canAccessOpsModule, type AuthUserDto, type OpsNotification, type QuotationSummary } from '@divoc/shared-types'
import type { TodaySummary } from '../types'

export interface OperationalTask {
  id: string
  title: string
  detail: string
  severity: 'urgent' | 'warning' | 'info'
  path: string
  actionLabel: string
  inbox?: boolean
}

export function operationalTasks(actor: AuthUserDto, summary?: TodaySummary, notifications: OpsNotification[] = [], quotations: QuotationSummary[] = []): OperationalTask[] {
  if (!canAccessOpsModule(actor, '/')) return []
  const tasks: OperationalTask[] = []
  const add = (task: OperationalTask) => { if (canAccessOpsModule(actor, task.path)) tasks.push(task) }
  if (summary) {
    const trips = [...summary.afterHoursTrips, ...summary.morningTrips, ...summary.afternoonTrips]
    for (const trip of trips) {
      if (['completed', 'cancelled', 'no_show', 'merged'].includes(trip.status)) continue
      const missing = [!trip.driver && 'chofer', !trip.vehicle && 'unidad'].filter(Boolean)
      if (missing.length || (trip.driver && !trip.driverConfirmedAt)) add({
        id: `assignment:${trip.id}`, title: trip.folio,
        detail: missing.length ? `Falta asignar ${missing.join(' y ')}.` : 'Falta la confirmación del chofer. Dé seguimiento a la asignación.',
        severity: 'warning', path: `/reservaciones?open=${encodeURIComponent(trip.id)}`, actionLabel: 'Revisar asignación',
      })
    }
    for (const alert of [...summary.alerts.auto.filter(item => item.severity !== 'info'), ...summary.alerts.manual]) {
      if (alert.id === 'auto-unassigned') continue
      const path = alert.id.startsWith('auto-invoices') ? '/facturacion'
        : alert.id === 'auto-incident' ? '/flotilla'
          : alert.reservation ? `/reservaciones?open=${encodeURIComponent(alert.reservation.id)}` : '/centro-control'
      add({ id: `alert:${alert.id}`, title: 'Atención pendiente', detail: alert.message, severity: alert.severity, path, actionLabel: 'Revisar pendiente' })
    }
    if (summary.kpis.pendingCollectionCount > 0) add({
      id: 'collections', title: 'Cobros pendientes', detail: `${summary.kpis.pendingCollectionCount} servicio(s) con cobro pendiente.`,
      severity: 'warning', path: '/contabilidad', actionLabel: 'Revisar cobros',
    })
  }
  for (const notification of notifications) {
    if (notification.status === 'resolved') continue
    if (notification.claimedBy && notification.claimedBy.id !== actor.id && actor.role !== 'admin') continue
    const path = notification.type === 'credit_limit_exceeded' ? '/contabilidad'
      : notification.reservationRequest ? '/solicitudes' : '/reservaciones'
    add({
      id: `notification:${notification.id}`, title: notification.title,
      detail: `${notification.message}${notification.claimedBy ? ` · En gestión: ${notification.claimedBy.name}` : ''}`,
      severity: notification.severity, path, inbox: true, actionLabel: 'Atender notificación',
    })
  }
  const steps: Partial<Record<QuotationSummary['state'], string>> = {
    draft: 'Revise datos e importe y publique la cotización cuando esté lista.',
    published: 'Dé seguimiento a la entrega de la propuesta y a la aceptación del cliente.',
    sent: 'Dé seguimiento a la respuesta del cliente. Registre la aceptación únicamente con su evidencia.',
    expired: 'Revise la vigencia y publique una nueva versión si la propuesta continúa.',
  }
  for (const quotation of quotations) {
    const detail = steps[quotation.state]
    if (detail) add({ id: `quotation:${quotation.id}`, title: quotation.folio, detail,
      severity: quotation.state === 'expired' ? 'warning' : 'info',
      path: `/cotizaciones?open=${encodeURIComponent(quotation.id)}`, actionLabel: 'Continuar cotización' })
  }
  return tasks.filter((task, index) => tasks.findIndex(item => item.id === task.id) === index)
}
