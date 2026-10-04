import { ForaneoPricingDetails } from '@divoc/ui'
import { businessDateKey, businessDayRange, commonCollectionDate, type InvoiceFollowUp, type InvoiceFollowUpSummary } from '@divoc/shared-types'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  Bell,
  ExternalLink,
  Loader2,
  Plus,
} from 'lucide-react'
import TopBar from '@/components/layout/TopBar'
import InvoicePaymentAllocationPanel from '@/components/invoices/InvoicePaymentAllocationPanel'
import InvoicePaymentReconciliationPanel from '@/components/invoices/InvoicePaymentReconciliationPanel'
import ExportButtons from '@/components/ui/ExportButtons'
import StatusBadge from '@/components/ui/StatusBadge'
import FinancialPanel from '@/components/ui/FinancialPanel'
import SkeletonRow from '@/components/ui/SkeletonRow'
import EmptyState from '@/components/ui/EmptyState'
import Pagination from '@/components/ui/Pagination'
import ErrorState from '@/components/ui/ErrorState'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import { useRealtimeRefresh } from '@divoc/realtime-client'
import { useOpsConnectionState } from '@/contexts/RealtimeContext'
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'
import { DIRECT_PAYMENT_METHODS, INVOICE_STATUSES, INVOICE_STATUS_LABELS, PAYMENT_METHOD_LABELS, REMINDER_CHANNELS } from '@divoc/shared-types'
import type {
  ClientSummary,
  InvoiceDetail,
  InvoiceNoteLine,
  InvoiceServiceLine,
  InvoiceSummary,
  Paginated,
  PassengerBillingAllocationView,
  SegmentBillingView,
} from '@/types'

function localDate(value = new Date()): string {
  const offset = value.getTimezoneOffset() * 60_000
  return new Date(value.getTime() - offset).toISOString().slice(0, 10)
}

function toIso(date: string): string {
  return new Date(`${date}T12:00:00`).toISOString()
}

const REMINDER_CHANNEL_LABELS: Record<string, string> = {
  email: 'Correo',
  whatsapp: 'WhatsApp',
  phone: 'Teléfono',
  in_person: 'En persona',
}

const PAYMENT_LABELS = PAYMENT_METHOD_LABELS as Record<string, string>
const FISCAL_PURPOSE_LABELS: Record<InvoiceSummary['purpose'], string> = {
  standard: 'CFDI estándar',
  advance: 'CFDI de anticipo',
  final: 'Factura final con anticipo aplicado',
  payment_receipt: 'Complemento de pago',
}

// ---------- New Invoice Modal ----------

export function NewInvoiceModal({
  clients,
  embedded = false,
  accountScope,
  onBusyChange,
  clientsLoading,
  clientsError,
  onClose,
  onCreated,
}: {
  embedded?: boolean
  accountScope?: { itineraryId: string; clientId: string | null; reservationIds: string[]; noteIds: string[] }
  onBusyChange?: (busy: boolean) => void
  clients: ClientSummary[]
  clientsLoading: boolean
  clientsError: string
  onClose: () => void
  onCreated: () => void
}) {
  const [clientId, setClientId] = useState(accountScope?.clientId ?? '')
  const [services, setServices] = useState<InvoiceServiceLine[]>([])
  const [serviceNotes, setServiceNotes] = useState<InvoiceNoteLine[]>([])
  const [allocations, setAllocations] = useState<PassengerBillingAllocationView[]>([])
  const [segments, setSegments] = useState<SegmentBillingView[]>([])
  const [billingScope, setBillingScope] = useState<'segment' | 'passenger'>('segment')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [loadingServices, setLoadingServices] = useState(false)
  const [folio, setFolio] = useState('')
  const [uuid, setUuid] = useState('')
  const [issuedAt, setIssuedAt] = useState(localDate())
  const [dueAt, setDueAt] = useState('')
  const [dueDateReason, setDueDateReason] = useState('')
  const collectionDates = billingScope === 'segment'
    ? segments.filter(row => selected.has(row.serviceId)).map(row => ({ id: row.serviceId, folio: row.reservationFolio, dueAt: row.scheduledCollectionAt }))
    : [
      ...allocations.filter(row => selected.has(row.id)).map(row => ({ id: row.serviceId, folio: row.reservationFolio, dueAt: row.scheduledCollectionAt })),
      ...services.filter(row => selected.has(row.id)).map(row => ({ id: row.id, folio: row.reservation.folio, dueAt: row.scheduledCollectionAt })),
      ...serviceNotes.filter(row => selected.has(row.id)).flatMap(row => row.lines.map(line => ({ id: line.serviceId, folio: line.reservationFolio, dueAt: line.service?.scheduledCollectionAt }))),
    ]
  const selectedDates = [...new Map(collectionDates.map(row => [row.id, row])).values()]
  const suggestedDueAt = commonCollectionDate(selectedDates.map(row => row.dueAt)) ?? ''
  const selectionKey = [...selected].sort().join(',')
  useEffect(() => { setDueAt(suggestedDueAt); setDueDateReason('') }, [selectionKey, suggestedDueAt])
  const needsDueReason = !suggestedDueAt || dueAt !== suggestedDueAt
  const [pdfUrl, setPdfUrl] = useState('')
  const [xmlUrl, setXmlUrl] = useState('')
  const [notes, setNotes] = useState('')
  const [recipientType, setRecipientType] = useState<'client' | 'passenger'>('client')
  const [responsibleType, setResponsibleType] = useState<'client' | 'passenger'>('client')
  const [documentType, setDocumentType] = useState<'invoice' | 'credit_note'>('invoice')
  const [relatedInvoiceId, setRelatedInvoiceId] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { onBusyChange?.(busy); return () => onBusyChange?.(false) }, [busy, onBusyChange])
  const [error, setError] = useState('')

  useEffect(() => {
    setLoadingServices(true)
    setError('')
    Promise.all([
      clientId ? api.invoices.uninvoicedNotes(clientId) : Promise.resolve({ notes: [] }),
      clientId ? api.invoices.uninvoicedServices(clientId) : Promise.resolve({ services: [] }),
      api.invoices.uninvoicedAllocations(clientId || undefined),
      clientId ? api.invoices.segmentAvailability(clientId) : Promise.resolve({ segments: [] as SegmentBillingView[] }),
    ])
      .then(([noteResult, serviceResult, allocationResult, segmentResult]) => {
        setServiceNotes(noteResult.notes.filter(row => !accountScope || accountScope.noteIds.includes(row.id)))
        setServices(serviceResult.services.filter(row => !accountScope || accountScope.reservationIds.includes(row.reservation.id)))
        setAllocations(allocationResult.allocations.filter(row => !accountScope || row.itineraryId === accountScope.itineraryId))
        setSegments(segmentResult.segments.filter(row => !accountScope || row.itineraryId === accountScope.itineraryId))
        setSelected(new Set())
      })
      .catch(e => {
        setServices([])
        setServiceNotes([])
        setAllocations([])
        setSegments([])
        setError(`No se pudieron cargar los conceptos facturables: ${(e as Error).message}`)
      })
      .finally(() => setLoadingServices(false))
  }, [clientId])

  function changeClient(value: string) {
    setClientId(value)
    setSelected(new Set())
  }

  function changeIssuedAt(value: string) {
    setIssuedAt(value)
  }

  const total = useMemo(
    () => billingScope === 'segment'
      ? segments.filter(row => selected.has(row.serviceId)).reduce((sum, row) => sum + parseFloat(row.invoicePending), 0)
      : allocations.filter(row => selected.has(row.id)).reduce((sum, row) => sum + parseFloat(row.invoicePending), 0)
        + serviceNotes.filter(note => selected.has(note.id)).reduce((sum, note) => sum + parseFloat(note.total), 0)
        + services.filter(s => selected.has(s.id)).reduce((sum, s) => sum + parseFloat(s.total), 0),
    [allocations, billingScope, segments, serviceNotes, services, selected],
  )
  const selectedSubjectKey = allocations.find(row => selected.has(row.id))?.subjectKey ?? null
  const selectedAllocation = allocations.find(row => selected.has(row.id)) ?? null

  useEffect(() => {
    if (selected.size === 0) return
    setDocumentType(total < -0.005 ? 'credit_note' : 'invoice')
  }, [selected.size, total])

  function toggle(id: string) {
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else {
        const allocation = allocations.find(row => row.id === id)
        if (allocation) {
          allocations.filter(row => row.subjectKey !== allocation.subjectKey).forEach(row => next.delete(row.id))
          serviceNotes.forEach(row => next.delete(row.id))
          services.forEach(row => next.delete(row.id))
        } else {
          allocations.forEach(row => next.delete(row.id))
        }
        next.add(id)
      }
      return next
    })
  }

  async function submit() {
    const selectedSegments = segments.filter(row => selected.has(row.serviceId))
    const selectedAllocations = allocations.filter(row => selected.has(row.id))
    if (selected.size === 0) {
      setError('Selecciona al menos un cargo.')
      return
    }
    if (documentType === 'invoice' && (!dueAt || (needsDueReason && dueDateReason.trim().length < 5))) {
      setError('Defina la fecha límite de pago y, si no coincide con los cargos, el motivo o acuerdo.'); return
    }
    if (billingScope === 'segment') {
      if (!clientId) { setError('Seleccione la empresa responsable del tramo completo.'); return }
      if (selectedSegments.some(row => !row.invoiceEligible)) {
        setError('Uno de los tramos tiene cobertura parcial y no puede facturarse como tramo completo.'); return
      }
    } else if (selectedAllocations.length > 0) {
      const subjectKeys = new Set(selectedAllocations.map(row => row.subjectKey))
      if (subjectKeys.size !== 1) { setError('Cada factura debe corresponder a un solo pasajero.'); return }
      const passengerId = selectedAllocations[0]?.passengerId
      if ((recipientType === 'passenger' || responsibleType === 'passenger') && !passengerId) {
        setError('Vincule el pasajero seleccionado al padrón antes de usarlo como receptor o responsable.'); return
      }
      if ((recipientType === 'client' || responsibleType === 'client') && !clientId) {
        setError('Seleccione la empresa receptora o responsable.'); return
      }
      if (documentType === 'credit_note' && !(relatedInvoiceId.trim() || selectedAllocations[0]?.relatedInvoiceIds[0])) {
        setError('La Nota de crédito debe relacionarse con una factura previa del mismo pasajero.'); return
      }
    } else if (!clientId) {
      setError('Los registros históricos requieren una empresa.'); return
    }
    setBusy(true); setError('')
    try {
      await api.invoices.create({
        billingScope,
        clientId: clientId || undefined,
        allocationIds: selectedAllocations.map(row => row.id),
        serviceIds: billingScope === 'segment'
          ? selectedSegments.map(row => row.serviceId)
          : services.filter(service => selected.has(service.id)).map(service => service.id),
        recipient: billingScope === 'segment'
          ? { type: 'client', id: clientId }
          : selectedAllocations.length > 0 ? { type: recipientType, id: recipientType === 'client' ? clientId : selectedAllocations[0]!.passengerId } : undefined,
        responsible: billingScope === 'segment'
          ? { type: 'client', id: clientId }
          : selectedAllocations.length > 0 ? { type: responsibleType, id: responsibleType === 'client' ? clientId : selectedAllocations[0]!.passengerId } : undefined,
        documentType,
        relatedInvoiceId: documentType === 'credit_note' ? relatedInvoiceId.trim() || selectedAllocations[0]?.relatedInvoiceIds[0] : undefined,
        noteIds: serviceNotes.filter(note => selected.has(note.id)).map(note => note.id),
        folio: folio.trim() || undefined,
        uuid: uuid.trim() || undefined,
        issuedAt: toIso(issuedAt),
        dueAt: documentType === 'invoice'
          ? !needsDueReason && selectedDates.every(row => row.dueAt === selectedDates[0]?.dueAt)
            ? selectedDates[0]!.dueAt!
            : businessDayRange(dueAt).to.toISOString()
          : undefined,
        dueDateReason: documentType === 'invoice' && needsDueReason ? dueDateReason.trim() : undefined,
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
    <FinancialPanel embedded={embedded} title="Registrar factura / CFDI" onClose={() => { if (!busy) onClose() }} size="xl">
      {error && <p className="mb-4 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-500">{error}</p>}
      <div className="space-y-4">
        <div className="rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-800">
          DIVOC registra el documento generado por el sistema fiscal externo. Si todavía no cuenta con UUID, se guardará como borrador y no se considerará un CFDI emitido.
        </div>
        <div>
          <p className="mb-2 text-xs font-medium text-slate-500">Alcance de la factura</p>
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
            {(['segment', 'passenger'] as const).map(scope => (
              <button key={scope} type="button" onClick={() => { setBillingScope(scope); setSelected(new Set()); setDocumentType('invoice') }}
                className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${billingScope === scope ? 'bg-white text-divoc-ink shadow-sm' : 'text-slate-500'}`}>
                {scope === 'segment' ? 'Tramo completo' : 'Por pasajero'}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {billingScope === 'segment'
              ? 'Genera una sola cuenta empresarial por uno o varios tramos completos.'
              : 'Genera una cuenta independiente para las participaciones de un pasajero.'}
          </p>
        </div>
        <div>
          <label className={label} htmlFor="invoice-client">Empresa receptora o responsable</label>
          <select id="invoice-client" className={input} value={clientId} onChange={e => changeClient(e.target.value)} disabled={Boolean(accountScope?.clientId) || clientsLoading || Boolean(clientsError)}>
            <option value="">{clientsLoading ? 'Cargando clientes…' : '— Seleccionar —'}</option>
            {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          {clientsError && <p className="mt-1 text-xs text-red-500">{clientsError}</p>}
        </div>

        {(
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-content-secondary">
              {billingScope === 'segment' ? 'Tramos completos pendientes de facturar' : 'Cargos tramo-pasajero pendientes de facturar'}
            </p>
            {loadingServices ? (
              <p className="py-4 text-center text-sm text-content-secondary">Cargando…</p>
            ) : billingScope === 'segment' ? (
              !clientId ? (
                <p className="py-4 text-center text-sm text-content-secondary">Seleccione primero la empresa responsable.</p>
              ) : segments.length === 0 ? (
                <p className="py-4 text-center text-sm text-content-secondary">No hay tramos completos pendientes para esta empresa.</p>
              ) : (
                <div className="max-h-56 space-y-1.5 overflow-y-auto">
                  {segments.map(row => (
                    <label key={row.serviceId} className={`flex items-center gap-3 rounded-lg bg-white px-3 py-2 text-sm ${row.invoiceEligible ? 'hover:ring-1 hover:ring-divoc-gold/40' : 'opacity-60'}`}>
                      <input type="checkbox" checked={selected.has(row.serviceId)} disabled={!row.invoiceEligible}
                        onChange={() => setSelected(current => { const next = new Set(current); next.has(row.serviceId) ? next.delete(row.serviceId) : next.add(row.serviceId); return next })} />
                      <span className="flex-1 truncate">
                        <span className="font-mono text-xs text-content-secondary">T{row.sequence} · {row.reservationFolio}</span>
                        <span className="ml-2 text-divoc-ink">{row.passengerCount} pasajero{row.passengerCount === 1 ? '' : 's'}</span>
                        <span className="ml-2 text-xs text-content-secondary">{fmt.date(row.scheduledAt)}</span>
                        {!row.invoiceEligible && <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">Cobertura parcial; cancele primero</span>}
                        {row.paymentType === 'direct' && row.paidAt && <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">Cobro directo · liquidado</span>}
                      </span>
                      <span className="font-semibold text-divoc-ink">{fmt.currencyDecimal(row.invoicePending)}</span>
                    </label>
                  ))}
                </div>
              )
            ) : allocations.length === 0 && serviceNotes.length === 0 && services.length === 0 ? (
              <p className="py-4 text-center text-sm text-content-secondary">No hay cargos pendientes con este filtro.</p>
            ) : (
              <div className="max-h-48 space-y-1.5 overflow-y-auto">
                {allocations.map(row => (
                  <label key={row.id} className={`flex items-center gap-3 rounded-lg bg-white px-3 py-2 text-sm hover:ring-1 hover:ring-divoc-gold/40 ${selectedSubjectKey && selectedSubjectKey !== row.subjectKey ? 'opacity-40' : ''}`}>
                    <input type="checkbox" checked={selected.has(row.id)} disabled={Boolean(selectedSubjectKey && selectedSubjectKey !== row.subjectKey)} onChange={() => toggle(row.id)} />
                    <span className="flex-1 truncate">
                      <span className="font-medium text-divoc-ink">{row.passengerName}</span>
                      <span className="ml-2 font-mono text-xs text-content-secondary">{row.reservationFolio}</span>
                      <span className="ml-2 text-xs text-content-secondary">{fmt.date(row.scheduledAt)}</span>
                      {row.paymentType === 'direct' && row.paidAt && (
                        <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">Cobro directo · liquidado</span>
                      )}
                    </span>
                    <span className="font-semibold text-divoc-ink">{fmt.currencyDecimal(row.invoicePending)}</span>
                  </label>
                ))}
                {(serviceNotes.length > 0 || services.length > 0) && <p className="px-1 pt-2 text-[11px] font-semibold uppercase text-content-secondary">Compatibilidad histórica</p>}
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

        {selectedAllocation && (
          <div className="grid grid-cols-2 gap-4 rounded-xl border border-blue-100 bg-blue-50/40 p-3">
            <div>
              <label className={label} htmlFor="invoice-recipient-type">Receptor del documento</label>
              <select id="invoice-recipient-type" className={input} value={recipientType} onChange={event => setRecipientType(event.target.value as 'client' | 'passenger')}>
                <option value="client" disabled={!clientId}>Empresa</option>
                <option value="passenger" disabled={!selectedAllocation.passengerId}>Pasajero: {selectedAllocation.passengerName}</option>
              </select>
            </div>
            <div>
              <label className={label} htmlFor="invoice-responsible-type">Responsable del saldo</label>
              <select id="invoice-responsible-type" className={input} value={responsibleType} onChange={event => setResponsibleType(event.target.value as 'client' | 'passenger')}>
                <option value="client" disabled={!clientId}>Empresa</option>
                <option value="passenger" disabled={!selectedAllocation.passengerId}>Pasajero: {selectedAllocation.passengerName}</option>
              </select>
            </div>
            <div>
              <label className={label} htmlFor="invoice-document-type">Tipo de documento</label>
              <select id="invoice-document-type" className={input} value={documentType} onChange={event => setDocumentType(event.target.value as 'invoice' | 'credit_note')}>
                <option value="invoice" disabled={total < -0.005}>Factura</option>
                <option value="credit_note" disabled={total >= -0.005}>Nota de crédito</option>
              </select>
              <p className="mt-1 text-[11px] text-slate-500">Los saldos positivos se facturan; los ajustes negativos generan una Nota de crédito relacionada.</p>
            </div>
            {documentType === 'credit_note' && (
              <div>
                <label className={label} htmlFor="invoice-related">ID de factura relacionada *</label>
                {selectedAllocation.relatedInvoiceIds.length > 0 ? (
                  <select id="invoice-related" className={input} value={relatedInvoiceId || selectedAllocation.relatedInvoiceIds[0]} onChange={event => setRelatedInvoiceId(event.target.value)}>
                    {selectedAllocation.relatedInvoiceIds.map(id => <option key={id} value={id}>{id}</option>)}
                  </select>
                ) : (
                  <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">No hay una factura previa relacionada disponible para este ajuste.</p>
                )}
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
          {documentType === 'invoice' && <div>
            <label className={label} htmlFor="invoice-due-at">Fecha límite de pago *</label>
            <input id="invoice-due-at" type="date" className={input} value={dueAt} onChange={e => setDueAt(e.target.value)} />
          </div>}
          {documentType === 'invoice' && selectedDates.length > 0 && <div className="col-span-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
            <p>Facturar después no reinicia el crédito. Vencimientos registrados por tramo:</p>
            <ul className="mt-2 space-y-1">{selectedDates.map((row, index) => <li key={row.id ?? index}>
              {row.folio}: {row.dueAt ? businessDateKey(row.dueAt) : 'Fecha por definir'}
            </li>)}</ul>
            {needsDueReason && <div className="mt-3">
              <label className={label} htmlFor="invoice-due-reason">Motivo o acuerdo de la fecha del documento *</label>
              <input id="invoice-due-reason" className={input} maxLength={500} value={dueDateReason} onChange={e => setDueDateReason(e.target.value)} />
              <p className="mt-1">Esta fecha queda documentada; conserva los vencimientos originales de los tramos.</p>
            </div>}
          </div>}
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
          <button onClick={onClose} disabled={busy} className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm text-slate-600 hover:border-slate-300 disabled:opacity-40">Cancelar</button>
          <button onClick={submit} disabled={busy || selected.size === 0}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-divoc-gold to-divoc-gold-2 px-5 py-2.5 text-sm font-semibold text-divoc-navy disabled:opacity-50">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {uuid.trim() ? 'Registrar CFDI emitido' : 'Guardar borrador'}
          </button>
        </div>
      </div>
    </FinancialPanel>
  )
}

// ---------- Invoice Detail Modal ----------

export function InvoiceModal({ id, onClose, onUpdated, embedded = false, onBusyChange, initialAction, accountFolio }: { id: string; onClose: () => void; onUpdated: () => void; embedded?: boolean; onBusyChange?: (busy: boolean) => void; initialAction?: 'payment' | 'reconciliation'; accountFolio?: string }) {
  const [invoice, setInvoice] = useState<InvoiceDetail | null>(null)
  // UX-051: changing an invoice status moves receivables and cannot be undone from
  // this screen, so it is confirmed first.
  const [pendingAction, setPendingAction] = useState<'overdue' | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  useEffect(() => { onBusyChange?.(busy); return () => onBusyChange?.(false) }, [busy, onBusyChange])
  const [error, setError] = useState('')
  const [showReminder, setShowReminder] = useState(false)
  const [reminderChannel, setReminderChannel] = useState<typeof REMINDER_CHANNELS[number]>('email')
  const [reminderNotes, setReminderNotes] = useState('')
  const [evidenceNotes, setEvidenceNotes] = useState('')
  const [showPayment, setShowPayment] = useState(false)
  const [showReconciliation, setShowReconciliation] = useState(false)
  const actionApplied = useRef(false)
  const paymentsHeading = useRef<HTMLParagraphElement>(null)
  const [paymentAmount, setPaymentAmount] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<(typeof DIRECT_PAYMENT_METHODS)[number]>('transfer')
  const [paymentReference, setPaymentReference] = useState('')
  const [paymentDate, setPaymentDate] = useState(localDate())
  const [paymentNotes, setPaymentNotes] = useState('')
  const [paymentIdempotencyKey, setPaymentIdempotencyKey] = useState(() => crypto.randomUUID())
  const [fiscalFolio, setFiscalFolio] = useState('')
  const [fiscalUuid, setFiscalUuid] = useState('')
  const [fiscalPdfUrl, setFiscalPdfUrl] = useState('')
  const [fiscalXmlUrl, setFiscalXmlUrl] = useState('')

  const load = useCallback(() => {
    setLoading(true)
    api.invoices.get(id).then(r => {
      setInvoice(r.invoice)
      setEvidenceNotes(r.invoice.evidenceNotes ?? '')
      setPaymentAmount((Number(r.invoice.amount) - Number(r.invoice.amountPaid)).toFixed(2))
      setFiscalFolio(r.invoice.folio ?? '')
      setFiscalUuid(r.invoice.uuid ?? '')
      setFiscalPdfUrl(r.invoice.pdfUrl ?? '')
      setFiscalXmlUrl(r.invoice.xmlUrl ?? '')
      setLoading(false)
    }).catch(e => { setInvoice(null); setError(e.message); setLoading(false) })
  }, [id])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    if (!invoice || !initialAction || actionApplied.current) return
    actionApplied.current = true
    const ordinary = invoice.documentType === 'invoice' && ['standard', 'final'].includes(invoice.purpose)
      && ['emitted', 'overdue', 'paid'].includes(invoice.status) && invoice.currency === 'MXN'
    if (!ordinary) { setError('Este documento no admite este cobro ordinario. Revise su tipo, moneda y estado en el detalle.'); return }
    if (initialAction === 'payment') {
      if (invoice.status === 'paid' && (!invoice.lines.length || invoice.paymentApplications.some(a => a.passengerChargeId == null))) { setError('La factura está liquidada. Consulte sus pagos registrados.'); return }
      setShowPayment(true)
    } else if (invoice.lines.length && (invoice.paymentApplications.some(a => a.passengerChargeId == null) || !!invoice.paymentReconciliations?.length)) {
      setShowReconciliation(true)
    } else setError('No hay abonos sin atribuir que puedan conciliarse aquí. Consulte los destinos y el historial registrados.')
  }, [invoice, initialAction])

  useEffect(() => {
    if (loading || (!showPayment && !showReconciliation)) return
    paymentsHeading.current?.scrollIntoView({ block: 'start' })
    paymentsHeading.current?.focus({ preventScroll: true })
  }, [loading, showPayment, showReconciliation])

  async function recordPayment() {
    const amount = Number(paymentAmount)
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Capture un importe de pago mayor a cero.')
      return
    }
    setBusy(true); setError('')
    try {
      await api.invoices.recordPayment(id, {
        idempotencyKey: paymentIdempotencyKey,
        amount,
        method: paymentMethod,
        reference: paymentReference.trim() || undefined,
        receivedAt: toIso(paymentDate),
        notes: paymentNotes.trim() || undefined,
      })
      setShowPayment(false)
      setPaymentReference('')
      setPaymentNotes('')
      setPaymentIdempotencyKey(crypto.randomUUID())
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

  async function emitDraft() {
    if (!fiscalUuid.trim()) {
      setError('Capture el UUID fiscal para registrar el CFDI como emitido.')
      return
    }
    setBusy(true); setError('')
    try {
      await api.invoices.update(id, {
        status: invoice?.documentType === 'credit_note'
          ? 'emitted'
          : Number(invoice?.amountPaid ?? 0) >= Number(invoice?.amount ?? 0) ? 'paid' : 'emitted',
        folio: fiscalFolio.trim() || null,
        uuid: fiscalUuid.trim(),
        pdfUrl: fiscalPdfUrl.trim() || null,
        xmlUrl: fiscalXmlUrl.trim() || null,
      })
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

  if (loading) return <FinancialPanel embedded={embedded} title="Factura" onClose={onClose}><p className="py-12 text-center text-sm text-content-secondary">Cargando…</p></FinancialPanel>
  if (!invoice) return <FinancialPanel embedded={embedded} title="Error" onClose={onClose}><p role="alert" className="text-sm text-red-500">{error}</p><button className="mt-3 rounded-lg border px-3 py-2 text-sm" onClick={() => { setError(''); load() }}>Reintentar factura</button></FinancialPanel>

  const input = 'w-full text-sm border border-line-control rounded-xl px-3 py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 text-divoc-ink'
  const label = 'block text-xs font-medium text-slate-500 mb-1'
  const balance = Number(invoice.amount) - Number(invoice.amountPaid)
  const advanceApplications = invoice.paymentApplications.filter(application => ['advance', 'historical'].includes(application.payment.kind))
  const responsibleName = invoice.client?.name ?? invoice.responsiblePassenger?.name ?? invoice.recipientName ?? 'Cuenta personal'
  type ConsolidatedInvoiceLine = {
    id: string; serviceId: string; reservationFolio: string; scheduledAt: string
    pickup: string; dropoff: string; total: number; passengerNames: Set<string>
  }
  const consolidatedLines = [...invoice.lines.reduce((groups, line) => {
    const current = groups.get(line.serviceId)
    if (current) {
      current.total += Number(line.total)
      current.passengerNames.add(line.passengerName)
    } else {
      groups.set(line.serviceId, {
        id: line.id, serviceId: line.serviceId, reservationFolio: line.reservationFolio,
        scheduledAt: line.scheduledAt, pickup: line.pickup, dropoff: line.dropoff,
        total: Number(line.total), passengerNames: new Set([line.passengerName]),
      })
    }
    return groups
  }, new Map<string, ConsolidatedInvoiceLine>()).values()]

  return (
    <FinancialPanel embedded={embedded} title={`${invoice.documentType === 'credit_note' ? 'Nota de crédito' : FISCAL_PURPOSE_LABELS[invoice.purpose]} ${invoice.folio ?? invoice.id.slice(0, 8)}`} onClose={onClose} size="xl">
      {error && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
          <AlertCircle className="h-4 w-4 shrink-0" /> {error}
        </div>
      )}

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <StatusBadge status={invoice.isOverdue ? 'overdue' : invoice.status} variant="invoice" />
        <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">{FISCAL_PURPOSE_LABELS[invoice.purpose]}</span>
        <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">{invoice.billingScope === 'segment' ? 'Tramo completo' : 'Por pasajero'}</span>
        <span className="text-sm text-slate-500">{responsibleName}</span>
        {invoice.subjectPassengerName && <span className="text-sm font-medium text-divoc-ink">Pasajero: {invoice.subjectPassengerName}</span>}
        {invoice.uuid && <span className="font-mono text-xs text-content-secondary">UUID: {invoice.uuid}</span>}
      </div>

      {invoice.status === 'draft' && (
        <div className="mb-6 rounded-xl border border-blue-200 bg-blue-50/50 p-4">
          <p className="text-sm font-semibold text-blue-900">Completar registro fiscal</p>
          <p className="mt-1 text-xs text-blue-700">Este registro todavía es un borrador. Capture el UUID entregado por el PAC para marcarlo como CFDI emitido.</p>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <div><label className={label} htmlFor="draft-folio">Folio fiscal</label><input id="draft-folio" className={input} value={fiscalFolio} onChange={event => setFiscalFolio(event.target.value)} /></div>
            <div><label className={label} htmlFor="draft-uuid">UUID CFDI *</label><input id="draft-uuid" className={input} value={fiscalUuid} onChange={event => setFiscalUuid(event.target.value)} /></div>
            <div><label className={label} htmlFor="draft-pdf">URL del PDF</label><input id="draft-pdf" className={input} value={fiscalPdfUrl} onChange={event => setFiscalPdfUrl(event.target.value)} /></div>
            <div><label className={label} htmlFor="draft-xml">URL del XML</label><input id="draft-xml" className={input} value={fiscalXmlUrl} onChange={event => setFiscalXmlUrl(event.target.value)} /></div>
          </div>
          <div className="mt-3 flex justify-end">
            <button onClick={emitDraft} disabled={busy || !fiscalUuid.trim()} className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">
              {busy ? 'Registrando…' : 'Registrar CFDI emitido'}
            </button>
          </div>
        </div>
      )}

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
          <p className="font-medium text-divoc-ink">{invoice.dueAt ? fmt.date(invoice.dueAt) : 'No aplica'}</p>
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
          {invoice.lines.length === 0 && invoice.serviceNotes.length === 0 && invoice.services.length === 0 && (
            <p className="text-xs text-content-secondary">Esta factura no tiene Notas ni servicios vinculados.</p>
          )}
          {invoice.lines.filter((row, index, all) => row.foraneoPricing && all.findIndex(other => other.serviceId === row.serviceId) === index).map(row => <ForaneoPricingDetails key={row.id} pricing={row.foraneoPricing} title={`Desglose total del tramo ${row.reservationFolio}`} />)}
          {(invoice.billingScope === 'segment' ? consolidatedLines : invoice.lines).map(line => (
            <div key={line.id} className="flex items-center justify-between gap-3 text-sm">
              <span className="min-w-0 text-slate-600">
                <span className="font-mono text-xs text-content-secondary">{line.reservationFolio}</span>
                <span className="ml-2">{'passengerNames' in line ? `${line.passengerNames.size} pasajero${line.passengerNames.size === 1 ? '' : 's'}` : line.passengerName}</span>
                <span className="ml-2 text-xs text-content-secondary">{fmt.date(line.scheduledAt)} · {line.pickup} → {line.dropoff}</span>
              </span>
              <span className="font-medium text-divoc-ink">{fmt.currencyDecimal(line.total)}</span>
            </div>
          ))}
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
        <div className="mb-3 flex items-center justify-between gap-3">
          <p ref={paymentsHeading} tabIndex={-1} className="text-sm font-semibold text-divoc-ink">Pagos registrados</p>
          {invoice.documentType === 'invoice' && ['standard', 'final'].includes(invoice.purpose) && invoice.status !== 'paid' && invoice.status !== 'cancelled' && invoice.status !== 'draft' && (
            <button onClick={() => { setShowPayment(value => !value); setShowReconciliation(false) }} disabled={busy}
              className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">
              Registrar pago
            </button>
          )}
        </div>
        {accountFolio && <p className="mb-3 rounded-lg bg-blue-50 p-3 text-sm text-blue-900">Está en la cuenta {accountFolio}. Este cobro corresponde a la factura completa y puede cubrir otras cuentas; confirme los destinos del reparto.</p>}
        {invoice.documentType === 'invoice' && ['emitted', 'overdue', 'paid'].includes(invoice.status) && invoice.lines.length > 0
          && (invoice.paymentApplications.some(a => a.passengerChargeId == null) || !!invoice.paymentReconciliations?.length) && (
          <button disabled={busy} className="mb-3 rounded-lg border border-amber-300 px-3 py-2 text-sm" onClick={() => { setShowReconciliation(v => !v); setShowPayment(false) }}>Revisar conciliación de abonos</button>
        )}
        {showReconciliation && <InvoicePaymentReconciliationPanel invoiceId={id} onBusyChange={setBusy} onCancel={() => setShowReconciliation(false)}
          onSaved={() => { setShowReconciliation(false); load(); onUpdated() }} />}
        {invoice.paymentReconciliations?.map(r => <p key={r.id} className="mb-3 break-words text-xs text-slate-600">Conciliado por {r.actorName} · {fmt.datetime(r.createdAt)} · {r.reason}</p>)}
        {showPayment && invoice.lines.length > 0 && invoice.paymentApplications.every(a => a.passengerChargeId != null) ? (
          <InvoicePaymentAllocationPanel invoiceId={id} balance={balance} onBusyChange={setBusy} onCancel={() => setShowPayment(false)} onSaved={() => { setShowPayment(false); load(); onUpdated() }} />
        ) : showPayment && (
          <div className="mb-4 grid gap-3 rounded-xl border border-emerald-200 bg-white p-3 md:grid-cols-2">
            <p className="text-sm text-amber-800 md:col-span-2">Esta factura tiene cargos o abonos anteriores pendientes de conciliación. El pago se registrará en la factura sin repartirlo entre cuentas.</p>
            <div>
              <label className={label} htmlFor="invoice-payment-amount">Importe *</label>
              <input id="invoice-payment-amount" type="number" min="0.01" step="0.01" max={Math.max(0, balance)} className={input}
                value={paymentAmount} onChange={event => setPaymentAmount(event.target.value)} />
              <p className="mt-1 text-[11px] text-slate-500">Saldo disponible: {fmt.currencyDecimal(balance)}</p>
            </div>
            <div>
              <label className={label} htmlFor="invoice-payment-method">Forma de pago *</label>
              <select id="invoice-payment-method" className={input} value={paymentMethod}
                onChange={event => setPaymentMethod(event.target.value as typeof paymentMethod)}>
                {DIRECT_PAYMENT_METHODS.map(method => <option key={method} value={method}>{PAYMENT_METHOD_LABELS[method]}</option>)}
              </select>
            </div>
            <div>
              <label className={label} htmlFor="invoice-payment-date">Fecha recibida *</label>
              <input id="invoice-payment-date" type="date" className={input} value={paymentDate} onChange={event => setPaymentDate(event.target.value)} />
            </div>
            <div>
              <label className={label} htmlFor="invoice-payment-reference">Referencia</label>
              <input id="invoice-payment-reference" className={input} value={paymentReference} onChange={event => setPaymentReference(event.target.value)} placeholder="Transferencia, recibo, terminal…" />
            </div>
            <div className="md:col-span-2">
              <label className={label} htmlFor="invoice-payment-notes">Notas</label>
              <textarea id="invoice-payment-notes" rows={2} className={`${input} resize-none`} value={paymentNotes} onChange={event => setPaymentNotes(event.target.value)} />
            </div>
            <div className="flex justify-end gap-2 md:col-span-2">
              <button onClick={() => setShowPayment(false)} disabled={busy} className="rounded-lg border border-slate-200 px-3 py-2 text-xs">Cancelar</button>
              <button onClick={recordPayment} disabled={busy || !paymentAmount} className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">
                {busy ? 'Registrando…' : 'Confirmar pago sin reparto'}
              </button>
            </div>
          </div>
        )}
        {invoice.payments.length === 0 && advanceApplications.length === 0 ? (
          <p className="text-xs text-content-secondary">{Number(invoice.amountPaid) > 0 ? 'El saldo proviene de un cobro directo o de un registro histórico sin desglose.' : 'Sin pagos registrados.'}</p>
        ) : (
          <div className="space-y-2">
            {advanceApplications.map(application => (
              <div key={application.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-100 bg-amber-50/60 px-3 py-2 text-sm">
                <div>
                  <span className="text-amber-900">{application.payment.kind === 'historical' ? 'Cobro histórico aplicado' : 'Anticipo aplicado'} · {fmt.datetime(application.payment.receivedAt)} · {PAYMENT_LABELS[application.payment.method] ?? application.payment.method}</span>
                  {application.payment.paymentRequest && <span className="ml-2 font-mono text-xs text-amber-700">{application.payment.paymentRequest.folio}</span>}
                  {application.payment.reference && <span className="ml-2 font-mono text-xs text-content-secondary">{application.payment.reference}</span>}
                </div>
                <span className="font-medium text-amber-900">{fmt.currencyDecimal(application.amount)}</span>
              </div>
            ))}
            {invoice.payments.map(payment => (
              <div key={payment.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <div>
                  <span className="text-slate-600">{fmt.datetime(payment.receivedAt)} · {PAYMENT_LABELS[payment.method] ?? payment.method}</span>
                  {payment.reference && <span className="ml-2 font-mono text-xs text-content-secondary">{payment.reference}</span>}
                  {payment.notes && <p className="text-xs text-content-secondary">{payment.notes}</p>}
                  {invoice.paymentApplications.filter(a => a.payment.id === payment.id && a.passengerChargeId).map(a => {
                    const line = invoice.lines.find(l => l.passengerChargeId === a.passengerChargeId)
                    return <p key={a.id} className="text-xs text-content-secondary">Aplicado a {line?.reservationFolio ?? 'cargo registrado'} · {line?.passengerName}: {fmt.currencyDecimal(a.amount)}</p>
                  })}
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
        {invoice.documentType === 'invoice' && invoice.status === 'emitted' && (
          <button onClick={() => setPendingAction('overdue')} disabled={busy}
            className="rounded-xl border border-red-200 px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50">
            Marcar vencida
          </button>
        )}
      </div>

      {pendingAction === 'overdue' && (
        <ConfirmDialog
          title="Marcar la factura como vencida"
          description={`La factura ${invoice.folio ?? invoice.id.slice(0, 8)} de ${responsibleName} quedará registrada como vencida y entrará al seguimiento de cobranza. Esta acción no se revierte desde esta pantalla.`}
          confirmLabel="Marcar vencida"
          busy={busy}
          onCancel={() => setPendingAction(null)}
          onConfirm={() => { setPendingAction(null); markOverdue() }}
        />
      )}
    </FinancialPanel>
  )
}

// ---------- Page ----------
const followUpLabels = { draft: 'Borradores', overdue: 'Vencidos', pending: 'Por vencer', undated: 'Sin fecha' } as const
const followUpActions = { draft: 'Completar borrador', overdue: 'Revisar cobro', pending: 'Consultar cobro', undated: 'Revisar fecha' } as const

export default function Facturacion() {
  const connectionState = useOpsConnectionState()
  const [result, setResult] = useState<(Paginated<InvoiceSummary> & { followUpSummary?: InvoiceFollowUpSummary }) | null>(null)
  const [followUp, setFollowUp] = useState<InvoiceFollowUp | ''>('all')
  const requestId = useRef(0)
  const [clients, setClients] = useState<ClientSummary[]>([])
  const [clientsLoading, setClientsLoading] = useState(true)
  const [clientsError, setClientsError] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedInvoice = searchParams.get('invoice')
  const selectedId = requestedInvoice && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestedInvoice) ? requestedInvoice : null
  const setSelectedId = (id: string | null) => setSearchParams(current => {
    const next = new URLSearchParams(current)
    if (id) next.set('invoice', id)
    else next.delete('invoice')
    return next
  }, { replace: id === null })
  const [showNew, setShowNew] = useState(false)

  const load = useCallback(() => {
    const current = ++requestId.current
    setLoading(true); setError('')
    const params: Record<string, string | number> = { page, limit: 20 }
    if (status) params.status = status
    if (followUp) params.followUp = followUp
    api.invoices.list(params)
      .then(value => { if (current === requestId.current) setResult(value) })
      .catch(e => { if (current === requestId.current) setError(e.message) })
      .finally(() => { if (current === requestId.current) setLoading(false) })
  }, [status, page, followUp])

  useEffect(() => { load() }, [load])
  useRealtimeRefresh(['invoices', 'payments', 'service-notes', 'clients'], load, { connectionState })
  useEffect(() => {
    setClientsLoading(true)
    api.clients.list({ active: 'true', limit: 100 })
      .then(r => setClients(r.data))
      .catch(e => setClientsError(`No se pudieron cargar los clientes: ${(e as Error).message}`))
      .finally(() => setClientsLoading(false))
  }, [])

  return (
    <>
      <TopBar title="Facturación" subtitle="Facturación CFDI · Cuentas por cobrar">
        {!followUp && <ExportButtons reportKey="invoices" params={status ? { status } : {}} compact />}
      </TopBar>
      <div className="p-8">
        {requestedInvoice && !selectedId && <p role="alert" className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">El enlace no contiene una factura válida. Seleccione un documento del listado.</p>}
        {followUp && <section aria-label="Pendientes de facturación" className="mb-6 space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="font-semibold">Pendientes de facturación</h2>
          <nav aria-label="Seguimiento de cuentas" className="flex flex-wrap gap-3 text-sm font-semibold text-cyan-800">
            <Link className="underline" to="/invoice?view=unbilled">Cierres sin factura emitida</Link>
            <Link className="underline" to="/invoice?view=reconciliation">Conciliación de cuentas</Link>
          </nav>
          <p className="text-sm text-slate-600">Borradores y cobros de facturas ordinarias o finales. Cada documento se cuenta una vez, aunque incluya varias cuentas.</p>
          {loading ? <p role="status">Actualizando pendientes…</p> : !error && result?.followUpSummary && <>
            <div className="flex flex-wrap gap-2">{Object.entries(followUpLabels).map(([key, label]) => <span key={key} className="rounded-lg bg-slate-100 px-3 py-2 text-sm">{label}: {result.followUpSummary!.counts[key as keyof typeof followUpLabels]}</span>)}</div>
            <div aria-label="Saldo documental del filtro" className="text-sm"><p className="font-semibold">Saldo documental pendiente del filtro · todas las páginas</p>
              {result.followUpSummary.balances.map(row => <p key={row.currency}>{fmt.currencyDecimal(row.outstanding)} {row.currency}</p>)}
              {!result.followUpSummary.balances.length && <p>Sin saldo de facturas emitidas en este filtro.</p>}
            </div>
          </>}
          <p className="text-xs text-slate-500">Los conteos abarcan todas las categorías. El saldo corresponde al filtro seleccionado; excluye borradores y cierres sin factura. No se suma al saldo de Cuenta. Para otros documentos o exportar, seleccione Todos los documentos.</p>
        </section>}

        <div className="mb-6 flex flex-wrap items-center gap-3">
          <select aria-label="Seguimiento documental" value={followUp} onChange={e => { setFollowUp(e.target.value as InvoiceFollowUp | ''); setStatus(''); setPage(1) }} className="max-w-full rounded-xl border border-line-control bg-white px-4 py-2 text-sm">
            <option value="all">Todos los pendientes</option>
            {Object.entries(followUpLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            <option value="">Todos los documentos</option>
          </select>
          {!followUp && <select aria-label="Estado del documento" value={status} onChange={e => { setStatus(e.target.value); setPage(1) }}
            className="rounded-xl border border-line-control bg-white px-4 py-2 text-sm text-divoc-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2">
            <option value="">Todos los estados</option>
            {INVOICE_STATUSES.map(s => <option key={s} value={s}>{INVOICE_STATUS_LABELS[s]}</option>)}
          </select>}
          {result && !loading && !error && <span className="text-xs text-content-secondary">{result.meta.total} documentos</span>}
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
                  {['Folio', 'Cliente', 'Emisión', 'Vencimiento', 'Total del documento', 'Estado', 'Acción'].map(h => (
                    <th key={h} className="whitespace-nowrap px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wide text-content-secondary">{h}</th>
                  ))}
                </tr>
              </thead>
              {loading
                ? <SkeletonRow cols={7} />
                : error
                ? <tbody><tr><td colSpan={7} className="p-8"><ErrorState message={error} onRetry={load} /></td></tr></tbody>
                : !result?.data.length
                ? <EmptyState title={followUp ? 'Sin pendientes en este filtro' : 'Sin facturas'} subtitle="Cambie el filtro para consultar otros documentos." />
                : <tbody className="divide-y divide-slate-50">
                    {result.data.map(inv => (
                      <tr key={inv.id} onClick={() => setSelectedId(inv.id)} className="cursor-pointer transition hover:bg-slate-50">
                        <td className="px-5 py-4 font-mono text-xs text-slate-500">{inv.folio ?? inv.id.slice(0, 8)}</td>
                        <td className="px-5 py-4">
                          <p className="font-medium text-divoc-ink">{inv.client?.name ?? inv.responsiblePassenger?.name ?? inv.recipientName ?? 'Cuenta personal'}</p>
                          <p className="text-xs text-content-secondary">{FISCAL_PURPOSE_LABELS[inv.purpose]} · {inv.billingScope === 'segment' ? 'Tramo completo' : `Pasajero: ${inv.subjectPassengerName ?? 'Sin identificar'}`}</p>
                        </td>
                        <td className="px-5 py-4 text-xs text-slate-500">{fmt.date(inv.issuedAt)}</td>
                        <td className="px-5 py-4 text-xs text-slate-500">{inv.dueAt ? fmt.date(inv.dueAt) : 'Sin fecha registrada'}</td>
                        <td className="px-5 py-4 font-semibold text-divoc-ink">{fmt.currencyDecimal(inv.amount)} {inv.currency}
                          {inv.followUpBalance != null && <p className="mt-1 text-xs font-normal">Pendiente: {fmt.currencyDecimal(inv.followUpBalance)} {inv.currency}</p>}
                        </td>
                        <td className="px-5 py-4">
                          {inv.followUpStatus ? <span className="text-xs font-medium">{followUpLabels[inv.followUpStatus]}</span>
                            : <StatusBadge status={inv.isOverdue ? 'overdue' : inv.status} variant="invoice" />}
                        </td>
                        <td className="px-5 py-4"><button className="whitespace-nowrap rounded-lg border px-3 py-2 text-xs font-semibold" onClick={e => { e.stopPropagation(); setSelectedId(inv.id) }}>{inv.followUpStatus ? followUpActions[inv.followUpStatus] : 'Ver documento'}</button></td>
                      </tr>
                    ))}
                  </tbody>
              }
            </table>
          </div>
        </div>

        {result && !loading && !error && (
          <Pagination page={page} totalPages={result.meta.totalPages} onChange={setPage} />
        )}
      </div>

      {selectedId && (
        <InvoiceModal key={selectedId} id={selectedId} onClose={() => setSelectedId(null)} onUpdated={load} />
      )}
      {showNew && (
        <NewInvoiceModal clients={clients} clientsLoading={clientsLoading} clientsError={clientsError} onClose={() => setShowNew(false)} onCreated={load} />
      )}
    </>
  )
}
