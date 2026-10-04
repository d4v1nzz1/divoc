import { INVOICE_STATUS_LABELS, type InvoiceAccountDetail } from '@divoc/shared-types'
import { fmt } from '@/lib/format'

export type AccountInvoiceIntent = 'payment' | 'reconciliation'
export default function AccountInvoiceActions({ invoices, busy, onOpen }: {
  invoices: InvoiceAccountDetail['invoices']; busy: boolean; onOpen: (id: string, intent?: AccountInvoiceIntent) => void
}) {
  return <section aria-label="Cobros de facturas" className="space-y-3">
    <h3 className="font-semibold">Cobros de facturas</h3>
    <p className="text-sm text-slate-600">Elija el documento que recibió el pago. Los importes son de la factura completa; puede incluir otras cuentas. Revise todos los destinos antes de confirmar.</p>
    {!invoices.length && <p className="text-sm text-slate-500">Sin facturas vinculadas. Consulte anticipos o cierre los tramos que va a facturar.</p>}
    {invoices.map(invoice => <article key={invoice.id} className="space-y-3 rounded-xl border border-slate-200 p-4">
      <div className="flex flex-wrap justify-between gap-2">
        <div className="min-w-0"><p className="break-words font-semibold">{invoice.folio ?? 'Sin folio'} · {(INVOICE_STATUS_LABELS as Record<string, string>)[invoice.status] ?? invoice.status}</p><p className="break-all text-xs text-slate-500">{invoice.uuid ?? 'Pendiente de UUID'}</p></div>
        <p className="text-sm">Total de factura {fmt.currencyDecimal(invoice.amount)} · Pagado {fmt.currencyDecimal(invoice.amountPaid)} {invoice.currency}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {['emitted', 'overdue', 'paid'].includes(invoice.status) && <button disabled={busy} className="rounded-lg bg-divoc-navy px-3 py-2 text-sm font-semibold text-white disabled:opacity-40" onClick={() => onOpen(invoice.id, 'payment')}>Revisar cobro</button>}
        {['emitted', 'overdue', 'paid'].includes(invoice.status) && Number(invoice.amountPaid) > 0 && <button disabled={busy} className="rounded-lg border border-amber-300 px-3 py-2 text-sm font-semibold disabled:opacity-40" onClick={() => onOpen(invoice.id, 'reconciliation')}>Revisar aplicación de abonos</button>}
        <button disabled={busy} className="rounded-lg border px-3 py-2 text-sm disabled:opacity-40" onClick={() => onOpen(invoice.id)}>Ver documento e historial</button>
      </div>
    </article>)}
  </section>
}
