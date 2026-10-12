import { useCallback, useEffect, useState } from 'react'
import { api } from '@/lib/api'
import type { Invoice, InvoiceDetail, StatementSummary, ClientProfile, UnbilledNote, ClientPaymentRequest } from '@/types'
import { AlertTriangle, ExternalLink, FileText, Loader2, RefreshCw, X } from 'lucide-react'
import { formatBusinessDate, PAYMENT_METHOD_LABELS } from '@divoc/shared-types'
import { useRealtimeRefresh } from '@divoc/realtime-client'
import { useClientConnectionState } from '@/contexts/RealtimeContext'

function money(v: number, currency = 'MXN') {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency }).format(v)
}

const PAYMENT_LABELS = PAYMENT_METHOD_LABELS as Record<string, string>
const PURPOSE_LABELS: Record<Invoice['purpose'], string> = {
  standard: 'Factura',
  advance: 'CFDI de anticipo',
  final: 'Factura final',
  payment_receipt: 'Complemento de pago',
}

function date(value: string) {
  return formatBusinessDate(value, 'es-MX', { day: 'numeric', month: 'short', year: 'numeric' })
}

function civilDate(value: string) {
  const key = value.slice(0, 10)
  return new Intl.DateTimeFormat('es-MX', {
    timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric',
  }).format(new Date(`${key}T12:00:00.000Z`))
}

function InvoiceDetailModal({ id, onClose }: { id: string; onClose: () => void }) {
  const connectionState = useClientConnectionState()
  const [invoice, setInvoice] = useState<InvoiceDetail | null>(null)
  const [error, setError] = useState('')
  const mxn = (value: number) => money(value, invoice?.currency ?? 'MXN')

  const loadInvoice = useCallback(() => {
    api.getMyInvoice(id)
      .then(result => setInvoice(result.invoice))
      .catch(e => setError((e as Error).message))
  }, [id])
  useEffect(loadInvoice, [loadInvoice])
  useRealtimeRefresh(['invoices', 'payments'], loadInvoice, { connectionState })

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Detalle de factura" className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl" onMouseDown={event => event.stopPropagation()}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-gray-100 bg-white px-6 py-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-content-secondary">{invoice ? PURPOSE_LABELS[invoice.purpose] : 'Documento fiscal'}</p>
            <h2 className="font-semibold text-divoc-navy">{invoice?.folio ?? 'Cargando…'}</h2>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-2 text-content-secondary hover:bg-gray-100 hover:text-gray-600" aria-label="Cerrar detalle">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* The spinner is the only indication that the dialog is loading, so it is a
            meaningful non-text graphic: `divoc-gold` rendered 2.25:1 on white, under the
            3:1 of SC 1.4.11. `content-accent` keeps the gold flavour at 5.60:1. */}
        {!invoice && !error && <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-content-accent" aria-hidden="true" /><span className="sr-only">Cargando la factura…</span></div>}
        {error && <p className="m-6 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600">No se pudo cargar la factura: {error}</p>}

        {invoice && (
          <div className="space-y-5 p-6">
            <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
              {[
                ['Importe', mxn(Number(invoice.amount))],
                ['Pagado', mxn(Number(invoice.amountPaid))],
                ['Saldo', mxn(Number(invoice.balance))],
                ['Emisión', date(invoice.issuedAt)],
                ['Vencimiento', invoice.dueAt ? civilDate(invoice.dueAt) : 'No aplica'],
              ].map(([label, value]) => (
                <div key={label}>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-content-secondary">{label}</p>
                  <p className={`mt-1 text-sm font-semibold ${label === 'Saldo' && Number(invoice.balance) > 0 ? 'text-red-600' : 'text-divoc-navy'}`}>{value}</p>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 rounded-xl bg-gray-50 px-4 py-3 text-sm">
              <span className={`rounded-lg px-2.5 py-1 text-xs font-medium ${invoice.status === 'paid' ? 'bg-green-100 text-green-700' : invoice.isOverdue ? 'bg-red-100 text-red-600' : 'bg-amber-100 text-amber-700'}`}>
                {invoice.documentType === 'credit_note' ? 'Nota de crédito' : ['advance', 'payment_receipt'].includes(invoice.purpose) ? 'Documento fiscal' : invoice.status === 'paid' ? 'Pagada' : invoice.isOverdue ? `Vencida · ${invoice.daysOverdue} días` : 'Por pagar'}
              </span>
              {invoice.uuid && <span className="font-mono text-xs text-gray-500">UUID: {invoice.uuid}</span>}
              <span className="text-xs text-content-secondary">{invoice.currency}</span>
              <span className="text-xs font-medium text-amber-700">{PURPOSE_LABELS[invoice.purpose]}</span>
              <div className="ml-auto flex flex-wrap gap-3">
                {invoice.documents?.map(document => <button key={document.kind} type="button" className="min-h-11 text-xs font-semibold text-divoc-navy underline" onClick={() => { setError(''); void api.downloadInvoiceDocument(id, document.kind, document.filename).catch(e => setError((e as Error).message)) }}>Descargar {document.kind.toUpperCase()}</button>)}
                {invoice.pdfUrl && !invoice.documents?.some(d => d.kind === 'pdf') && <a href={invoice.pdfUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-divoc-navy underline underline-offset-2 hover:text-divoc-navy-2">PDF <ExternalLink className="h-3 w-3" /></a>}
                {invoice.xmlUrl && !invoice.documents?.some(d => d.kind === 'xml') && <a href={invoice.xmlUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-divoc-navy underline underline-offset-2 hover:text-divoc-navy-2">XML <ExternalLink className="h-3 w-3" /></a>}
              </div>
            </div>

            <section className="rounded-xl border border-gray-100 p-4">
              <h3 className="mb-3 text-sm font-semibold text-divoc-navy">Conceptos facturados</h3>
              {invoice.lines.length === 0 && invoice.serviceNotes.length === 0 && invoice.services.length === 0 ? (
                <p className="text-xs text-content-secondary">Esta factura no tiene Notas ni servicios vinculados.</p>
              ) : (
                <div className="divide-y divide-gray-50">
                  {invoice.lines.map(line => <div key={line.id} className="flex justify-between gap-3 py-2 text-sm"><span><span className="font-mono text-xs text-content-secondary">{line.reservationFolio}</span> · {line.passengerName}</span><strong>{mxn(Number(line.total))}</strong></div>)}
                  {invoice.serviceNotes.map(note => <div key={note.id} className="flex justify-between gap-3 py-2 text-sm"><span><span className="font-mono text-xs text-content-secondary">{note.folio}</span> · Servicio {note.itinerary.folio}</span><strong>{mxn(Number(note.total))}</strong></div>)}
                  {invoice.services.map(service => <div key={service.id} className="flex justify-between gap-3 py-2 text-sm"><span><span className="font-mono text-xs text-content-secondary">{service.reservation.folio}</span> · {service.reservation.passengerName}</span><strong>{mxn(Number(service.total))}</strong></div>)}
                </div>
              )}
            </section>

            <section className="rounded-xl border border-gray-100 p-4">
              <h3 className="mb-3 text-sm font-semibold text-divoc-navy">Pagos aplicados</h3>
              {invoice.payments.length === 0 && invoice.paymentApplications.length === 0 ? (
                <p className="text-xs text-content-secondary">{Number(invoice.amountPaid) > 0 ? 'El pago fue aplicado al saldo; no existe un desglose de movimientos.' : 'No hay movimientos de pago desglosados.'}</p>
              ) : (
                <div className="divide-y divide-gray-50">
                  {invoice.paymentApplications.map(application => (
                    <div key={application.id} className="flex justify-between gap-3 py-2 text-sm">
                      <div><p>Abono aplicado · {date(application.payment.receivedAt)} · {PAYMENT_LABELS[application.payment.method] ?? application.payment.method}</p><p className="font-mono text-xs text-content-secondary">{application.payment.paymentRequest?.folio}</p></div>
                      <strong>{mxn(Number(application.amount))}</strong>
                    </div>
                  ))}
                  {invoice.payments.map(payment => (
                    <div key={payment.id} className="flex justify-between gap-3 py-2 text-sm">
                      <div><p>{date(payment.receivedAt)} · {PAYMENT_LABELS[payment.method] ?? payment.method}</p>{payment.reference && <p className="font-mono text-xs text-content-secondary">{payment.reference}</p>}</div>
                      <strong>{mxn(Number(payment.amount))}</strong>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {invoice.notes && <section className="rounded-xl border border-gray-100 p-4"><h3 className="mb-2 text-sm font-semibold text-divoc-navy">Notas</h3><p className="whitespace-pre-wrap text-sm text-gray-600">{invoice.notes}</p></section>}
          </div>
        )}
      </div>
    </div>
  )
}

export default function EstadoCuenta() {
  const [currency, setCurrency] = useState('MXN')
  const mxn = (value: number) => money(value, currency)
  const connectionState = useClientConnectionState()
  const [data, setData] = useState<{ client: ClientProfile; summary: StatementSummary; invoices: Invoice[]; unbilledNotes: UnbilledNote[]; paymentRequests: ClientPaymentRequest[] } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const load = useCallback(() => {
    setLoading(true)
    setError('')
    api.getMyStatement()
      .then(setData)
      .catch(e => setError((e as Error).message))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => { load() }, [load])
  useRealtimeRefresh(['invoices', 'payments', 'service-notes', 'clients'], load, { connectionState })

  if (loading) return (
    <div className="space-y-4">
      {[1,2,3].map(i => <div key={i} className="h-24 rounded-2xl bg-gray-100 animate-pulse" />)}
    </div>
  )
  if (error) return (
    <div className="rounded-2xl border border-red-100 bg-white p-8 text-center shadow-sm">
      <p className="text-sm text-red-600">No se pudo cargar el estado de cuenta: {error}</p>
      <button type="button" onClick={load} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-divoc-navy px-4 py-2 text-sm font-medium text-white"><RefreshCw className="h-4 w-4" /> Reintentar</button>
    </div>
  )
  if (!data) return <p className="text-gray-500">No se encontró información de cuenta.</p>

  const summary = data.summary.byCurrency?.find(row => row.currency === currency) ?? data.summary
  const invoices = data.invoices.filter(row => (row.currency ?? 'MXN') === currency)
  const unbilledNotes = data.unbilledNotes.filter(row => (row.currency ?? 'MXN') === currency)
  const paymentRequests = data.paymentRequests.filter(row => (row.currency ?? 'MXN') === currency)

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 data-tour="account-heading" className="text-2xl font-bold text-divoc-navy">Estado de cuenta</h1>
          <p className="text-gray-500 text-sm mt-1">Facturas, anticipos y pagos confirmados por DIVOC</p>
        </div>
        <button type="button" onClick={load} className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-medium text-gray-600 hover:border-divoc-gold"><RefreshCw className="h-3.5 w-3.5" /> Actualizar</button>
      </div>

      <label className="flex items-center gap-3 text-sm font-medium text-divoc-navy">Moneda
        <select aria-label="Moneda del estado de cuenta" value={currency} onChange={event => setCurrency(event.target.value)} className="rounded-lg border border-gray-200 px-3 py-2">{(data.summary.byCurrency ?? [{ currency: 'MXN' }]).map(row => <option key={row.currency}>{row.currency}</option>)}</select>
      </label>
      {/* KPI cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {[
          { label: 'Facturado', value: mxn(summary.totalInvoiced), color: 'text-gray-900' },
          { label: 'Aplicado a facturas', value: mxn(summary.totalPaid), color: 'text-green-600' },
          { label: 'Saldo', value: mxn(summary.balance), color: summary.balance > 0 ? 'text-amber-600' : 'text-green-600' },
          { label: 'Vencido', value: mxn(summary.overdueBalance), color: summary.overdueBalance > 0 ? 'text-red-600' : 'text-green-600' },
          { label: 'Por facturar', value: mxn(summary.unbilledNotesTotal), color: 'text-divoc-electric' },
        ].map(({ label, value, color }) => (
          <div key={label} className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm">
            <p className="text-xs text-content-secondary mb-1">{label}</p>
            <p className={`text-xl font-bold ${color}`}>{value}</p>
          </div>
        ))}
      </div>

      <div className="overflow-hidden rounded-2xl border border-amber-100 bg-white shadow-sm">
        <div className="border-b border-amber-50 px-5 py-4">
          <h2 className="text-sm font-semibold text-divoc-navy">Pagos anticipados</h2>
          <p className="mt-1 text-xs text-content-secondary">El anticipo recibido se descuenta al aplicarlo a la factura final. Adjuntar un CFDI no registra un pago.</p>
        </div>
        {paymentRequests.length === 0 ? (
          <p className="py-8 text-center text-sm text-content-secondary">No hay solicitudes de anticipo activas.</p>
        ) : (
          <div className="divide-y divide-amber-50">
            {paymentRequests.map(request => (
              <div key={request.id} className="grid gap-3 px-5 py-4 text-sm md:grid-cols-[1fr_auto_auto_auto] md:items-center">
                <div>
                  <p className="font-mono text-xs text-amber-800">{request.folio}</p>
                  <p className="font-medium text-divoc-navy">{request.reservation.folio} · {request.reservation.passengerName}</p>
                  <div className="flex flex-wrap gap-3">{request.fiscalDocuments.map(document => <button key={document.id} className="min-h-11 text-xs font-semibold underline" onClick={() => setSelectedId(document.id)}>{PURPOSE_LABELS[document.purpose]} · {document.folio ?? 'Ver documento'}</button>)}</div>
                  <p className="text-xs text-content-secondary">{request.percentage}% · vence {civilDate(request.dueAt)}</p>
                </div>
                <div><p className="text-[11px] text-content-secondary">Requerido</p><p className="font-semibold">{mxn(Number(request.requiredAmount))}</p></div>
                <div><p className="text-[11px] text-content-secondary">Recibido</p><p className="font-semibold text-green-700">{mxn(request.paidAmount)}</p></div>
                <div><p className="text-[11px] text-content-secondary">Saldo</p><p className="font-semibold text-amber-700">{mxn(request.balance)}</p></div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
        <div className="border-b border-gray-50 px-5 py-4">
          <h2 className="text-sm font-semibold text-divoc-navy">Notas por facturar</h2>
          <p className="mt-1 text-xs text-content-secondary">Importe informativo; no forma parte del saldo facturado hasta emitir CFDI.</p>
        </div>
        {unbilledNotes.length === 0 ? (
          <p className="py-8 text-center text-sm text-content-secondary">No hay Notas pendientes de facturar.</p>
        ) : (
          <div className="divide-y divide-gray-50">
            {unbilledNotes.map(note => (
              <div key={note.id} className="flex items-center justify-between px-5 py-3 text-sm">
                <div>
                  <p className="font-mono text-xs text-gray-500">{note.folio}</p>
                  <p className="text-xs text-content-secondary">Servicio {note.itinerary.folio} · {date(note.issuedAt)}</p>
                </div>
                <p className="font-semibold text-divoc-navy">{mxn(Number(note.total))}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Invoices table */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-50">
          <h2 className="font-semibold text-divoc-navy text-sm">Facturas</h2>
        </div>
        {invoices.length === 0 ? (
          <div className="py-12 text-center">
            <FileText className="w-8 h-8 text-gray-200 mx-auto mb-2" />
            <p className="text-content-secondary text-sm">No hay facturas registradas</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-50">
                  <th className="text-left px-5 py-3 text-xs font-semibold text-content-secondary uppercase tracking-wide">Folio</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-content-secondary uppercase tracking-wide">Emisión</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-content-secondary uppercase tracking-wide">Vencimiento</th>
                  <th className="text-right px-5 py-3 text-xs font-semibold text-content-secondary uppercase tracking-wide">Importe</th>
                  <th className="text-right px-5 py-3 text-xs font-semibold text-content-secondary uppercase tracking-wide">Pagado</th>
                  <th className="text-center px-5 py-3 text-xs font-semibold text-content-secondary uppercase tracking-wide">Estado</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {invoices.map(inv => {
                  const isOverdue = inv.daysOverdue > 0 && inv.status !== 'paid'
                  return (
                    <tr key={inv.id} tabIndex={0} onClick={() => setSelectedId(inv.id)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') setSelectedId(inv.id) }} className={`cursor-pointer hover:bg-gray-50 transition ${isOverdue ? 'bg-red-50/30' : ''}`}>
                      <td className="px-5 py-3.5"><p className="font-mono text-xs text-gray-600">{inv.folio ?? '—'}</p><p className="text-[11px] text-content-secondary">{PURPOSE_LABELS[inv.purpose]}</p></td>
                      <td className="px-5 py-3.5 text-gray-600 whitespace-nowrap">
                        {date(inv.issuedAt)}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          {isOverdue && <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0" aria-hidden="true" />}
                          <span className={isOverdue ? 'text-red-700 font-medium' : 'text-gray-600'}>
                            {inv.dueAt ? civilDate(inv.dueAt) : 'No aplica'}
                          </span>
                          {isOverdue && (
                            <span className="text-xs font-medium text-red-700">
                              +{inv.daysOverdue}<span className="sr-only"> días de vencimiento</span><span aria-hidden="true">d</span>
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-right font-medium text-gray-900">{mxn(Number(inv.amount))}</td>
                      <td className="px-5 py-3.5 text-right text-gray-500">{mxn(Number(inv.amountPaid))}</td>
                      <td className="px-5 py-3.5 text-center">
                        <span className={`text-xs font-medium px-2.5 py-1 rounded-lg
                          ${inv.status === 'paid' ? 'text-green-700 bg-green-50'
                          : inv.status === 'overdue' || isOverdue ? 'text-red-700 bg-red-50'
                          : 'text-amber-700 bg-amber-50'}`}>
                          {inv.documentType === 'credit_note' ? 'Nota de crédito' : ['advance', 'payment_receipt'].includes(inv.purpose) ? 'Documento fiscal' : inv.status === 'paid' ? 'Pagado' : isOverdue ? 'Vencido' : 'Por pagar'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <button
                          type="button"
                          onClick={event => { event.stopPropagation(); setSelectedId(inv.id) }}
                          className="inline-flex min-h-11 items-center rounded-lg px-3 text-xs font-semibold text-divoc-navy underline underline-offset-2 transition hover:bg-gray-100"
                        >
                          Ver detalle<span className="sr-only"> de la factura {inv.folio ?? 'sin folio'}</span>
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selectedId && <InvoiceDetailModal id={selectedId} onClose={() => setSelectedId(null)} />}
    </div>
  )
}
