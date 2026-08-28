import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Plus,
} from 'lucide-react'
import TopBar from '@/components/layout/TopBar'
import ExportButtons from '@/components/ui/ExportButtons'
import StatusBadge from '@/components/ui/StatusBadge'
import Modal from '@/components/ui/Modal'
import SkeletonRow from '@/components/ui/SkeletonRow'
import EmptyState from '@/components/ui/EmptyState'
import Pagination from '@/components/ui/Pagination'
import ErrorState from '@/components/ui/ErrorState'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import { useRealtimeRefresh } from '@divoc/realtime-client'
import { useOpsConnectionState } from '@/contexts/RealtimeContext'
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'
import { INVOICE_STATUSES, INVOICE_STATUS_LABELS, PAYMENT_METHOD_LABELS, REMINDER_CHANNELS } from '@divoc/shared-types'
import type {
  ClientSummary,
  InvoiceDetail,
  InvoiceNoteLine,
  InvoiceServiceLine,
  InvoiceSummary,
  Paginated,
} from '@/types'

function localDate(value = new Date()): string {
  const offset = value.getTimezoneOffset() * 60_000
  return new Date(value.getTime() - offset).toISOString().slice(0, 10)
}

function toIso(date: string): string {
  return new Date(`${date}T12:00:00`).toISOString()
}

function addDays(date: string, days: number): string {
  const value = new Date(`${date}T12:00:00`)
  value.setDate(value.getDate() + days)
  return localDate(value)
}

const REMINDER_CHANNEL_LABELS: Record<string, string> = {
  email: 'Correo',
  whatsapp: 'WhatsApp',
  phone: 'Teléfono',
  in_person: 'En persona',
}

const PAYMENT_LABELS = PAYMENT_METHOD_LABELS as Record<string, string>

// ---------- New Invoice Modal ----------

function NewInvoiceModal({
  clients,
  clientsLoading,
  clientsError,
  onClose,
  onCreated,
}: {
  clients: ClientSummary[]
  clientsLoading: boolean
  clientsError: string
  onClose: () => void
  onCreated: () => void
}) {
  const [clientId, setClientId] = useState('')
  const [services, setServices] = useState<InvoiceServiceLine[]>([])
  const [serviceNotes, setServiceNotes] = useState<InvoiceNoteLine[]>([])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [loadingServices, setLoadingServices] = useState(false)
  const [folio, setFolio] = useState('')
  const [uuid, setUuid] = useState('')
  const [issuedAt, setIssuedAt] = useState(localDate())
  const [dueAt, setDueAt] = useState(localDate())
  const [pdfUrl, setPdfUrl] = useState('')
  const [xmlUrl, setXmlUrl] = useState('')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!clientId) { setServices([]); setServiceNotes([]); setSelected(new Set()); return }
    setLoadingServices(true)
    setError('')
    Promise.all([
      api.invoices.uninvoicedNotes(clientId),
      api.invoices.uninvoicedServices(clientId),
    ])
      .then(([noteResult, serviceResult]) => {
        setServiceNotes(noteResult.notes)
        setServices(serviceResult.services)
        setSelected(new Set())
      })
      .catch(e => {
        setServices([])
        setServiceNotes([])
        setError(`No se pudieron cargar los conceptos facturables: ${(e as Error).message}`)
      })
      .finally(() => setLoadingServices(false))
  }, [clientId])

  function changeClient(value: string) {
    setClientId(value)
    const client = clients.find(item => item.id === value)
    if (client) setDueAt(addDays(issuedAt, client.creditDays))
  }

  function changeIssuedAt(value: string) {
    setIssuedAt(value)
    const client = clients.find(item => item.id === clientId)
    if (client) setDueAt(addDays(value, client.creditDays))
  }

  const total = useMemo(
    () => serviceNotes.filter(note => selected.has(note.id)).reduce((sum, note) => sum + parseFloat(note.total), 0)
      + services.filter(s => selected.has(s.id)).reduce((sum, s) => sum + parseFloat(s.total), 0),
    [serviceNotes, services, selected],
  )

  function toggle(id: string) {
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id); else next.add(id)
      return next
    })
  }

  async function submit() {
    if (!clientId || selected.size === 0) {
      setError('Selecciona un cliente y al menos un servicio.')
      return
    }
    setBusy(true); setError('')
    try {
      await api.invoices.create({
        clientId,
        noteIds: serviceNotes.filter(note => selected.has(note.id)).map(note => note.id),
        serviceIds: services.filter(service => selected.has(service.id)).map(service => service.id),
        folio: folio.trim() || undefined,
        uuid: uuid.trim() || undefined,
        issuedAt: toIso(issuedAt),
        dueAt: toIso(dueAt),
        pdfUrl: pdfUrl.trim() || undefined,
        xmlUrl: xmlUrl.trim() || undefined,
        notes: notes.trim() || undefined,
      })
      onCreated(); onClose()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const input = 'w-full text-sm border border-line-control rounded-xl px-3 py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 text-divoc-ink'
  const label = 'block text-xs font-medium text-slate-500 mb-1'

  return (
    <Modal title="Nueva factura" onClose={onClose} size="xl">
      {error && <p className="mb-4 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-500">{error}</p>}
      <div className="space-y-4">
        <div>
          <label className={label} htmlFor="invoice-client">Cliente *</label>
          <select id="invoice-client" className={input} value={clientId} onChange={e => changeClient(e.target.value)} disabled={clientsLoading || Boolean(clientsError)}>
            <option value="">{clientsLoading ? 'Cargando clientes…' : '— Seleccionar —'}</option>
            {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          {clientsError && <p className="mt-1 text-xs text-red-500">{clientsError}</p>}
        </div>

        {clientId && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-content-secondary">
              Notas emitidas pendientes de facturar
            </p>
            {loadingServices ? (
              <p className="py-4 text-center text-sm text-content-secondary">Cargando…</p>
            ) : serviceNotes.length === 0 && services.length === 0 ? (
              <p className="py-4 text-center text-sm text-content-secondary">Este cliente no tiene Notas ni servicios históricos pendientes de facturar.</p>
            ) : (
              <div className="max-h-48 space-y-1.5 overflow-y-auto">
                {serviceNotes.map(note => (
                  <label key={note.id} className="flex items-center gap-3 rounded-lg bg-white px-3 py-2 text-sm hover:ring-1 hover:ring-divoc-gold/40">
                    <input type="checkbox" checked={selected.has(note.id)} onChange={() => toggle(note.id)} />
                    <span className="flex-1 truncate">
                      <span className="font-mono text-xs text-content-secondary">{note.folio}</span>
                      <span className="ml-2 text-divoc-ink">Servicio {note.itinerary.folio}</span>
                      <span className="ml-2 text-xs text-content-secondary">{fmt.date(note.issuedAt)}</span>
                      {note.lines.every(line => line.paymentType === 'direct' && Boolean(line.service?.paidAt)) && (
                        <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">Cobro directo · liquidado</span>
                      )}
                    </span>
                    <span className="font-semibold text-divoc-ink">{fmt.currencyDecimal(note.total)}</span>
                  </label>
                ))}
                {services.length > 0 && <p className="px-1 pt-2 text-[11px] font-semibold uppercase text-content-secondary">Servicios históricos sin Nota</p>}
                {services.map(s => (
                  <label key={s.id} className="flex items-center gap-3 rounded-lg bg-white px-3 py-2 text-sm hover:ring-1 hover:ring-divoc-gold/40">
                    <input type="checkbox" checked={selected.has(s.id)} onChange={() => toggle(s.id)} />
                    <span className="flex-1 truncate">
                      <span className="font-mono text-xs text-content-secondary">{s.reservation.folio}</span>
                      <span className="ml-2 text-divoc-ink">{s.reservation.passengerName}</span>
                      <span className="ml-2 text-xs text-content-secondary">{fmt.date(s.reservation.scheduledAt)}</span>
                      {s.reservation.paymentType === 'direct' && s.paidAt && (
                        <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">Cobro directo · liquidado</span>
                      )}
                    </span>
                    <span className="font-semibold text-divoc-ink">{fmt.currencyDecimal(s.total)}</span>
                  </label>
                ))}
              </div>
            )}
            {selected.size > 0 && (
              <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-3 text-sm">
                <span className="text-slate-500">{selected.size} registro{selected.size > 1 ? 's' : ''} seleccionado{selected.size > 1 ? 's' : ''}</span>
                <span className="font-bold text-divoc-ink">Total: {fmt.currency(total)}</span>
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={label} htmlFor="invoice-folio">Folio (opcional)</label>
            <input id="invoice-folio" className={input} value={folio} onChange={e => setFolio(e.target.value)} placeholder="Folio fiscal manual" />
          </div>
          <div>
            <label className={label} htmlFor="invoice-uuid">UUID CFDI (opcional)</label>
            <input id="invoice-uuid" className={input} value={uuid} onChange={e => setUuid(e.target.value)} placeholder="UUID de timbrado" />
          </div>
          <div>
            <label className={label} htmlFor="invoice-issued-at">Fecha de emisión *</label>
            <input id="invoice-issued-at" type="date" className={input} value={issuedAt} onChange={e => changeIssuedAt(e.target.value)} />
          </div>
          <div>
            <label className={label} htmlFor="invoice-due-at">Fecha límite de pago *</label>
            <input id="invoice-due-at" type="date" className={input} value={dueAt} onChange={e => setDueAt(e.target.value)} />
          </div>
          <div>
            <label className={label} htmlFor="invoice-pdf-url">URL del PDF (opcional)</label>
            <input id="invoice-pdf-url" className={input} value={pdfUrl} onChange={e => setPdfUrl(e.target.value)} placeholder="https://…" />
          </div>
          <div>
            <label className={label} htmlFor="invoice-xml-url">URL del XML (opcional)</label>
            <input id="invoice-xml-url" className={input} value={xmlUrl} onChange={e => setXmlUrl(e.target.value)} placeholder="https://…" />
          </div>
          <div className="col-span-2">
            <label className={label} htmlFor="invoice-notes">Notas</label>
            <textarea id="invoice-notes" rows={2} className={`${input} resize-none`} value={notes} onChange={e => setNotes(e.target.value)} />
          </div>
        </div>

        <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
          <button onClick={onClose} className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm text-slate-600 hover:border-slate-300">Cancelar</button>
          <button onClick={submit} disabled={busy || selected.size === 0}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-divoc-gold to-divoc-gold-2 px-5 py-2.5 text-sm font-semibold text-divoc-navy disabled:opacity-50">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            Crear factura
          </button>
        </div>
      </div>
    </Modal>
  )
}

// ---------- Invoice Detail Modal ----------

function InvoiceModal({ id, onClose, onUpdated }: { id: string; onClose: () => void; onUpdated: () => void }) {
  const [invoice, setInvoice] = useState<InvoiceDetail | null>(null)
  // UX-051: changing an invoice status moves receivables and cannot be undone from
  // this screen, so it is confirmed first.
  const [pendingAction, setPendingAction] = useState<'paid' | 'overdue' | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [showReminder, setShowReminder] = useState(false)
  const [reminderChannel, setReminderChannel] = useState<typeof REMINDER_CHANNELS[number]>('email')
  const [reminderNotes, setReminderNotes] = useState('')
  const [evidenceNotes, setEvidenceNotes] = useState('')

  const load = useCallback(() => {
    setLoading(true)
    api.invoices.get(id).then(r => {
      setInvoice(r.invoice)
      setEvidenceNotes(r.invoice.evidenceNotes ?? '')
      setLoading(false)
    }).catch(e => { setError(e.message); setLoading(false) })
  }, [id])

  useEffect(() => { load() }, [load])

  async function markPaid() {
    setBusy(true); setError('')
    try {
      await api.invoices.update(id, { status: 'paid' })
      load(); onUpdated()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function markOverdue() {
    setBusy(true); setError('')
    try {
      await api.invoices.update(id, { status: 'overdue' })
      load(); onUpdated()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function saveEvidence() {
    setBusy(true); setError('')
    try {
      await api.invoices.update(id, { evidenceNotes: evidenceNotes.trim() || null })
      load(); onUpdated()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function submitReminder() {
    setBusy(true); setError('')
    try {
      await api.invoices.addReminder(id, {
        channel: reminderChannel,
        sentAt: new Date().toISOString(),
        notes: reminderNotes.trim() || undefined,
      })
      setShowReminder(false); setReminderNotes('')
      load(); onUpdated()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <Modal title="Factura" onClose={onClose}><p className="py-12 text-center text-sm text-content-secondary">Cargando…</p></Modal>
  if (!invoice) return <Modal title="Error" onClose={onClose}><p className="text-sm text-red-500">{error}</p></Modal>

  const input = 'w-full text-sm border border-line-control rounded-xl px-3 py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 text-divoc-ink'
  const balance = Number(invoice.amount) - Number(invoice.amountPaid)

  return (
    <Modal title={`Factura ${invoice.folio ?? invoice.id.slice(0, 8)}`} onClose={onClose} size="xl">
      {error && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
          <AlertCircle className="h-4 w-4 shrink-0" /> {error}
        </div>
      )}

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <StatusBadge status={invoice.isOverdue ? 'overdue' : invoice.status} variant="invoice" />
        <span className="text-sm text-slate-500">{invoice.client.name}</span>
        {invoice.uuid && <span className="font-mono text-xs text-content-secondary">UUID: {invoice.uuid}</span>}
      </div>

      <div className="mb-6 grid grid-cols-2 gap-x-8 gap-y-4 text-sm md:grid-cols-5">
        <div>
          <p className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-content-secondary">Monto</p>
          <p className="font-medium text-divoc-ink">{fmt.currencyDecimal(invoice.amount)}</p>
        </div>
        <div>
          <p className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-content-secondary">Pagado</p>
          <p className="font-medium text-divoc-ink">{fmt.currencyDecimal(invoice.amountPaid)}</p>
        </div>
        <div>
          <p className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-content-secondary">Saldo</p>
          <p className={balance > 0 ? 'font-semibold text-red-600' : 'font-medium text-emerald-600'}>{fmt.currencyDecimal(balance)}</p>
        </div>
        <div>
          <p className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-content-secondary">Emisión</p>
          <p className="font-medium text-divoc-ink">{fmt.date(invoice.issuedAt)}</p>
        </div>
        <div>
          <p className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-content-secondary">Vencimiento</p>
          <p className="font-medium text-divoc-ink">{fmt.date(invoice.dueAt)}</p>
        </div>
      </div>

      {(invoice.notes || invoice.pdfUrl || invoice.xmlUrl) && (
        <div className="mb-4 rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-center gap-3">
            {invoice.pdfUrl && <a href={invoice.pdfUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm font-medium text-divoc-navy hover:text-content-accent">PDF <ExternalLink className="h-3.5 w-3.5" /></a>}
            {invoice.xmlUrl && <a href={invoice.xmlUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm font-medium text-divoc-navy hover:text-content-accent">XML <ExternalLink className="h-3.5 w-3.5" /></a>}
          </div>
          {invoice.notes && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{invoice.notes}</p>}
        </div>
      )}

      <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <p className="mb-3 text-sm font-semibold text-divoc-ink">Notas y servicios incluidos</p>
        <div className="space-y-1.5">
          {invoice.serviceNotes.length === 0 && invoice.services.length === 0 && (
            <p className="text-xs text-content-secondary">Esta factura no tiene Notas ni servicios vinculados.</p>
          )}
          {invoice.serviceNotes.map(note => (
            <div key={note.id} className="flex items-center justify-between text-sm">
              <span className="text-slate-600">
                <span className="font-mono text-xs text-content-secondary">{note.folio}</span>
                <span className="ml-2">Servicio {note.itinerary.folio}</span>
              </span>
              <span className="font-medium text-divoc-ink">{fmt.currencyDecimal(note.total)}</span>
            </div>
          ))}
          {invoice.services.map(s => (
            <div key={s.id} className="flex items-center justify-between text-sm">
              <span className="text-slate-600">
                <span className="font-mono text-xs text-content-secondary">{s.reservation.folio}</span>
                <span className="ml-2">{s.reservation.passengerName}</span>
              </span>
              <span className="font-medium text-divoc-ink">{fmt.currencyDecimal(s.total)}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <p className="mb-3 text-sm font-semibold text-divoc-ink">Pagos registrados</p>
        {invoice.payments.length === 0 ? (
          <p className="text-xs text-content-secondary">{Number(invoice.amountPaid) > 0 ? 'El monto pagado fue liquidado por estado; no hay movimientos desglosados.' : 'Sin movimientos de pago desglosados.'}</p>
        ) : (
          <div className="space-y-2">
            {invoice.payments.map(payment => (
              <div key={payment.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <div>
                  <span className="text-slate-600">{fmt.datetime(payment.receivedAt)} · {PAYMENT_LABELS[payment.method] ?? payment.method}</span>
                  {payment.reference && <span className="ml-2 font-mono text-xs text-content-secondary">{payment.reference}</span>}
                  {payment.notes && <p className="text-xs text-content-secondary">{payment.notes}</p>}
                </div>
                <span className="font-medium text-divoc-ink">{fmt.currencyDecimal(payment.amount)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <p className="mb-3 text-sm font-semibold text-divoc-ink">Evidencia / comentarios administrativos</p>
        <textarea rows={2} className={`${input} resize-none`} value={evidenceNotes} onChange={e => setEvidenceNotes(e.target.value)} placeholder="Comprobantes, seguimiento, acuerdos con el cliente…" aria-label="Evidencia / comentarios administrativos" />
        <button onClick={saveEvidence} disabled={busy}
          className="mt-2 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:border-divoc-gold disabled:opacity-50">
          Guardar
        </button>
      </div>

      <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div className="mb-3 flex items-center justify-between">
          <p className="text-sm font-semibold text-divoc-ink">Recordatorios de pago</p>
          <button onClick={() => setShowReminder(v => !v)}
            className="flex items-center gap-1.5 rounded-lg border border-divoc-gold/40 px-3 py-1.5 text-xs font-medium text-divoc-navy hover:bg-divoc-sand">
            <Bell className="h-3.5 w-3.5" /> Registrar recordatorio
          </button>
        </div>

        {showReminder && (
          <div className="mb-3 space-y-2 rounded-lg border border-divoc-gold/30 bg-white p-3">
            <div className="grid grid-cols-2 gap-2">
              <select className={input} value={reminderChannel} onChange={e => setReminderChannel(e.target.value as typeof reminderChannel)} aria-label="Canal del recordatorio">
                {REMINDER_CHANNELS.map(c => <option key={c} value={c}>{REMINDER_CHANNEL_LABELS[c]}</option>)}
              </select>
              <input className={input} value={reminderNotes} onChange={e => setReminderNotes(e.target.value)} placeholder="Notas (opcional)" aria-label="Notas del recordatorio" />
            </div>
            <button onClick={submitReminder} disabled={busy}
              className="rounded-lg bg-divoc-gold px-4 py-2 text-sm font-semibold text-divoc-navy disabled:opacity-50">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Marcar como enviado'}
            </button>
          </div>
        )}

        {invoice.reminders.length === 0 ? (
          <p className="text-xs text-content-secondary">Sin recordatorios registrados.</p>
        ) : (
          <ul className="space-y-2">
            {invoice.reminders.map(r => (
              <li key={r.id} className="text-xs text-slate-500">
                <span className="font-medium text-divoc-ink">{REMINDER_CHANNEL_LABELS[r.channel] ?? r.channel}</span>
                {' · '}{fmt.datetime(r.sentAt)}
                {r.sentBy && ` · ${r.sentBy.name}`}
                {r.notes && <span className="block text-content-secondary">{r.notes}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-4">
        {invoice.status === 'emitted' && (
          <button onClick={() => setPendingAction('overdue')} disabled={busy}
            className="rounded-xl border border-red-200 px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50">
            Marcar vencida
          </button>
        )}
        {invoice.status !== 'paid' && invoice.status !== 'cancelled' && (
          <button onClick={() => setPendingAction('paid')} disabled={busy}
            className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">
            <CheckCircle2 className="h-4 w-4" /> Marcar pagada
          </button>
        )}
      </div>

      {pendingAction === 'overdue' && (
        <ConfirmDialog
          title="Marcar la factura como vencida"
          description={`La factura ${invoice.folio ?? invoice.id.slice(0, 8)} de ${invoice.client.name} quedará registrada como vencida y entrará al seguimiento de cobranza. Esta acción no se revierte desde esta pantalla.`}
          confirmLabel="Marcar vencida"
          busy={busy}
          onCancel={() => setPendingAction(null)}
          onConfirm={() => { setPendingAction(null); markOverdue() }}
        />
      )}
      {pendingAction === 'paid' && (
        <ConfirmDialog
          title="Marcar la factura como pagada"
          description={`Confirme que recibió el pago de ${fmt.currencyDecimal(invoice.amount)} de ${invoice.client.name}. El saldo se dará por liquidado y la acción no se revierte desde esta pantalla.`}
          confirmLabel="Confirmar pago"
          tone="default"
          busy={busy}
          onCancel={() => setPendingAction(null)}
          onConfirm={() => { setPendingAction(null); markPaid() }}
        />
      )}
    </Modal>
  )
}

// ---------- Page ----------

export default function Facturacion() {
  const connectionState = useOpsConnectionState()
  const [result, setResult] = useState<Paginated<InvoiceSummary> | null>(null)
  const [clients, setClients] = useState<ClientSummary[]>([])
  const [clientsLoading, setClientsLoading] = useState(true)
  const [clientsError, setClientsError] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [showNew, setShowNew] = useState(false)

  const load = useCallback(() => {
    setLoading(true); setError('')
    const params: Record<string, string | number> = { page, limit: 20 }
    if (status) params.status = status
    api.invoices.list(params)
      .then(setResult)
      .catch(e => setError(e.message))
      .finally(() => setLoading(false))
  }, [status, page])

  useEffect(() => { load() }, [load])
  useRealtimeRefresh(['invoices', 'payments', 'service-notes', 'clients'], load, { connectionState })
  useEffect(() => {
    setClientsLoading(true)
    api.clients.list({ active: 'true', limit: 100 })
      .then(r => setClients(r.data))
      .catch(e => setClientsError(`No se pudieron cargar los clientes: ${(e as Error).message}`))
      .finally(() => setClientsLoading(false))
  }, [])

  const overdueCount = useMemo(
    () => result?.data.filter(inv => inv.isOverdue || inv.status === 'overdue').length ?? 0,
    [result],
  )

  return (
    <>
      <TopBar title="Facturación" subtitle="Facturación CFDI · Cuentas por cobrar">
        <ExportButtons reportKey="invoices" params={status ? { status } : {}} compact />
      </TopBar>
      <div className="p-8">
        {overdueCount > 0 && (
          <div className="mb-6 flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 px-5 py-4">
            <AlertCircle className="h-5 w-5 shrink-0 text-red-500" />
            <p className="text-sm font-semibold text-red-700">
              {overdueCount} factura{overdueCount > 1 ? 's' : ''} vencida{overdueCount > 1 ? 's' : ''} en esta vista — dar seguimiento de cobranza.
            </p>
          </div>
        )}

        <div className="mb-6 flex flex-wrap items-center gap-3">
          <select value={status} onChange={e => { setStatus(e.target.value); setPage(1) }}
            className="rounded-xl border border-line-control bg-white px-4 py-2 text-sm text-divoc-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2">
            <option value="">Todos los estados</option>
            {INVOICE_STATUSES.map(s => <option key={s} value={s}>{INVOICE_STATUS_LABELS[s]}</option>)}
          </select>
          {result && <span className="text-xs text-content-secondary">{result.meta.total} facturas</span>}
          <button onClick={() => setShowNew(true)}
            className="ml-auto flex items-center gap-2 rounded-xl bg-gradient-to-r from-divoc-gold to-divoc-gold-2 px-5 py-2 text-sm font-semibold text-divoc-navy shadow-gold hover:opacity-90">
            <Plus className="h-4 w-4" /> Nueva factura
          </button>
        </div>

        <div className="overflow-hidden rounded-2xl bg-white shadow-lux">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100">
                  {['Folio', 'Cliente', 'Emisión', 'Vencimiento', 'Monto', 'Estado'].map(h => (
                    <th key={h} className="whitespace-nowrap px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wide text-content-secondary">{h}</th>
                  ))}
                </tr>
              </thead>
              {loading
                ? <SkeletonRow cols={6} />
                : error
                ? <tbody><tr><td colSpan={6} className="p-8"><ErrorState message={error} onRetry={load} /></td></tr></tbody>
                : !result?.data.length
                ? <EmptyState title="Sin facturas" subtitle="Las facturas creadas a partir de servicios completados aparecerán aquí." />
                : <tbody className="divide-y divide-slate-50">
                    {result.data.map(inv => (
                      <tr key={inv.id} onClick={() => setSelectedId(inv.id)} className="cursor-pointer transition hover:bg-slate-50">
                        <td className="px-5 py-4 font-mono text-xs text-slate-500">{inv.folio ?? inv.id.slice(0, 8)}</td>
                        <td className="px-5 py-4">
                          <p className="font-medium text-divoc-ink">{inv.client.name}</p>
                        </td>
                        <td className="px-5 py-4 text-xs text-slate-500">{fmt.date(inv.issuedAt)}</td>
                        <td className="px-5 py-4 text-xs text-slate-500">{fmt.date(inv.dueAt)}</td>
                        <td className="px-5 py-4 font-semibold text-divoc-ink">{fmt.currencyDecimal(inv.amount)}</td>
                        <td className="px-5 py-4">
                          <StatusBadge status={inv.isOverdue ? 'overdue' : inv.status} variant="invoice" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
              }
            </table>
          </div>
        </div>

        {result && (
          <Pagination page={page} totalPages={result.meta.totalPages} onChange={setPage} />
        )}
      </div>

      {selectedId && (
        <InvoiceModal id={selectedId} onClose={() => setSelectedId(null)} onUpdated={load} />
      )}
      {showNew && (
        <NewInvoiceModal clients={clients} clientsLoading={clientsLoading} clientsError={clientsError} onClose={() => setShowNew(false)} onCreated={load} />
      )}
    </>
  )
}
