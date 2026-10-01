import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ReceiptText, ArrowUpRight, RefreshCw } from 'lucide-react'
import { closeServiceInvoiceSchema, type ItineraryView, type ServiceInvoicePreviewInput } from '@divoc/shared-types'
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'
import Modal from '@/components/ui/Modal'

const button = 'rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-divoc-navy disabled:opacity-40'
const primary = 'rounded-lg bg-divoc-navy px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40'
const status: Record<string, string> = { completed: 'Completado', cancelled: 'Cancelado', no_show: 'No show', merged: 'Fusionado', pending: 'Pendiente', confirmed: 'Confirmado', assigned: 'Asignado', in_progress: 'En curso' }

export default function ServiceInvoiceCard({ itinerary, onChanged, documents, onGoToBilling, externalBusy = false }: {
  itinerary: ItineraryView
  onChanged: () => Promise<void>
  documents?: ReactNode
  onGoToBilling?: () => void
  externalBusy?: boolean
}) {
  const [open, setOpen] = useState(false)
  const completed = itinerary.segments.filter(row => row.status === 'completed')
  const required = itinerary.segments.filter(row => !['cancelled', 'no_show', 'merged'].includes(row.status)).length
  const query = useQuery({
    queryKey: ['service-invoice-card', itinerary.id, itinerary.closedSegmentCount, itinerary.nextPendingSegment?.id],
    queryFn: () => api.reservations.previewServiceInvoice(itinerary.id, { mode: 'partial', tipPercent: 0 }),
    placeholderData: previous => previous,
    enabled: !itinerary.mergedInto && (itinerary.quote?.status === 'accepted' || itinerary.designStatus === 'confirmed'),
    retry: false, refetchInterval: open ? false : 30000,
  })
  const account = query.data?.invoice
  if (!account?.quote) return query.isError ? <p role="alert" className="text-sm text-red-600">No se pudo consultar INVOICE. <button className="underline" onClick={() => void query.refetch()}>Reintentar</button></p> : null
  return <>
    <button type="button" onClick={() => setOpen(true)} className="w-full rounded-2xl border border-cyan-200 bg-cyan-50/50 p-5 text-left transition hover:bg-cyan-50">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3"><ReceiptText className="h-6 w-6 text-cyan-700" /><div><p className="text-base font-bold text-divoc-ink">INVOICE</p><p className="text-xs text-slate-500">Cuenta del servicio · {account.quote.folio}</p></div></div>
        <ArrowUpRight className="h-5 w-5 text-cyan-700" />
      </div>
      <p className="mt-3 text-sm text-slate-600">{account.terminatedEarly ? 'Servicio terminado anticipadamente · ' : ''}{completed.length} realizados · {itinerary.segments.filter(row => row.status === 'cancelled').length} cancelados · {itinerary.closedSegmentCount}/{required} cierres requeridos</p>
      <div className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <div><p className="text-xs text-slate-500">Cotizado original</p><strong>{fmt.currencyDecimal(account.quote.total)}</strong></div>
        <div><p className="text-xs text-slate-500">Importe cerrado</p><strong>{fmt.currencyDecimal(account.totals.closed)}</strong></div>
        <div><p className="text-xs text-slate-500">Pagos aplicados</p><strong>{fmt.currencyDecimal(account.totals.paid)}</strong></div>
        <div><p className="text-xs text-slate-500">Saldo cerrado pendiente</p><strong>{fmt.currencyDecimal(account.totals.outstanding)}</strong></div>
      </div>
    </button>
    {open && createPortal(<ServiceInvoiceModal itinerary={itinerary} documents={documents} onGoToBilling={onGoToBilling} externalBusy={externalBusy}
      onClose={() => setOpen(false)} onChanged={async () => { await onChanged(); await query.refetch() }} />, document.body)}
  </>
}

function ServiceInvoiceModal({ itinerary, onClose, onChanged, documents, onGoToBilling, externalBusy }: {
  itinerary: ItineraryView; onClose: () => void; onChanged: () => Promise<void>; documents?: ReactNode; onGoToBilling?: () => void; externalBusy: boolean
}) {
  const client = useQueryClient()
  const [mode, setMode] = useState<ServiceInvoicePreviewInput['mode']>('partial')
  const [throughReservationId, setThrough] = useState(itinerary.segments.filter(row => row.status === 'completed').at(-1)?.id)
  const [tipPercent, setTip] = useState<ServiceInvoicePreviewInput['tipPercent']>(0)
  const [reason, setReason] = useState('')
  const [confirmDirectPayment, setConfirmDirect] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [requestId, setRequestId] = useState(() => crypto.randomUUID())
  const [saving, setBusy] = useState(false)
  const busy = saving || externalBusy
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const input = { mode, throughReservationId, tipPercent }
  const query = useQuery({
    queryKey: ['service-invoice', itinerary.id, input],
    queryFn: () => api.reservations.previewServiceInvoice(itinerary.id, input),
    retry: false, refetchOnWindowFocus: !confirming && !busy, refetchInterval: confirming || busy ? false : 30000,
  })
  const invoice = query.data?.invoice
  useEffect(() => { setConfirming(false); setConfirmDirect(false); setError(''); setRequestId(crypto.randomUUID()) }, [mode, throughReservationId, tipPercent])
  async function submit() {
    if (!invoice) return
    const parsed = closeServiceInvoiceSchema.safeParse({ ...input, reason, confirmDirectPayment, requestId, expectedVersion: invoice.version })
    if (!parsed.success) { setError('Capture un motivo de al menos tres caracteres.'); return }
    setBusy(true); setError('')
    try {
      await api.reservations.closeServiceInvoice(itinerary.id, parsed.data)
      setNotice(mode === 'early' ? 'Servicio terminado anticipadamente. Se conservaron los tramos realizados y se cancelaron los posteriores.' : 'Cierre registrado. Los siguientes tramos conservan su programación.')
      setConfirming(false); setConfirmDirect(false); setRequestId(crypto.randomUUID())
      await client.invalidateQueries({ queryKey: ['service-invoice-card', itinerary.id] })
      await client.invalidateQueries({ queryKey: ['service-invoice', itinerary.id] })
      await onChanged()
    } catch (failure) {
      setError((failure as Error).message)
      setConfirming(false); setConfirmDirect(false)
      await query.refetch()
    } finally { setBusy(false) }
  }
  return <Modal title="INVOICE · Cuenta del servicio" size="full" onClose={() => { if (!busy) onClose() }}>
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="font-semibold text-divoc-ink">{itinerary.folio} · {itinerary.customer.company ?? itinerary.customer.name}</p>
          <p className="mt-1 text-sm text-slate-500">La cuenta conserva la cotización aceptada. Cierre, Nota, Factura y Pago tienen su propio estado.</p></div>
        <button className={button} disabled={busy || query.isFetching} onClick={() => { setConfirming(false); setConfirmDirect(false); void query.refetch() }}><RefreshCw className="mr-1 inline h-4 w-4" />Actualizar</button>
      </div>
      {notice && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
      {(error || query.error) && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error || (query.error as Error).message}</p>}
      <fieldset disabled={busy || confirming} className="flex flex-wrap items-end gap-4 rounded-xl bg-slate-50 p-4 disabled:opacity-60">
        <label className="text-sm font-medium">Acción<select aria-label="Acción de cierre" value={mode} onChange={e => setMode(e.target.value as typeof mode)} className="mt-1 block rounded-lg border border-slate-200 bg-white p-2">
          <option value="partial">Cerrar tramos realizados</option><option value="early">Terminar servicio anticipadamente</option>
        </select></label>
        <label className="text-sm font-medium">Corte hasta<select aria-label="Corte hasta" value={throughReservationId ?? ''} onChange={e => setThrough(e.target.value || undefined)} className="mt-1 block rounded-lg border border-slate-200 bg-white p-2">
          {!throughReservationId && <option value="">Sin tramos finalizados</option>}
          {itinerary.segments.filter(row => row.status === 'completed').map(row => <option key={row.id} value={row.id}>Tramo {row.sequence} · {row.folio}</option>)}
        </select></label>
        <label className="text-sm font-medium">Propina en nuevos cierres<select aria-label="Propina en nuevos cierres" value={tipPercent} onChange={e => setTip(Number(e.target.value) as typeof tipPercent)} className="mt-1 block rounded-lg border border-slate-200 bg-white p-2">
          {[0, 10, 15, 20].map(value => <option key={value} value={value}>{value}%</option>)}
        </select></label>
        <p className="max-w-sm text-xs text-slate-500">Se aplica donde el contrato admite propina. Los cierres existentes conservan sus importes.</p>
      </fieldset>
      {query.isFetching && <p role="status" className="text-sm text-slate-500">Actualizando cuenta…</p>}
      {invoice && <>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
          {[
            ['Cotizado original', invoice.quote?.total ?? '0'], ['Total de este corte', invoice.totals.selected],
            ['WT incluido en el corte', invoice.totals.waiting], ['Importe ya cerrado', invoice.totals.closed],
            ['Pagos aplicados', invoice.totals.paid], ['Saldo cerrado pendiente', invoice.totals.outstanding],
          ].map(([label, amount]) => <div key={label} className="rounded-xl border border-slate-200 p-3"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-lg font-bold text-divoc-ink">{fmt.currencyDecimal(amount)}</p></div>)}
        </div>
        {Number(invoice.totals.unappliedAdvances) > 0 && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Anticipos sin aplicar: <strong>{fmt.currencyDecimal(invoice.totals.unappliedAdvances)}</strong>. Los anticipos del tramo se aplican al cerrar; los de tramos cancelados se conservan para conciliación en Facturación.</p>}
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full min-w-[1250px] text-sm"><thead className="bg-slate-50 text-left text-xs uppercase text-slate-500"><tr>
            {['Tramo / Folio', 'Fecha', 'Operación', 'Cotizado base', 'Waiting Time', 'Total', 'Cierre financiero', 'Nota', 'Factura', 'Pago'].map(label => <th className="px-3 py-3" key={label}>{label}</th>)}
          </tr></thead><tbody>{invoice.rows.map(row => <tr key={row.id} className={row.cancel ? 'border-t border-slate-100 bg-amber-50' : row.selected ? 'border-t border-slate-100 bg-cyan-50/30' : 'border-t border-slate-100'}>
            <td className="max-w-xs px-3 py-3"><p className="font-semibold">Tramo {row.sequence}</p><p className="text-xs text-slate-500">{row.folio}</p>
              <details className="mt-1 text-xs text-slate-500"><summary className="cursor-pointer">Desglose</summary><p className="mt-2">{row.pickup} → {row.dropoff}</p>
                <p>Ajustes: {fmt.currencyDecimal(row.adjustment)} · Propina: {fmt.currencyDecimal(row.tip)}</p>
                <p>Servicio: {fmt.currencyDecimal(row.serviceAmount)} · Nocturno: {fmt.currencyDecimal(row.nightAmount)} · IVA: {fmt.currencyDecimal(row.vat)}</p>
                {row.block && <p className="text-red-600">{row.block}</p>}
              </details></td>
            <td className="px-3 py-3 text-xs">{fmt.datetime(row.scheduledAt)}</td>
            <td className="px-3 py-3">{row.cancel ? 'Se cancelará' : status[row.status] ?? row.status}</td>
            <td className="px-3 py-3 tabular-nums">{row.quoted === null ? '—' : fmt.currencyDecimal(row.quoted)}</td>
            <td className="px-3 py-3 tabular-nums">{row.waiting === null ? '—' : fmt.currencyDecimal(row.waiting)}</td>
            <td className="px-3 py-3 font-semibold tabular-nums">{row.total === null ? '—' : fmt.currencyDecimal(row.total)}</td>
            <td className="px-3 py-3">{row.closed ? 'Cerrado' : row.cancel || ['cancelled', 'no_show', 'merged'].includes(row.status) ? 'No aplica' : row.selected && row.status === 'completed' ? 'Por confirmar' : 'No disponible'}</td>
            <td className="px-3 py-3">{row.note}</td><td className="px-3 py-3">{row.invoice}</td>
            <td className="px-3 py-3 text-xs">{row.closed ? Number(row.outstanding) === 0 ? 'Liquidado' : Number(row.paid) > 0 ? 'Parcial · ' + fmt.currencyDecimal(row.paid) : 'Pendiente' : 'No aplica'}{row.paymentMethod && <p className="mt-1 text-slate-400">{({ cash: 'Efectivo', card: 'Tarjeta', transfer: 'Transferencia', credit: 'Crédito' } as Record<string, string>)[row.paymentMethod] ?? row.paymentMethod}</p>}</td>
          </tr>)}</tbody></table>
        </div>
        <div className="rounded-xl border border-slate-200 p-4">
          <p className="font-semibold text-divoc-ink">{invoice.closeIds.length} nuevos cierres · {invoice.cancelIds.length} tramos por cancelar</p>
          {invoice.blocks.length > 0 && <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-amber-800">{invoice.blocks.map(block => <li key={block}>{block}</li>)}</ul>}
          <label className="mt-3 block text-sm font-medium">Motivo del corte<textarea aria-label="Motivo del corte" disabled={busy || confirming} value={reason} onChange={e => { setReason(e.target.value); setRequestId(crypto.randomUUID()) }} maxLength={1000} rows={2} className="mt-1 w-full rounded-lg border border-slate-200 p-2" placeholder={mode === 'early' ? 'El cliente ya no requiere los siguientes tramos…' : 'Corte financiero de los tramos realizados…'} /></label>
          {Number(invoice.directPaymentTotal) > 0 && <label className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            <input type="checkbox" className="mt-1" disabled={busy || confirming} checked={confirmDirectPayment} onChange={e => { setConfirmDirect(e.target.checked); setRequestId(crypto.randomUUID()) }} />
            Confirmo que se recibió el cobro directo de {fmt.currencyDecimal(invoice.directPaymentTotal)} por las formas de pago mostradas. Este cierre registrará ese pago.
          </label>}
          {confirming && <p role="alert" className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Al confirmar se registrarán {invoice.closeIds.length} cierres{mode === 'early' ? ' y se cancelarán los tramos ' + invoice.rows.filter(row => row.cancel).map(row => row.sequence).join(', ') : ''}. Total del corte: <strong>{fmt.currencyDecimal(invoice.totals.selected)}</strong>. Motivo: {reason}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            {confirming ? <><button className={primary} disabled={busy || query.isFetching} onClick={() => void submit()}>{busy ? 'Registrando…' : 'Confirmar cierre'}</button><button className={button} disabled={busy} onClick={() => setConfirming(false)}>Volver a revisar</button></>
              : <button className={primary} disabled={busy || query.isFetching || !!query.error || invoice.blocks.length > 0 || reason.trim().length < 3 || (Number(invoice.directPaymentTotal) > 0 && !confirmDirectPayment)} onClick={() => setConfirming(true)}>{mode === 'early' ? 'Revisar terminación anticipada' : 'Revisar cierre de tramos'}</button>}
            {onGoToBilling && <button className={button} disabled={busy} onClick={() => { onClose(); onGoToBilling() }}>Abrir Facturación</button>}
          </div>
        </div>
        {documents}
      </>}
    </div>
  </Modal>
}
