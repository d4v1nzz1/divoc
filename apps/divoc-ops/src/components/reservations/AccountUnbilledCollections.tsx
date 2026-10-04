import { Link } from 'react-router-dom'
import { businessDateKey, formatBusinessDateTime, type ServiceCollectionView } from '@divoc/shared-types'
import { fmt } from '@/lib/format'

export default function AccountUnbilledCollections({ collections, busy, onReview }: {
  collections: ServiceCollectionView[] | undefined; busy: boolean; onReview: () => void
}) {
  if (!collections) return null
  return <section aria-label="Cierres pendientes de cobro sin factura emitida" className="space-y-3 rounded-xl border border-slate-200 p-4">
    <h3 className="font-semibold">Cierres pendientes de cobro sin factura emitida</h3>
    <p className="text-sm text-slate-600">Estos importes forman parte del saldo de la cuenta. Un borrador conserva el pendiente; la parte de una factura emitida se consulta en ese documento.</p>
    {!collections.length && <p className="text-sm text-slate-500">Sin saldos de cierre pendientes fuera de facturas emitidas.</p>}
    <ul className="divide-y divide-slate-100">{collections.map(row => <li key={row.serviceId} className="space-y-2 py-3 text-sm">
      <div className="flex flex-wrap justify-between gap-2"><p className="font-semibold">{row.folio}</p><p className="font-semibold tabular-nums">{fmt.currencyDecimal(row.total)} MXN</p></div>
      <p>{row.scheduledCollectionAt ? 'Vencimiento guardado: ' + formatBusinessDateTime(row.scheduledCollectionAt, 'es-MX', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Sin fecha de cobro registrada'}</p>
      <p className={row.collectionStatus === 'overdue' ? 'font-medium text-rose-700' : 'text-slate-600'}>{row.collectionStatus === 'overdue' ? 'Vencimiento rebasado' : row.collectionStatus === 'undated' ? 'Revisar condiciones del cierre; no se calcula un plazo nuevo.' : 'Cobro programado'}</p>
      {row.scheduledCollectionAt && !busy && <Link className="inline-block rounded-lg border px-3 py-2 font-semibold text-cyan-800" to={'/?calendarDate=' + encodeURIComponent(businessDateKey(row.scheduledCollectionAt)) + '#business-calendar'}>Ver fecha en calendario</Link>}
    </li>)}</ul>
    {!!collections.length && <button className="rounded-lg border px-3 py-2 text-sm font-semibold disabled:opacity-40" disabled={busy} onClick={onReview}>Revisar tramos y cierre</button>}
    <p className="text-xs text-slate-500">Fechas guardadas en horario de Ciudad Juárez. Consultar el calendario no registra un pago.</p>
  </section>
}
