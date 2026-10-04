import { formatBusinessDateTime, INVOICE_STATUS_LABELS, type InvoiceAccountDetail } from '@divoc/shared-types'
import { fmt } from '@/lib/format'

export type AccountInvoiceIntent = 'payment' | 'reconciliation'
const documentDate = (value: string) => formatBusinessDateTime(value, 'es-MX', {
  day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
})
const followUp: Record<InvoiceAccountDetail['invoices'][number]['collectionStatus'], string> = {
  draft: 'Borrador: revisar documento',
  cancelled: 'Documento cancelado',
  paid: 'Sin saldo documental pendiente',
  overdue: 'Vencimiento rebasado: revisar cobro',
  pending: 'Por vencer',
  undated: 'Sin vencimiento registrado: revisar documento',
  other: 'Consultar condiciones del documento',
}
export default function AccountInvoiceActions({ invoices, busy, onOpen }: {
  invoices: InvoiceAccountDetail['invoices']; busy: boolean; onOpen: (id: string, intent?: AccountInvoiceIntent) => void
}) {
  return <section aria-label="Cobros de facturas" className="space-y-3">
    <h3 className="font-semibold">Cobros de facturas</h3>
    <p className="text-sm text-slate-600">Elija el documento que recibió el pago. Los importes son de la factura completa; puede incluir otras cuentas. Revise todos los destinos antes de confirmar.</p>
    <p className="text-xs text-slate-500">Fechas registradas del documento en horario de Ciudad Juárez. No reinician el crédito del servicio. Un borrador no acredita la emisión del CFDI.</p>
    {!invoices.length && <p className="text-sm text-slate-500">Sin facturas vinculadas. Puede haber saldo de cargos cerrados aunque todavía no exista una factura.</p>}
    {invoices.map(invoice => <article key={invoice.id} className="space-y-3 rounded-xl border border-slate-200 p-4">
      <div className="flex flex-wrap justify-between gap-2">
        <div className="min-w-0"><p className="break-words font-semibold">{invoice.folio ?? 'Sin folio'} · {(INVOICE_STATUS_LABELS as Record<string, string>)[invoice.status] ?? invoice.status}</p><p className="break-all text-xs text-slate-500">{invoice.uuid ?? 'Pendiente de UUID'}</p></div>
        <p className="text-sm">Total de factura {fmt.currencyDecimal(invoice.amount)} · Pagado {fmt.currencyDecimal(invoice.amountPaid)} {invoice.currency}</p>
      </div>
      {invoice.coverage && <div className="space-y-1 rounded-lg bg-slate-50 p-3 text-sm" aria-label="Alcance del documento">
        <p><span className="font-medium">Receptor:</span> {invoice.coverage.recipientName ?? 'Sin receptor registrado'}</p>
        <p><span className="font-medium">Responsable de pago:</span> {invoice.coverage.responsibleName ?? 'Sin responsable identificado'}</p>
        <p>Alcance: {invoice.coverage.billingScope === 'segment' ? 'Tramo completo' : invoice.coverage.billingScope === 'passenger' ? `Por pasajero: ${invoice.coverage.subjectPassengerName ?? 'Sin identificar'}` : 'Consultar documento'}</p>
        {invoice.coverage.otherAccountCount > 0 && <p className="font-semibold text-amber-800">Documento compartido con {invoice.coverage.otherAccountCount} {invoice.coverage.otherAccountCount === 1 ? 'otra cuenta' : 'otras cuentas'}.</p>}
        {!!invoice.coverage.segments.length && <p>Tramos de esta cuenta: {invoice.coverage.segments.map(s => s.folio).join(', ')}</p>}
        {!!invoice.coverage.noteFolios.length && <p>Notas vinculadas de esta cuenta: {invoice.coverage.noteFolios.join(', ')}</p>}
        <p>{invoice.coverage.accountLineAmount === null ? 'Sin desglose suficiente para identificar el importe de esta cuenta.' : `${invoice.status === 'draft' ? 'Importe en borrador' : invoice.status === 'cancelled' ? 'Importe histórico del documento cancelado' : 'Importe documentado'} de esta cuenta: ${fmt.currencyDecimal(invoice.coverage.accountLineAmount)} ${invoice.currency}`}</p>
        <p className="text-xs text-slate-500">Este desglose describe el documento; no distribuye los abonos ni agrega saldo a la cuenta.</p>
      </div>}
      <div className="space-y-1 text-sm" aria-label="Seguimiento del documento">
        <p className={invoice.collectionStatus === 'overdue' ? 'font-semibold text-rose-700' : 'font-medium text-slate-700'}>{followUp[invoice.collectionStatus] ?? 'Consulte el vencimiento en el documento'}</p>
        {invoice.documentType === 'credit_note' && <p>Nota de crédito</p>}
        {invoice.issuedAt && <p className="text-xs text-slate-500">{invoice.status === 'draft' ? 'Fecha documental capturada' : 'Fecha documental'}: {documentDate(invoice.issuedAt)}</p>}
        {invoice.documentType === 'invoice' && <p>{invoice.dueAt ? `Vencimiento registrado: ${documentDate(invoice.dueAt)}` : 'Sin fecha de vencimiento registrada'}</p>}
        {invoice.collectionStatus === 'cancelled' && <p className="text-xs text-slate-500">La cancelación del documento no acredita devolución de dinero.</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        {['emitted', 'overdue', 'paid'].includes(invoice.status) && <button disabled={busy} className="rounded-lg bg-divoc-navy px-3 py-2 text-sm font-semibold text-white disabled:opacity-40" onClick={() => onOpen(invoice.id, 'payment')}>Revisar cobro</button>}
        {['emitted', 'overdue', 'paid'].includes(invoice.status) && Number(invoice.amountPaid) > 0 && <button disabled={busy} className="rounded-lg border border-amber-300 px-3 py-2 text-sm font-semibold disabled:opacity-40" onClick={() => onOpen(invoice.id, 'reconciliation')}>Revisar aplicación de abonos</button>}
        <button disabled={busy} className="rounded-lg border px-3 py-2 text-sm disabled:opacity-40" onClick={() => onOpen(invoice.id)}>{invoice.collectionStatus === 'draft' ? 'Revisar borrador' : 'Ver documento e historial'}</button>
      </div>
    </article>)}
  </section>
}
