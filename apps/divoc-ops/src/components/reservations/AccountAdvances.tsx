import { useState } from 'react'
import { DIRECT_PAYMENT_METHODS, PAYMENT_METHOD_LABELS, PAYMENT_REQUEST_STATUS_LABELS, recordAdvancePaymentSchema, type InvoiceAccountDetail } from '@divoc/shared-types'
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'

const input = 'mt-1 block w-full rounded-lg border border-slate-200 p-2 text-sm'
export default function AccountAdvances({ account, busy, setBusy, onChanged }: {
  account: InvoiceAccountDetail; busy: boolean; setBusy: (value: boolean) => void; onChanged: () => Promise<void>
}) {
  const [selected, setSelected] = useState('')
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<typeof DIRECT_PAYMENT_METHODS[number]>('transfer')
  const [reference, setReference] = useState('')
  const [receivedAt, setReceivedAt] = useState(() => { const date = new Date(); return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16) })
  const [key, setKey] = useState(() => crypto.randomUUID())
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const request = account.paymentRequests.find(row => row.id === selected)
  async function receive() {
    if (!request || request.status === 'cancelled') return
    const parsed = recordAdvancePaymentSchema.safeParse({ idempotencyKey: key, amount: Number(amount), method, reference, receivedAt: receivedAt ? new Date(receivedAt).toISOString() : '' })
    if (!parsed.success) { setError('Capture un importe positivo y una fecha válida.'); return }
    setBusy(true); setError(''); setNotice('')
    try {
      await api.reservations.recordAdvancePayment(request.id, parsed.data)
      setKey(crypto.randomUUID()); setAmount(''); setSelected(''); setNotice('Anticipo registrado. Su aplicación se refleja al cerrar el tramo correspondiente.')
      await onChanged()
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  async function ensure(id: string) {
    setBusy(true); setError('')
    try { await api.reservations.ensurePaymentRequest(id); await onChanged() }
    catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  return <div className="space-y-4">
    <p className="text-sm text-slate-500">Los anticipos pertenecen a su tramo y se aplican a sus cargos. Los importes sin aplicar de tramos cancelados se conservan para conciliación.</p>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}{notice && <p role="status" className="text-sm text-emerald-700">{notice}</p>}
    {!account.paymentRequests.length && <p className="rounded-xl bg-slate-50 p-5 text-sm">Esta cuenta no tiene solicitudes de anticipo.</p>}
    {account.itinerary.segments.filter(s => ['prepaid_50', 'prepaid_100'].includes(s.paymentType) && !['cancelled', 'no_show', 'merged'].includes(s.status) && !account.paymentRequests.some(r => r.reservationId === s.id && r.status !== 'cancelled')).map(s => <button key={s.id} disabled={busy} className="rounded-lg border px-3 py-2 text-sm" onClick={() => void ensure(s.id)}>Generar solicitud de anticipo · Tramo {s.sequence}</button>)}
    {account.paymentRequests.map(row => <div key={row.id} className="rounded-xl border border-slate-200 p-4">
      <div className="flex flex-wrap justify-between gap-3"><div><p className="font-semibold">{row.folio} · Tramo {account.itinerary.segments.find(s => s.id === row.reservationId)?.sequence ?? '—'}</p><p className="text-xs text-slate-500">{PAYMENT_REQUEST_STATUS_LABELS[row.status]} · {row.percentage}% · {row.currency}</p></div>
        {row.status !== 'cancelled' && <button disabled={busy} className="rounded-lg border px-3 py-2 text-sm font-semibold" onClick={() => { setSelected(row.id); setAmount(row.balance); setKey(crypto.randomUUID()) }}>Registrar anticipo recibido</button>}</div>
      <dl className="my-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">{[['Solicitado', row.requiredAmount], ['Recibido', row.paidAmount], ['Aplicado', row.appliedAmount], ['Sin aplicar', row.unappliedAmount]].map(([label, value]) => <div key={label}><dt className="text-xs text-slate-500">{label}</dt><dd className="font-semibold">{fmt.currencyDecimal(value)}</dd></div>)}</dl>
      {row.payments.map(payment => <p key={payment.id} className="mt-1 text-xs text-slate-500">{fmt.datetime(payment.receivedAt)} · {fmt.currencyDecimal(payment.amount)} · {(PAYMENT_METHOD_LABELS as Record<string, string>)[payment.method] ?? payment.method} · {payment.reference ?? 'Sin referencia'}</p>)}
      {row.fiscalDocuments.map(doc => <p key={doc.id} className="mt-2 break-all text-xs">CFDI {doc.folio ?? doc.uuid ?? doc.id} {doc.pdfUrl && <a href={doc.pdfUrl} target="_blank" rel="noreferrer" className="underline">PDF</a>}</p>)}
      {selected === row.id && <form onSubmit={e => { e.preventDefault(); void receive() }} className="mt-4 border-t pt-4"><fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">Importe recibido<input aria-label="Importe del anticipo" type="number" min="0.01" step="0.01" required value={amount} onChange={e => setAmount(e.target.value)} className={input} /></label>
        <label className="text-sm">Forma de pago<select value={method} onChange={e => setMethod(e.target.value as typeof method)} className={input}>{DIRECT_PAYMENT_METHODS.map(m => <option key={m} value={m}>{PAYMENT_METHOD_LABELS[m]}</option>)}</select></label>
        <label className="text-sm">Fecha de recepción<input type="datetime-local" required value={receivedAt} onChange={e => setReceivedAt(e.target.value)} className={input} /></label>
        <label className="text-sm">Referencia<input value={reference} onChange={e => setReference(e.target.value)} maxLength={200} className={input} /></label>
        <p className="text-xs text-slate-500 sm:col-span-2">Confirma únicamente un pago que ya recibiste. Se registrará en la cuenta de este tramo.</p>
        <button type="submit" className="rounded-lg bg-divoc-navy px-3 py-2 text-sm font-semibold text-white">{busy ? 'Registrando…' : 'Confirmar anticipo recibido'}</button><button type="button" className="rounded-lg border px-3 py-2 text-sm" onClick={() => setSelected('')}>Cancelar captura</button>
      </fieldset></form>}
    </div>)}
  </div>
}
