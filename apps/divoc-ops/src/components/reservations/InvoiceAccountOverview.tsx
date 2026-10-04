import { useQuery } from '@tanstack/react-query'
import type { InvoiceAccountDetail, ServiceInvoicePreviewInput } from '@divoc/shared-types'
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'
import { describeInvoiceAccount, type AccountSection } from './invoice-account-overview'
import AccountInvoiceActions, { type AccountInvoiceIntent } from './AccountInvoiceActions'
import AccountUnbilledCollections from './AccountUnbilledCollections'

const input: ServiceInvoicePreviewInput = { mode: 'partial', tipPercent: 0 }
const button = 'rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold disabled:opacity-40'

export default function InvoiceAccountOverview({ account, fiscal, busy, onNavigate, onOpenInvoice }: {
  account: InvoiceAccountDetail; fiscal: boolean; busy: boolean; onNavigate: (section: AccountSection) => void; onOpenInvoice: (id: string, intent?: AccountInvoiceIntent) => void
}) {
  const query = useQuery({
    queryKey: ['service-invoice', account.itinerary.id, input],
    queryFn: () => api.reservations.previewServiceInvoice(account.itinerary.id, input),
    retry: false, refetchOnWindowFocus: false,
  })
  const invoice = query.data?.invoice
  const presentation = invoice ? describeInvoiceAccount(account, invoice, fiscal) : null
  const refreshing = busy || query.isFetching
  const mixedAdvanceCurrencies = account.paymentRequests.some(request => request.currency !== 'MXN')
  const nextInvoice = fiscal && presentation?.action.section === 'invoices' && account.invoices.length === 1
    && (presentation.shared || (Number(invoice?.totals.outstanding) > 0 && Number(invoice?.totals.unappliedAdvances) === 0))
    && ['emitted', 'overdue', 'paid'].includes(account.invoices[0]!.status) ? account.invoices[0] : null
  return <section aria-label="Resumen de la cuenta" className="space-y-4">
    {query.isFetching && <p role="status" className="text-sm text-slate-500">Consultando resumen de la cuenta…</p>}
    {query.error && <div role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700"><p>No se pudo actualizar el resumen. {invoice ? 'Los importes anteriores no se muestran hasta actualizar.' : 'Intente nuevamente.'}</p><button className={button + ' mt-2'} disabled={refreshing} onClick={() => void query.refetch()}>Reintentar resumen</button></div>}
    {invoice && presentation && !query.error && <>
      <div className="flex flex-wrap gap-2 text-xs" aria-label="Estado de la cuenta">
        {[presentation.operationLabel, presentation.closeLabel, presentation.collectionLabel].map(label => <span key={label} className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1">{label}</span>)}
      </div>
      <div className="grid overflow-hidden rounded-xl border border-slate-200 md:grid-cols-2">
        <div className="bg-divoc-navy p-5 text-white">
          <p className="text-sm">{presentation.balanceLabel}</p>
          <p className="mt-2 break-words text-3xl font-bold tabular-nums" data-testid="account-balance">{presentation.shared ? 'Por conciliar' : fmt.currencyDecimal(invoice.totals.outstanding)}</p>
          <p className="mt-2 text-xs">Cargos cerrados · MXN</p>
          <p className="mt-3 text-sm">{presentation.balanceDescription}</p>
        </div>
        <div className="border-t-4 border-divoc-gold p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Siguiente paso</p>
          <h3 className="mt-2 text-xl font-semibold text-divoc-ink">{presentation.action.title}</h3>
          <p className="mt-2 text-sm text-slate-600">{presentation.action.description}</p>
          <button className="mt-4 rounded-lg bg-divoc-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-40" disabled={refreshing}
            onClick={() => nextInvoice ? onOpenInvoice(nextInvoice.id, presentation.shared ? 'reconciliation' : 'payment') : onNavigate(presentation.action.section)}>
            {nextInvoice ? presentation.shared ? 'Conciliar abonos de factura' : 'Revisar cobro de factura' : presentation.action.label}
          </button>
        </div>
      </div>
      {presentation.shared && <p role="status" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Hay abonos en facturas compartidas pendientes de atribuir. El saldo de esta cuenta requiere conciliación antes de determinar cuánto falta cobrar. No se reparte el abono automáticamente.</p>}
      {invoice.quote && invoice.quote.currency !== 'MXN' && <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">La cotización está en {invoice.quote.currency} y los cargos cerrados se consultan en MXN. Los importes se muestran por separado, sin conversión.</p>}
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label="Cotizado aceptado" value={invoice.quote ? fmt.currencyDecimal(invoice.quote.total) : 'Sin cotización vinculada'} detail={invoice.quote ? `${invoice.quote.folio} · ${invoice.quote.currency}` : 'Sin propuesta aceptada vinculada'} />
        <Metric label={presentation.final ? 'Importe definitivo' : 'Cerrado a la fecha'} value={fmt.currencyDecimal(invoice.totals.closed)} detail={presentation.final ? 'Tramos resueltos · MXN' : 'El total final aún está pendiente · MXN'} />
        <Metric label="Pagos atribuibles al cierre" value={fmt.currencyDecimal(invoice.totals.paid)} detail="Cobertura identificada · MXN" />
        <Metric label="Anticipos sin aplicar" value={mixedAdvanceCurrencies ? 'Ver por solicitud' : fmt.currencyDecimal(invoice.totals.unappliedAdvances)} detail={mixedAdvanceCurrencies ? 'Consulte la moneda de cada solicitud' : 'Pendientes de aplicación o conciliación · MXN'} />
      </dl>
      <p className="text-xs text-slate-500">Los pagos atribuibles cubren cargos cerrados; no representan un total independiente de dinero recibido. Los anticipos sin aplicar se muestran aparte.</p>
      <AccountUnbilledCollections collections={account.unbilledCollections} busy={refreshing} onReview={() => onNavigate('close')} />
      {fiscal && <AccountInvoiceActions invoices={account.invoices} busy={refreshing} onOpen={onOpenInvoice} />}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 p-4"><h3 className="font-semibold">Tramos y cierre</h3>
          {!invoice.rows.length && <p className="mt-3 text-sm text-slate-500">No hay tramos disponibles en esta cuenta.</p>}
          <ul className="divide-y divide-slate-100">{invoice.rows.map(row => <li key={row.id} className="flex flex-wrap items-start justify-between gap-2 py-3 text-sm"><div className="min-w-0"><p className="font-medium">Tramo {row.sequence} · {row.folio}</p><p className="mt-1 text-xs text-slate-500">{presentation.segmentLabels[row.id]}</p></div><p className="font-semibold tabular-nums">{row.closed && row.total !== null ? `${fmt.currencyDecimal(row.total)} MXN` : 'Sin cierre'}</p></li>)}</ul>
          <button className={button + ' mt-3'} disabled={refreshing} onClick={() => onNavigate('close')}>Ver tramos y cierre</button>
        </section>
        <section className="rounded-xl border border-slate-200 p-4"><h3 className="font-semibold">Anticipos y documentos</h3>
          <p className="mt-3 text-sm text-slate-600">Cubrir una solicitud de anticipo no significa que el servicio tenga cierre definitivo.</p>
          {!account.paymentRequests.length && <p className="mt-3 text-sm text-slate-500">Sin solicitudes de anticipo registradas.</p>}
          <ul className="divide-y divide-slate-100">{account.paymentRequests.map(request => <li key={request.id} className="py-3 text-sm"><p className="font-medium">{request.folio} · {request.percentage}%</p><p className="mt-1 text-slate-600">{request.status === 'cancelled' ? 'Solicitud cancelada; revisar dinero conservado' : `Pendiente de la solicitud: ${fmt.currencyDecimal(request.balance)} ${request.currency}`}</p><p className="mt-1 text-xs text-slate-500">Recibido: {fmt.currencyDecimal(request.paidAmount)} · Sin aplicar: {fmt.currencyDecimal(request.unappliedAmount)} {request.currency}</p></li>)}</ul>
          <div className="mt-3 flex flex-wrap gap-2"><button className={button} disabled={refreshing} onClick={() => onNavigate('advances')}>Consultar anticipos</button><button className={button} disabled={refreshing} onClick={() => onNavigate('notes')}>Ver notas</button>{fiscal && <button className={button} disabled={refreshing} onClick={() => onNavigate('invoices')}>Ver facturas y pagos</button>}</div>
          <p className="mt-3 text-xs text-slate-500">Los documentos y los pagos conservan su propio estado. {fiscal ? 'Consulte los vencimientos registrados en cada documento; esta vista no calcula un plazo nuevo.' : 'Operaciones o Administración revisa facturas ordinarias, vencimientos y cobros CxC.'}</p>
        </section>
      </div>
    </>}
  </section>
}

function Metric({ label, value, detail }: { label: string; value: string; detail: string }) {
  return <div className="min-w-0 rounded-xl border border-slate-200 p-3"><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-2 break-words text-xl font-semibold tabular-nums text-divoc-ink">{value}</dd><p className="mt-1 text-xs text-slate-500">{detail}</p></div>
}
