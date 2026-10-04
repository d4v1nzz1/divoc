import { useEffect, useState } from 'react'
import { businessDateKey, businessDayRange, recordInvoicePaymentSchema, type InvoicePaymentAllocationPreview, type RecordInvoicePaymentPayload } from '@divoc/shared-types'
import { api } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import { fmt } from '@/lib/format'

export default function InvoicePaymentAllocationPanel({ invoiceId, balance, onSaved, onCancel, onBusyChange }: {
  invoiceId: string; balance: number; onSaved: () => void; onCancel: () => void; onBusyChange: (busy: boolean) => void
}) {
  const { user } = useAuth()
  const storageKey = `divoc-invoice-payment-${user?.id}-${invoiceId}`
  const [pending, setPending] = useState<RecordInvoicePaymentPayload | null>(() => {
    try { const parsed = recordInvoicePaymentSchema.safeParse(JSON.parse(sessionStorage.getItem(storageKey) ?? 'null')); return parsed.success ? parsed.data : null } catch { return null }
  })
  const [idempotencyKey] = useState(() => pending?.idempotencyKey ?? crypto.randomUUID())
  const [amount, setAmount] = useState(pending ? String(pending.amount) : balance.toFixed(2))
  const [method, setMethod] = useState<RecordInvoicePaymentPayload['method']>(pending?.method ?? 'transfer')
  const [date, setDate] = useState(businessDateKey(pending?.receivedAt ?? new Date()))
  const [reference, setReference] = useState(pending?.reference ?? '')
  const [notes, setNotes] = useState(pending?.notes ?? '')
  const [preview, setPreview] = useState<InvoicePaymentAllocationPreview | null>(null)
  const [edits, setEdits] = useState<Record<string, string>>({})
  const [reviewed, setReviewed] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('')
  useEffect(() => { onBusyChange(busy); return () => onBusyChange(false) }, [busy, onBusyChange])
  async function review(custom = false) {
    setBusy(true); setError(''); setReviewed(false)
    try {
      const result = await api.invoices.previewPayment(invoiceId, { amount: Number(amount), ...(custom && preview ? {
        allocations: preview.lines.map(l => ({ passengerChargeId: l.passengerChargeId, amount: Number(edits[l.passengerChargeId] ?? l.amount) })),
      } : {}) })
      setPreview(result); setEdits(Object.fromEntries(result.lines.map(l => [l.passengerChargeId, l.amount]))); setReviewed(true)
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  async function confirm() {
    if (!pending && (!reviewed || !preview)) return
    setBusy(true); setError('')
    try {
      const command = pending ?? recordInvoicePaymentSchema.parse({ idempotencyKey, amount: Number(amount), method,
        receivedAt: businessDayRange(date).from.toISOString(), reference: reference.trim() || undefined, notes: notes.trim() || undefined,
        allocationReview: { previewHash: preview!.previewHash, allocations: preview!.lines.map(l => ({ passengerChargeId: l.passengerChargeId, amount: Number(l.amount) })) } })
      sessionStorage.setItem(storageKey, JSON.stringify(command)); setPending(command)
      try { await api.invoices.recordPayment(invoiceId, command) }
      catch (e) {
        const status = (e as { status?: number }).status
        // A 409 can mean the first request succeeded but another change followed.
        // Keep the exact command for a safe retry; allow a fresh review explicitly.
        if (status && status >= 400 && status < 500 && status !== 409) { sessionStorage.removeItem(storageKey); setPending(null); setReviewed(false) }
        throw e
      }
      sessionStorage.removeItem(storageKey); setPending(null); onSaved()
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  const input = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm'
  if (balance <= 0 && !pending) return <p role="status" className="mb-3 rounded-lg bg-emerald-50 p-3 text-sm">La factura está liquidada. Consulte los pagos y sus destinos registrados.</p>
  return <section aria-label="Reparto del abono" className="mb-4 space-y-3 rounded-xl border border-emerald-200 p-4">
    <h3 className="font-semibold">Revisar reparto del abono</h3>
    {pending && <p role="status">Hay un pago pendiente de verificar. Reintente con los mismos datos para evitar duplicarlo.</p>}
    <fieldset disabled={busy || !!pending} className="grid gap-3 md:grid-cols-2">
      <label>Importe recibido<input type="number" step="0.01" min="0.01" max={balance} className={input} value={amount} onChange={e => { setAmount(e.target.value); setPreview(null); setReviewed(false) }} /></label>
      <label>Forma de pago<select className={input} value={method} onChange={e => setMethod(e.target.value as typeof method)}><option value="transfer">Transferencia</option><option value="cash">Efectivo</option><option value="card_zettle">Tarjeta</option></select></label>
      <label>Fecha recibida<input type="date" className={input} value={date} onChange={e => setDate(e.target.value)} /></label>
      <label>Referencia<input className={input} maxLength={200} value={reference} onChange={e => setReference(e.target.value)} /></label>
      <label className="md:col-span-2">Notas<textarea className={input} maxLength={1000} value={notes} onChange={e => setNotes(e.target.value)} /></label>
    </fieldset>
    {preview && <div className="space-y-3">
      <p className="text-sm">Propuesta proporcional al saldo. Puede ajustar los importes y revisar de nuevo antes de guardar.</p>
      {preview.lines.map(l => <div key={l.passengerChargeId} className="grid gap-2 rounded-lg bg-slate-50 p-3 md:grid-cols-2">
        <div className="min-w-0 break-words"><p>{l.itineraryFolio} · {l.reservationFolio}</p><p className="text-sm">{l.passengerName}</p><p className="text-xs">Saldo: {fmt.currencyDecimal(l.balance)}{reviewed ? ` · Después: ${fmt.currencyDecimal(l.remaining)}` : ''}</p></div>
        <label>Aplicar a {l.reservationFolio}<input className={input} type="number" step="0.01" min="0" max={l.balance} disabled={busy || !!pending} value={edits[l.passengerChargeId] ?? l.amount} onChange={e => { setEdits(old => ({ ...old, [l.passengerChargeId]: e.target.value })); setReviewed(false) }} /></label>
      </div>)}
      <p className="text-sm">Total a aplicar: {fmt.currencyDecimal(preview.amount)} · El recibo y el reparto se guardan juntos.</p>
    </div>}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <div className="flex flex-wrap gap-2">
      {!pending && <button disabled={busy} onClick={() => review(!!preview)} className="rounded-lg border px-3 py-2">{preview ? 'Revisar ajustes' : 'Proponer reparto'}</button>}
      {!pending && preview && <button disabled={busy} onClick={() => review()} className="rounded-lg border px-3 py-2">Restablecer proporcional</button>}
      {pending && error && <button disabled={busy} onClick={() => { setPending(null); setPreview(null); setReviewed(false); setError('Revise los saldos actuales. Se conserva la clave del pago para evitar duplicarlo.'); }} className="rounded-lg border px-3 py-2">Volver a revisar con la misma clave</button>}
      <button disabled={busy || (!pending && !reviewed)} onClick={confirm} className="rounded-lg bg-emerald-700 px-3 py-2 text-white disabled:opacity-50">{pending ? 'Verificar pago registrado' : 'Confirmar pago y reparto'}</button>
      <button disabled={busy} onClick={onCancel} className="rounded-lg border px-3 py-2">Cerrar</button>
    </div>
  </section>
}
