import type { InvoiceAccountDetail, ServiceInvoiceView } from '@divoc/shared-types'

export type AccountSection = 'close' | 'notes' | 'invoices' | 'advances' | 'history'
interface AccountAction { title: string; description: string; label: string; section: AccountSection }
const excluded = new Set(['cancelled', 'no_show', 'merged'])
const operationalLabels: Record<string, string> = {
  pending: 'Pendiente', confirmed: 'Confirmado', assigned: 'Asignado', in_progress: 'En ejecución',
  completed: 'Terminado', cancelled: 'Cancelado', no_show: 'No presentado', merged: 'Fusionado',
}
const positive = (amount: string) => Number(amount) > 0

/** Presentation only. Monetary amounts are consumed unchanged from the existing API. */
export function describeInvoiceAccount(account: InvoiceAccountDetail, invoice: ServiceInvoiceView, fiscal: boolean) {
  const required = invoice.rows.filter(row => !excluded.has(row.status))
  const completed = (id: string) => {
    const segment = account.itinerary.segments.find(row => row.id === id)
    return segment?.status === 'completed' && segment.operationalStatus === 'completed'
  }
  const final = invoice.rows.length > 0 && required.every(row => row.closed && completed(row.id))
  const hasClosed = invoice.rows.some(row => row.closed)
  const pendingClosure = required.some(row => !row.closed && completed(row.id))
  const inOperation = required.some(row => !completed(row.id))
  const shared = invoice.totals.sharedPartialInvoices > 0
  const outstanding = positive(invoice.totals.outstanding)
  const unapplied = positive(invoice.totals.unappliedAdvances)
  const pendingAdvance = account.paymentRequests.some(row => row.status !== 'cancelled' && positive(row.balance))
  const direct = account.itinerary.segments.some(row => row.paymentType === 'direct' && !excluded.has(row.status))
  const cancelledOnly = required.length === 0 && invoice.rows.length > 0 && !hasClosed
  const collectionLabel = shared ? 'Cobranza por conciliar'
    : unapplied && !outstanding && final ? 'Dinero pendiente de conciliar'
    : cancelledOnly ? 'Sin cargos cerrados'
    : !hasClosed ? pendingAdvance ? 'Anticipo pendiente' : 'Sin cargos cerrados'
    : outstanding ? 'Saldo cerrado pendiente'
    : final ? 'Cargos cerrados cubiertos' : 'Cerrado a la fecha cubierto'
  let action: AccountAction
  if (shared || (unapplied && final)) action = {
    title: 'Revisar la conciliación', description: fiscal ? 'Revise los pagos y su aplicación antes de determinar el siguiente cobro.' : 'Operaciones o Administración debe revisar la atribución de los pagos.',
    label: fiscal ? 'Revisar facturas y pagos' : 'Consultar anticipos', section: fiscal ? 'invoices' : 'advances',
  }
  else if (pendingAdvance) action = { title: 'Revisar el anticipo pendiente', description: 'La solicitud conserva el importe y las condiciones registrados.', label: 'Revisar anticipos', section: 'advances' }
  else if (pendingClosure) action = { title: 'Revisar los tramos realizados', description: 'Hay tramos terminados que aún no tienen cierre financiero.', label: 'Revisar cierre', section: 'close' }
  else if (direct && outstanding) action = { title: 'Dar seguimiento al cobro directo', description: 'Revise el tramo, la forma de pago y el cierre antes de confirmar un cobro.', label: 'Ver cobro directo y cierre', section: 'close' }
  else if (outstanding) action = {
    title: fiscal ? 'Dar seguimiento al saldo' : 'Solicitar seguimiento a cobranza', description: fiscal ? 'Consulte los pagos y documentos existentes de la cuenta.' : 'Operaciones o Administración puede registrar pagos de facturas ordinarias.',
    label: fiscal ? 'Revisar facturas y pagos' : 'Consultar notas', section: fiscal ? 'invoices' : 'notes',
  }
  else if (inOperation || !invoice.rows.length) action = { title: 'Revisar la operación del servicio', description: 'El importe definitivo estará disponible cuando los tramos estén resueltos y cerrados.', label: 'Ver tramos y cierre', section: 'close' }
  else action = { title: 'Revisar los documentos', description: 'Compruebe que las notas correspondan a lo realizado. Emitir un documento no registra dinero recibido.', label: 'Consultar notas', section: 'notes' }
  return {
    final, shared, action,
    operationLabel: !invoice.rows.length ? 'Sin tramos' : inOperation ? 'Operación pendiente' : 'Operación terminada',
    closeLabel: cancelledOnly ? 'Tramos cancelados o excluidos' : final ? 'Cierre completo' : hasClosed ? 'Cierre parcial' : 'Sin cierre',
    collectionLabel,
    balanceLabel: shared ? 'Saldo de la cuenta' : final ? 'Saldo de cargos cerrados' : 'Saldo de lo cerrado a la fecha',
    balanceDescription: shared ? 'Hay pagos compartidos sin atribución por cuenta.' : !hasClosed ? 'Sin cargos cerrados. Revise por separado las solicitudes de anticipo.' : final ? 'Importe pendiente de los cargos ya registrados.' : 'Este saldo sólo corresponde a lo cerrado; pueden quedar tramos por realizar.',
    segmentLabels: Object.fromEntries(invoice.rows.map(row => [row.id, `${operationalLabels[row.status] ?? row.status} · ${row.closed ? 'Cierre registrado' : excluded.has(row.status) ? 'Sin cierre registrado' : 'Pendiente de cierre'}`])),
  }
}
