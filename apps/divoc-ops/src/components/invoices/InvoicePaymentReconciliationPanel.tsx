import { useEffect, useState } from 'react'
import { confirmInvoiceReconciliationSchema, type ConfirmInvoiceReconciliation, type InvoiceReconciliationPreview } from '@divoc/shared-types'
import { api } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import { fmt } from '@/lib/format'

export default function InvoicePaymentReconciliationPanel({ invoiceId, onSaved, onCancel, onBusyChange }: {
  invoiceId: string; onSaved: () => void; onCancel: () => void; onBusyChange: (busy: boolean) => void
}) {
  const { user } = useAuth(), storageKey = `divoc-invoice-reconciliation-${user?.id}-${invoiceId}`
  const [pending, setPending] = useState<ConfirmInvoiceReconciliation | null>(() => {
    try { const p = confirmInvoiceReconciliationSchema.safeParse(JSON.parse(sessionStorage.getItem(storageKey) ?? 'null')); return p.success ? p.data : null } catch { return null }
  })
  const [idempotencyKey] = useState(() => pending?.idempotencyKey ?? crypto.randomUUID())
  const [reason, setReason] = useState(pending?.reason ?? '')
  const [preview, setPreview] = useState<InvoiceReconciliationPreview | null>(null)
  const [edits, setEdits] = useState<Record<string, string>>({})
  const [reviewed, setReviewed] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('')
  useEffect(() => { onBusyChange(busy); return () => onBusyChange(false) }, [busy, onBusyChange])
  async function review(custom = false) {
    setBusy(true); setError(''); setReviewed(false)
    try {
      const p = await api.invoices.previewReconciliation(invoiceId, custom && preview ? {
        receipts: preview.receipts.map(r => ({ applicationId: r.applicationId, allocations: r.lines.map(l => ({ passengerChargeId: l.passengerChargeId,
          amount: Number(edits[`${r.applicationId}-${l.passengerChargeId}`] ?? l.amount) })) })),
      } : {})
      setPreview(p); setEdits(Object.fromEntries(p.receipts.flatMap(r => r.lines.map(l => [`${r.applicationId}-${l.passengerChargeId}`, l.amount])))); setReviewed(true)
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  async function confirm() {
    if (!pending && (!reviewed || !preview)) return
    setBusy(true); setError('')
    try {
      const command = pending ?? confirmInvoiceReconciliationSchema.parse({ idempotencyKey, reason, previewHash: preview!.previewHash,
        receipts: preview!.receipts.map(r => ({ applicationId: r.applicationId, allocations: r.lines.map(l => ({ passengerChargeId: l.passengerChargeId, amount: Number(l.amount) })) })) })
      sessionStorage.setItem(storageKey, JSON.stringify(command)); setPending(command)
      try { await api.invoices.confirmReconciliation(invoiceId, command) }
      catch (e) {
        const status = (e as { status?: number }).status
        if (status && status >= 400 && status < 500 && status !== 409) { sessionStorage.removeItem(storageKey); setPending(null); setReviewed(false) }
        throw e
      }
      sessionStorage.removeItem(storageKey); setPending(null); onSaved()
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  const input = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm'
  return <section aria-label="Conciliación de abonos anteriores" className="mb-4 space-y-3 rounded-xl border border-amber-200 bg-white p-4">
    <h3 className="font-semibold">Asignar abonos ya recibidos</h3>
    <p className="text-sm">Se conservan los recibos y sus fechas. Esta revisión identifica qué cuentas cubrieron y no registra un ingreso nuevo.</p>
    <p className="text-sm text-amber-900">Los reportes por servicio y las comisiones de las fechas originales pueden cambiar al sustituir el reparto estimado. Revise todos los recibos antes de confirmar.</p>
    {pending && <p role="status">Hay una conciliación pendiente de verificar. Reintente con los mismos datos.</p>}
    {preview && <>
      <p className="text-sm">Por atribuir: {fmt.currencyDecimal(preview.amount)} · Saldo de la factura: {fmt.currencyDecimal(preview.invoiceBalance)}</p>
      <p className="text-sm">Propuesta por saldo disponible, desde el recibo más antiguo. Puede ajustar los destinos acordados.</p>
      {preview.receipts.map((r, i) => <fieldset key={r.applicationId} disabled={busy || !!pending} className="min-w-0 space-y-2 rounded-lg border p-3">
        <legend className="max-w-full break-words px-1 font-medium">Recibo {i + 1} · {fmt.currencyDecimal(r.amount)}</legend>
        <p className="break-words text-sm">{fmt.datetime(r.receivedAt)} · {r.reference ?? 'Sin referencia'}</p>
        <p className="text-xs">Estimación anterior por tramo: {r.previousEstimate.map(l => `${l.reservationFolio}: ${fmt.currencyDecimal(l.amount)}`).join(' · ')}</p>
        {r.lines.map(l => <div key={l.passengerChargeId} className="grid gap-2 rounded-lg bg-slate-50 p-3 md:grid-cols-2">
          <div className="min-w-0 break-words"><p>{l.itineraryFolio} · {l.reservationFolio}</p><p className="text-sm">{l.passengerName}</p>
            {reviewed && <p className="text-xs">Disponible antes de este recibo: {fmt.currencyDecimal(l.balance)} · Después: {fmt.currencyDecimal(l.remaining)}</p>}</div>
          <label>Recibo {i + 1}: aplicar a {l.reservationFolio} · {l.passengerName}<input className={input} type="number" min="0" step="0.01" value={edits[`${r.applicationId}-${l.passengerChargeId}`] ?? l.amount}
            onChange={e => { setEdits(old => ({ ...old, [`${r.applicationId}-${l.passengerChargeId}`]: e.target.value })); setReviewed(false) }} /></label>
        </div>)}
      </fieldset>)}
    </>}
    <label className="block">Motivo y respaldo de la conciliación<textarea className={input} minLength={10} maxLength={1000} disabled={busy || !!pending} value={reason} onChange={e => setReason(e.target.value)} placeholder="Indique el acuerdo o comprobante que respalda estos destinos." /></label>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <div className="flex flex-wrap gap-2">
      {!pending && <button disabled={busy} onClick={() => review(!!preview)} className="rounded-lg border px-3 py-2">{preview ? 'Revisar destinos ajustados' : 'Proponer conciliación'}</button>}
      {!pending && preview && <button disabled={busy} onClick={() => review()} className="rounded-lg border px-3 py-2">Restablecer proporcional</button>}
      {pending && error && <button disabled={busy} onClick={() => { setPending(null); setPreview(null); setReviewed(false); setError('Revise de nuevo. Se conserva la clave de conciliación.'); }} className="rounded-lg border px-3 py-2">Volver a revisar con la misma clave</button>}
      <button disabled={busy || (!pending && (!reviewed || reason.trim().length < 10))} onClick={confirm} className="rounded-lg bg-emerald-700 px-3 py-2 text-white disabled:opacity-50">{pending ? 'Verificar conciliación registrada' : 'Confirmar conciliación'}</button>
      <button disabled={busy} onClick={onCancel} className="rounded-lg border px-3 py-2">Cerrar</button>
    </div>
  </section>
}
