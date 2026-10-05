import { useEffect, useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { closeServiceInvoiceSchema, type CloseServiceInvoiceInput, type ItineraryView, type ServiceInvoicePreviewInput, type ServiceInvoiceView } from '@divoc/shared-types'
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'
import FinancialPanel from '@/components/ui/FinancialPanel'
const button = 'rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-divoc-navy disabled:opacity-40'
const primary = 'rounded-lg bg-divoc-navy px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40'
const status: Record<string, string> = { completed: 'Completado', cancelled: 'Cancelado', no_show: 'No show', merged: 'Fusionado', pending: 'Pendiente', confirmed: 'Confirmado', assigned: 'Asignado', in_progress: 'En curso' }
const globalLabels = { tolls: 'Casetas', floorFee: 'Derecho de piso', pets: 'Mascotas', additionalPurchases: 'Compras adicionales', discount: 'Descuento acordado' }

function QuotedGlobals({ invoice }: { invoice: ServiceInvoiceView }) {
  const diagnostic = invoice.quotedGlobalConcepts
  if (!invoice.quote || !diagnostic || (diagnostic.status === 'readable' && !diagnostic.items.length)) return null
  return <section aria-label="Conceptos globales cotizados" className="min-w-0 space-y-3 rounded-xl border border-slate-200 p-4 text-sm">
    <div className="break-words"><h3 className="font-semibold">Extras y descuento de la cotización</h3><p className="text-slate-500">Cotización aceptada {invoice.quote.folio} · {invoice.quote.currency}</p></div>
    {!!diagnostic.items.length && <>
      <p>Importes de referencia incluidos en la cotización; no son cargos nuevos de este corte.</p>
      <dl className="space-y-2">{diagnostic.items.map(item => <div key={item.code} className="flex flex-wrap justify-between gap-x-4 gap-y-1 rounded-lg bg-slate-50 p-3"><dt>{globalLabels[item.code]}</dt><dd className="font-semibold tabular-nums">{item.amount === null ? 'Importe por revisar' : `${item.code === 'discount' ? '−' : ''}${fmt.currencyDecimal(item.amount)} ${invoice.quote!.currency}`}</dd></div>)}</dl>
      <p className="text-slate-600">El guardado de su distribución por tramo aún no está disponible en este cierre.</p>
    </>}
    {diagnostic.status === 'unavailable' && <p className="text-slate-600">Esta cotización no conserva un desglose completo de conceptos globales. Consulte el documento aceptado para revisar lo acordado.</p>}
    {diagnostic.status === 'invalid' && <p className="text-amber-800">Hay importes ausentes, inválidos o que no coinciden en la cotización. Revise el documento aceptado antes de registrar nuevos cierres.</p>}
    {!!diagnostic.items.length && invoice.rows.some(row => row.closed) && <p className="text-slate-600">Esta consulta no acredita qué conceptos se aplicaron en cierres anteriores.</p>}
  </section>
}

function QuoteAllocation({ invoice }: { invoice: ServiceInvoiceView }) {
  const proposal = invoice.quoteAllocation
  if (!invoice.quote || !proposal) return null
  return <section aria-label="Propuesta de reparto cotizado" className="min-w-0 space-y-3 rounded-xl border border-slate-200 p-4 text-sm">
    <h3 className="font-semibold">Propuesta sobre la cotización aceptada</h3>
    {proposal.status === 'unavailable' ? <p className="text-slate-600">{proposal.reason}</p> : <>
      <p>Referencia de lo cotizado para todos sus tramos. No confirma importes a cobrar ni crea cargos.</p>
      <p>Distribución propuesta para extras generales. Un destino acordado o descuento condicionado requiere revisión antes de aplicar. Los cambios de alcance, horario o espera se revisan por separado.</p>
      <p className="font-semibold">Total cotizado distribuido: {fmt.currencyDecimal(proposal.plan.total)} {proposal.plan.currency}</p>
      <details><summary className="cursor-pointer font-semibold">Ver reparto por tramo</summary>
        <div className="mt-3 grid gap-3 md:grid-cols-2">{proposal.plan.rows.map(row => {
          const current = invoice.rows.find(item => item.id === row.id)
          const context = !current ? 'Sin tramo activo en esta vista' : current.closed ? 'Cierre ya registrado; no acredita aplicación del reparto' : current.cancel ? 'Por cancelar; conserva su referencia cotizada' : invoice.closeIds.includes(row.id) ? 'En este corte; sólo referencia cotizada' : 'Fuera de este corte'
          return <article key={row.id} className="min-w-0 space-y-2 rounded-lg bg-slate-50 p-3">
            <p className="font-semibold">Tramo cotizado {row.sequence}</p><p className="text-slate-500">{context}</p>
            <dl className="space-y-1">{([
              ['Tarifa', row.tariff], ['Espera cotizada', row.waiting], ...Object.entries(row.extras).map(([code, amount]) => [globalLabels[code as keyof typeof globalLabels], amount]),
              ['Servicio', row.service], ['Recargo horario', row.night], ['Descuento', row.discount], ['Base después del descuento', row.taxBase], ['IVA', row.vat], ['Total cotizado del tramo', row.total],
            ]).map(([label, amount]) => <div key={label} className="flex flex-wrap justify-between gap-x-3 gap-y-1"><dt>{label}</dt><dd className="font-medium tabular-nums">{label === 'Descuento' ? '−' : ''}{fmt.currencyDecimal(amount!)} {proposal.plan.currency}</dd></div>)}</dl>
          </article>
        })}</div>
      </details>
      <p className="text-slate-600">Propuesta de consulta; todavía no permite guardar el reparto.</p>
    </>}
  </section>
}

export function ServiceInvoiceModal({ itinerary, onClose, onChanged, documents, onGoToBilling, externalBusy, embedded = false, onBusyChange }: {
  itinerary: ItineraryView; onClose: () => void; onChanged: () => Promise<void>; documents?: ReactNode; onGoToBilling?: () => void; externalBusy: boolean; embedded?: boolean; onBusyChange?: (busy: boolean) => void
}) {
  const client = useQueryClient()
  const [step, setStep] = useState(1)
  const [mode, setMode] = useState<ServiceInvoicePreviewInput['mode']>('partial')
  const [throughReservationId, setThrough] = useState(itinerary.segments.filter(row => row.status === 'completed').at(-1)?.id)
  const [tipPercent, setTip] = useState<ServiceInvoicePreviewInput['tipPercent']>(0)
  const [reason, setReason] = useState('')
  const [confirmDirectPayment, setConfirmDirect] = useState(false)
  const [review, setReview] = useState<ServiceInvoiceView | null>(null)
  const [pending, setPending] = useState<CloseServiceInvoiceInput | null>(null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const locked = saving || !!pending
  useEffect(() => { onBusyChange?.(locked); return () => onBusyChange?.(false) }, [locked, onBusyChange])
  const busy = locked || externalBusy
  const input = { mode, throughReservationId, tipPercent }
  const query = useQuery({ queryKey: ['service-invoice', itinerary.id, input],
    queryFn: () => api.reservations.previewServiceInvoice(itinerary.id, input), retry: false,
    refetchOnWindowFocus: step < 3 && !busy, refetchInterval: step === 3 || busy || saved ? false : 30000,
  })
  // Review is immutable. Realtime invalidations may refresh the cache but cannot
  // substitute a different version for the one the operator is confirming.
  const invoice = review ?? query.data?.invoice
  const available = !!invoice && (review !== null || (!query.isFetching && !query.error))
  const canProceed = available && !!invoice?.quote && !invoice.blocks.length && invoice.totals.newCharges != null && !busy
  function changeInput(change: () => void) { change(); setStep(1); setReview(null); setConfirmDirect(false); setError(''); setNotice('') }
  async function refresh() {
    setError('')
    const result = await query.refetch()
    if (result.error) throw result.error
    await client.invalidateQueries({ queryKey: ['service-invoice-card', itinerary.id] }, { throwOnError: true })
    await onChanged()
  }
  async function refreshSaved() {
    setSaving(true)
    try { await refresh(); setSaved(false); setStep(1) }
    catch (e) { setError('El cierre ya se guardó. No lo registre otra vez. ' + (e as Error).message) }
    finally { setSaving(false) }
  }
  async function submit(command?: CloseServiceInvoiceInput) {
    if (saving || externalBusy || !review) return
    const parsed = closeServiceInvoiceSchema.safeParse(command ?? { ...input, reason, confirmDirectPayment, requestId: crypto.randomUUID(), expectedVersion: review.version })
    if (!parsed.success) { setError('Revise el motivo y la confirmación de cobro.'); return }
    setPending(parsed.data); setSaving(true); setError('')
    try {
      await api.reservations.closeServiceInvoice(itinerary.id, parsed.data)
    } catch (failure) {
      const code = (failure as { status?: number }).status
      if (code && code >= 400 && code < 500 && code !== 408) {
        setPending(null); setReview(null); setStep(1); setConfirmDirect(false)
        setError((failure as Error).message + ' Revise de nuevo los tres pasos antes de confirmar.')
        await query.refetch()
      } else {
        // Retain every field, including requestId and expectedVersion, for replay.
        setError('No pudimos confirmar el resultado. Reintente el mismo cierre para consultar o completar esa operación.')
      }
      setSaving(false); return
    }
    setPending(null); setReview(null); setSaved(true); setConfirmDirect(false)
    setNotice('Cierre registrado. Consulte las notas, facturas y pagos de la cuenta para continuar.')
    try { await refresh(); setSaved(false); setStep(1) }
    catch (e) { setError('El cierre ya se guardó. No lo registre otra vez. ' + (e as Error).message) }
    finally { setSaving(false) }
  }
  return <FinancialPanel embedded={embedded} title="Cierre del servicio" size="full" onClose={() => { if (!busy) onClose() }}>
    <div className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="font-semibold">{itinerary.folio} · {itinerary.customer.company ?? itinerary.customer.name}</p><p className="mt-1 text-sm text-slate-500">Revise lo realizado, los importes y los efectos antes de registrar el cierre.</p></div>
        <button className={button} disabled={busy || query.isFetching} onClick={() => { setReview(null); setStep(1); setConfirmDirect(false); void (saved ? refreshSaved() : query.refetch()) }}>Actualizar cierre</button>
      </div>
      {notice && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
      {saving && <p role="status">Registrando o verificando cierre…</p>}
      {(error || (!review && query.error)) && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error || (query.error as Error).message}</p>}
      {pending && !saving && <button className={primary} onClick={() => void submit(pending)}>Reintentar el mismo cierre</button>}
      {saved && <button className={button} disabled={saving} onClick={() => void refreshSaved()}>Actualizar cuenta guardada</button>}
      {!saved && <>
        <ol aria-label="Pasos del cierre" className="grid grid-cols-3 gap-2 text-sm">
          {['Realizado', 'Importes', 'Confirmar'].map((label, i) => <li key={label} aria-current={step === i + 1 ? 'step' : undefined} className={'min-w-0 break-words rounded-xl border p-3 ' + (step === i + 1 ? 'border-divoc-navy bg-slate-100 font-semibold' : 'border-slate-200 text-slate-500')}>{i + 1}. {label}</li>)}
        </ol>
        {!review && query.isFetching && <p role="status">Consultando vista previa del cierre…</p>}
        {available && invoice && <>
          {!invoice.quote && <p role="status" className="rounded-xl bg-slate-50 p-4 text-sm">Sin cotización vinculada. Puede consultar los cierres registrados; esta vista no permite registrar uno nuevo.</p>}
          {!!invoice.blocks.length && invoice.quote && <div role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900"><p className="font-semibold">Antes de continuar</p><ul className="mt-2 list-disc pl-5">{invoice.blocks.map(block => <li key={block}>{block}</li>)}</ul></div>}
          {invoice.quote && invoice.totals.newCharges == null && <p role="alert">Actualice la cuenta para consultar el importe de nuevos cierres.</p>}
          {step === 1 && <section aria-label="Lo realizado" className="space-y-4">
            <QuotedGlobals invoice={invoice} />
            <QuoteAllocation invoice={invoice} />
            {invoice.quote && <fieldset disabled={busy} className="flex flex-wrap gap-4 rounded-xl bg-slate-50 p-4">
              <label className="text-sm">Acción<select aria-label="Acción de cierre" value={mode} onChange={e => changeInput(() => setMode(e.target.value as typeof mode))} className="mt-1 block max-w-full rounded-lg border p-2"><option value="partial">Cerrar tramos realizados</option><option value="early">Terminar servicio anticipadamente</option></select></label>
              <label className="text-sm">Corte hasta<select aria-label="Corte hasta" value={throughReservationId ?? ''} onChange={e => changeInput(() => setThrough(e.target.value || undefined))} className="mt-1 block rounded-lg border p-2">{!throughReservationId && <option value="">Sin tramos finalizados</option>}{itinerary.segments.filter(row => row.status === 'completed').map(row => <option key={row.id} value={row.id}>Tramo {row.sequence} · {row.folio}</option>)}</select></label>
            </fieldset>}
            <p className="text-sm">{invoice.closeIds.length} nuevos cierres · {invoice.cancelIds.length} tramos por cancelar</p>
            <div className="grid gap-3 md:grid-cols-2">{invoice.rows.map(row => <article key={row.id} className={'rounded-xl border p-4 text-sm ' + (row.cancel ? 'border-amber-300 bg-amber-50' : 'border-slate-200')}><p className="font-semibold">Tramo {row.sequence} · {row.folio}</p><p>{row.pickup} → {row.dropoff}</p><p className="mt-2">{row.cancel ? 'Se cancelará' : row.closed ? 'Cierre ya registrado' : invoice.closeIds.includes(row.id) ? 'Se registrará el cierre' : status[row.status] ?? row.status}</p>{row.block && <p className="text-red-700">{row.block}</p>}</article>)}</div>
            {invoice.quote && <button className={primary} disabled={!canProceed} onClick={() => setStep(2)}>Continuar a importes</button>}
          </section>}
          {step === 2 && <section aria-label="Importes del cierre" className="space-y-4">
            <label className="block text-sm">Propina en nuevos cierres<select aria-label="Propina en nuevos cierres" disabled={busy} value={tipPercent} onChange={e => { setTip(Number(e.target.value) as typeof tipPercent); setConfirmDirect(false); setError('') }} className="ml-2 rounded-lg border p-2">{[0, 10, 15, 20].map(value => <option key={value} value={value}>{value}%</option>)}</select></label>
            <p className="text-xs text-slate-500">Se conserva la regla vigente del contrato. Los cierres existentes mantienen sus importes.</p>
            <div className="grid grid-cols-2 gap-3">{[['Nuevos cargos a registrar', invoice.totals.newCharges], ['Acumulado hasta este corte', invoice.totals.selected], ['Ya cerrado en la cuenta', invoice.totals.closed], ['Saldo de cierres existentes', invoice.totals.outstanding]].map(([label, amount]) => <div key={label} className="rounded-xl border p-3"><p className="text-xs text-slate-500">{label} · MXN</p><p className="text-xl font-bold">{amount == null ? 'No disponible' : fmt.currencyDecimal(amount)}</p></div>)}</div>
            <p className="text-sm text-slate-600">El acumulado incluye cierres anteriores. El saldo existente todavía no incorpora los cargos de esta propuesta.</p>
            <details><summary className="cursor-pointer font-semibold">Ver desglose por tramo y documentos</summary>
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

            </details>
            <div className="flex flex-wrap gap-2"><button className={button} disabled={busy} onClick={() => setStep(1)}>Volver a lo realizado</button><button className={primary} disabled={!canProceed} onClick={() => { setReview(invoice); setStep(3); setConfirmDirect(false) }}>Revisar efectos</button></div>
          </section>}
          {step === 3 && <section aria-label="Efectos y confirmación" className="space-y-4">
            <p className="text-lg font-semibold">Nuevos cargos: {fmt.currencyDecimal(invoice.totals.newCharges!)} MXN</p>
            <div className="space-y-2">{invoice.rows.filter(row => invoice.closeIds.includes(row.id)).map(row => <p key={row.id} className="rounded-lg border p-3 text-sm">{row.folio} · {row.total == null ? 'No disponible' : fmt.currencyDecimal(row.total)} MXN · {({ cash: 'Efectivo', card: 'Tarjeta', card_zettle: 'Tarjeta / Zettle', transfer: 'Transferencia', credit: 'Crédito', check: 'Cheque' } as Record<string, string>)[row.paymentMethod ?? ''] ?? row.paymentMethod ?? 'Sin forma de pago registrada'}</p>)}</div>
            <ul className="list-disc space-y-2 pl-5 text-sm">
              <li>{invoice.closeIds.length === 1 ? 'Se registrará 1 cierre' : `Se registrarán ${invoice.closeIds.length} cierres`}: {invoice.rows.filter(row => invoice.closeIds.includes(row.id)).map(row => row.folio).join(', ') || 'ninguno'}.</li>
              <li>{invoice.cancelIds.length ? 'Se cancelarán los tramos: ' + invoice.rows.filter(row => row.cancel).map(row => row.folio).join(', ') + '. Sus solicitudes de anticipo se cancelan y el dinero recibido se conserva para conciliación.' : 'Los tramos posteriores conservan su programación.'}</li>
              <li>{Number(invoice.directPaymentTotal) > 0 ? 'Se registrará el cobro directo confirmado de ' + fmt.currencyDecimal(invoice.directPaymentTotal) + ' MXN.' : 'Este cierre no registra un cobro directo.'}</li>
              <li>Los anticipos disponibles del tramo se aplican conforme a las reglas vigentes; no se registra una nueva recepción por esa aplicación.</li>
              <li>Las notas, los CFDI y la entrega de propinas se gestionan por separado.</li>
            </ul>
            <p className="text-sm">Anticipos sin aplicar en la cuenta: {fmt.currencyDecimal(invoice.totals.unappliedAdvances)}. Consulte su aplicación después de guardar.</p>
            <label className="block text-sm font-medium">Motivo del corte<textarea aria-label="Motivo del corte" disabled={busy} value={reason} onChange={e => setReason(e.target.value)} maxLength={1000} rows={2} className="mt-1 w-full rounded-lg border p-2" /></label>
            {Number(invoice.directPaymentTotal) > 0 && <label className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm"><input aria-label="Confirmo el cobro directo recibido" type="checkbox" disabled={busy} checked={confirmDirectPayment} onChange={e => setConfirmDirect(e.target.checked)} /><span>Confirmo que se recibió {fmt.currencyDecimal(invoice.directPaymentTotal)} MXN por las formas de pago revisadas. El cierre registrará ese pago.</span></label>}
            {!pending && <div className="flex flex-wrap gap-2"><button className={button} disabled={busy} onClick={() => { setReview(null); setStep(2); setConfirmDirect(false) }}>Volver a importes</button><button className={primary} disabled={busy || reason.trim().length < 3 || (Number(invoice.directPaymentTotal) > 0 && !confirmDirectPayment)} onClick={() => void submit()}>{saving ? 'Registrando…' : 'Confirmar cierre'}</button></div>}
          </section>}
          {!invoice.quote && <details><summary className="cursor-pointer font-semibold">Consultar cierres y documentos registrados</summary>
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

          </details>}
          {documents}
        </>}
      </>}
      {onGoToBilling && <button className={button} disabled={busy} onClick={() => { onClose(); onGoToBilling() }}>Abrir Facturación</button>}
    </div>
  </FinancialPanel>
}
