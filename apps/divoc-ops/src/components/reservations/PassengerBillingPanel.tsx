import { useEffect, useMemo, useState } from 'react'
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'
import type { ItineraryView, PassengerBillingAllocationView } from '@divoc/shared-types'

export function BillingStateBadge({ label, tone = 'neutral' }: {
  label: string
  tone?: 'neutral' | 'warning' | 'success' | 'info'
}) {
  const classes = {
    neutral: 'bg-slate-100 text-slate-600',
    warning: 'bg-amber-50 text-amber-700',
    success: 'bg-emerald-50 text-emerald-700',
    info: 'bg-blue-50 text-blue-700',
  }[tone]
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${classes}`}>{label}</span>
}

export default function PassengerBillingPanel({ itinerary, busy, setBusy, setError, onChanged, onGoToBilling, showNoteHistory = true }: {
  itinerary: ItineraryView
  busy: boolean
  setBusy: (value: boolean) => void
  setError: (value: string) => void
  onChanged: () => Promise<void>
  onGoToBilling?: () => void
  showNoteHistory?: boolean
}) {
  const allocations = itinerary.billingAllocations ?? []
  const [billingScope, setBillingScope] = useState<'segment' | 'passenger'>('segment')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [selectedSegments, setSelectedSegments] = useState<Set<string>>(new Set())
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [recipients, setRecipients] = useState<Record<string, 'client' | 'passenger'>>({})

  useEffect(() => {
    setDrafts(Object.fromEntries(allocations.map(row => [row.id, row.total])))
  }, [allocations])

  const byPassenger = useMemo(() => {
    const groups = new Map<string, PassengerBillingAllocationView[]>()
    allocations.forEach(row => groups.set(row.subjectKey, [...(groups.get(row.subjectKey) ?? []), row]))
    return [...groups.entries()]
  }, [allocations])
  const byService = useMemo(() => {
    const groups = new Map<string, PassengerBillingAllocationView[]>()
    allocations.forEach(row => groups.set(row.serviceId, [...(groups.get(row.serviceId) ?? []), row]))
    return groups
  }, [allocations])
  const segmentGroups = useMemo(() => [...byService.entries()].map(([serviceId, rows]) => {
    const total = rows.reduce((sum, row) => sum + Number(row.total), 0)
    const notePending = rows.reduce((sum, row) => sum + Number(row.notePending), 0)
    const invoicePending = rows.reduce((sum, row) => sum + Number(row.invoicePending), 0)
    return {
      serviceId,
      rows,
      first: rows[0]!,
      total,
      notePending,
      invoicePending,
      noteEligible: Math.abs(total) >= 0.005 && rows.every(row => Math.abs(Number(row.notePending) - Number(row.total)) < 0.005),
      invoiceEligible: Math.abs(total) >= 0.005 && rows.every(row => Math.abs(Number(row.invoicePending) - Number(row.total)) < 0.005),
    }
  }), [byService])

  async function saveService(serviceId: string) {
    const rows = byService.get(serviceId) ?? []
    const reason = window.prompt('Motivo del ajuste de distribución:')?.trim()
    if (!reason || reason.length < 3) return
    setBusy(true); setError('')
    try {
      await api.reservations.updatePassengerAllocations(serviceId, rows.map(row => ({
        allocationId: row.id,
        total: Number(drafts[row.id] ?? row.total),
      })), reason)
      await onChanged()
    } catch (error) {
      setError((error as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function issueForPassenger(subjectKey: string, rows: PassengerBillingAllocationView[]) {
    const chosen = rows.filter(row => selected.has(row.id) && Math.abs(Number(row.notePending)) >= 0.005)
    if (chosen.length === 0) return
    const mode = recipients[subjectKey] ?? (itinerary.customer.clientId ? 'client' : 'passenger')
    const recipientId = mode === 'client' ? itinerary.customer.clientId : rows[0]?.passengerId
    if (!recipientId) {
      setError(mode === 'passenger' ? 'Vincule este pasajero al padrón antes de emitir a su nombre.' : 'El servicio no tiene empresa receptora.')
      return
    }
    const total = chosen.reduce((sum, row) => sum + Number(row.notePending), 0)
    if (!window.confirm(`¿Emitir Nota para ${rows[0]?.passengerName} por ${fmt.currency(total)}?`)) return
    setBusy(true); setError('')
    try {
      await api.reservations.issueNote(itinerary.id, {
        billingScope: 'passenger',
        allocationIds: chosen.map(row => row.id),
        recipient: { type: mode, id: recipientId },
      })
      setSelected(previous => {
        const next = new Set(previous)
        chosen.forEach(row => next.delete(row.id))
        return next
      })
      await onChanged()
    } catch (error) {
      setError((error as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function issueForSegments() {
    if (!itinerary.customer.clientId) {
      setError('El tramo completo requiere una empresa receptora vinculada al Servicio.')
      return
    }
    const chosen = segmentGroups.filter(group => selectedSegments.has(group.serviceId) && group.noteEligible)
    if (chosen.length === 0) return
    const total = chosen.reduce((sum, group) => sum + group.notePending, 0)
    if (!window.confirm(`¿Emitir una Nota de tramo completo por ${fmt.currency(total)} a ${itinerary.customer.company ?? itinerary.customer.name ?? 'la empresa'}?`)) return
    setBusy(true); setError('')
    try {
      await api.reservations.issueNote(itinerary.id, {
        billingScope: 'segment',
        serviceIds: chosen.map(group => group.serviceId),
        recipient: { type: 'client', id: itinerary.customer.clientId },
      })
      setSelectedSegments(new Set())
      await onChanged()
    } catch (error) {
      setError((error as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function cancelNote(noteId: string) {
    const reason = window.prompt('Motivo de cancelación de la Nota:')?.trim()
    if (!reason || reason.length < 3) return
    setBusy(true); setError('')
    try {
      await api.reservations.cancelNote(noteId, reason)
      await onChanged()
    } catch (error) {
      setError((error as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (allocations.length === 0) return (
    <div className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">
      Los cargos por pasajero aparecerán en cuanto se cierre financieramente el primer tramo ejecutado.
    </div>
  )

  return (
    <section id="passenger-billing" className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm scroll-mt-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-divoc-ink">Forma de cobro y documentación</h3>
          <p className="text-xs text-content-secondary">El cierre no cambia: elija si el documento cubrirá el tramo completo o participaciones individuales.</p>
        </div>
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
          {(['segment', 'passenger'] as const).map(scope => (
            <button key={scope} type="button" onClick={() => { setBillingScope(scope); setSelected(new Set()); setSelectedSegments(new Set()) }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${billingScope === scope ? 'bg-white text-divoc-ink shadow-sm' : 'text-slate-500'}`}>
              {scope === 'segment' ? 'Tramo completo' : 'Por pasajero'}
            </button>
          ))}
        </div>
      </div>
      {billingScope === 'segment' ? (
        <div className="overflow-hidden rounded-xl border border-slate-200">
          <div className="flex flex-wrap items-center gap-3 bg-slate-50 px-4 py-3">
            <div className="mr-auto">
              <p className="text-sm font-semibold text-divoc-ink">Cuenta consolidada de la empresa</p>
              <p className="text-xs text-slate-500">Puede agrupar varios tramos completos de este Servicio.</p>
            </div>
            <button type="button" disabled={busy || selectedSegments.size === 0 || !itinerary.customer.clientId}
              onClick={() => void issueForSegments()}
              className="rounded-lg bg-cyan-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40">
              Emitir Nota ({selectedSegments.size})
            </button>
            {onGoToBilling && <button type="button" disabled={busy} onClick={onGoToBilling}
              className="rounded-lg border border-divoc-gold/50 bg-white px-3 py-1.5 text-xs font-semibold text-divoc-navy">
              Crear factura
            </button>}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead><tr className="border-t border-slate-200 text-left text-xs uppercase text-content-secondary">
                <th className="px-3 py-2">Incluir Nota</th><th className="px-3 py-2">Tramo</th><th className="px-3 py-2">Fecha</th>
                <th className="px-3 py-2 text-right">Total</th><th className="px-3 py-2">Nota</th><th className="px-3 py-2">Factura</th>
              </tr></thead>
              <tbody>{segmentGroups.map(group => {
                const noteState = group.noteEligible ? 'Disponible' : Math.abs(group.notePending) < 0.005 ? 'Cubierta' : 'Cobertura parcial'
                const invoiceState = group.invoiceEligible ? 'Disponible' : Math.abs(group.invoicePending) < 0.005 ? 'Facturado' : 'Cobertura parcial'
                return <tr key={group.serviceId} className="border-t border-slate-100">
                  <td className="px-3 py-3"><input type="checkbox" checked={selectedSegments.has(group.serviceId)} disabled={!group.noteEligible}
                    onChange={() => setSelectedSegments(current => { const next = new Set(current); next.has(group.serviceId) ? next.delete(group.serviceId) : next.add(group.serviceId); return next })} /></td>
                  <td className="px-3 py-3 font-mono text-xs">T{group.first.sequence} · {group.first.reservationFolio}<span className="ml-2 font-sans text-slate-400">{group.rows.length} pax</span></td>
                  <td className="px-3 py-3 text-xs text-slate-500">{fmt.date(group.first.scheduledAt)}</td>
                  <td className="px-3 py-3 text-right font-semibold">{fmt.currency(group.total)}</td>
                  <td className="px-3 py-3"><BillingStateBadge label={noteState} tone={group.noteEligible ? 'warning' : noteState === 'Cubierta' ? 'success' : 'neutral'} /></td>
                  <td className="px-3 py-3"><BillingStateBadge label={invoiceState} tone={group.invoiceEligible ? 'warning' : invoiceState === 'Facturado' ? 'success' : 'neutral'} /></td>
                </tr>
              })}</tbody>
            </table>
          </div>
          {segmentGroups.some(group => !group.noteEligible && Math.abs(group.notePending) >= 0.005) && (
            <p className="border-t border-amber-100 bg-amber-50 px-4 py-3 text-xs text-amber-700">Un tramo con cobertura parcial no puede consolidarse; cancele los documentos parciales antes de emitirlo como tramo completo.</p>
          )}
        </div>
      ) : byPassenger.map(([subjectKey, rows]) => {
        const passengerId = rows[0]?.passengerId
        const selectedCount = rows.filter(row => selected.has(row.id) && Math.abs(Number(row.notePending)) >= 0.005).length
        return (
          <div key={subjectKey} className="overflow-hidden rounded-xl border border-slate-200">
            <div className="flex flex-wrap items-center gap-3 bg-slate-50 px-4 py-3">
              <p className="mr-auto text-sm font-semibold text-divoc-ink">{rows[0]?.passengerName}</p>
              <select value={recipients[subjectKey] ?? (itinerary.customer.clientId ? 'client' : 'passenger')}
                onChange={event => setRecipients(current => ({ ...current, [subjectKey]: event.target.value as 'client' | 'passenger' }))}
                className="rounded-lg border border-line-control bg-white px-2 py-1.5 text-xs">
                {itinerary.customer.clientId && <option value="client">Receptor: empresa</option>}
                <option value="passenger" disabled={!passengerId}>Receptor: pasajero</option>
              </select>
              <button type="button" disabled={busy || selectedCount === 0} onClick={() => void issueForPassenger(subjectKey, rows)}
                className="rounded-lg bg-cyan-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40">
                Emitir Nota ({selectedCount})
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-sm">
                <thead><tr className="border-t border-slate-200 text-left text-xs uppercase text-content-secondary">
                  <th className="px-3 py-2">Incluir</th><th className="px-3 py-2">Tramo</th><th className="px-3 py-2">Fecha</th>
                  <th className="px-3 py-2 text-right">Asignado</th><th className="px-3 py-2 text-right">Pendiente Nota</th><th className="px-3 py-2 text-right">Pendiente factura</th><th className="px-3 py-2"></th>
                </tr></thead>
                <tbody>{rows.map(row => {
                  const siblings = byService.get(row.serviceId) ?? []
                  return (
                    <tr key={row.id} className="border-t border-slate-100">
                      <td className="px-3 py-2"><input type="checkbox" checked={selected.has(row.id)} disabled={Math.abs(Number(row.notePending)) < 0.005}
                        onChange={() => setSelected(current => { const next = new Set(current); next.has(row.id) ? next.delete(row.id) : next.add(row.id); return next })} /></td>
                      <td className="px-3 py-2 font-mono text-xs">T{row.sequence} · {row.reservationFolio}</td>
                      <td className="px-3 py-2 text-xs text-slate-500">{fmt.date(row.scheduledAt)}</td>
                      <td className="px-3 py-2 text-right"><input type="number" min="0" step="0.01" value={drafts[row.id] ?? row.total}
                        onChange={event => setDrafts(current => ({ ...current, [row.id]: event.target.value }))}
                        className="w-28 rounded-lg border border-line-control px-2 py-1 text-right" /></td>
                      <td className="px-3 py-2 text-right">{fmt.currencyDecimal(row.notePending)}</td>
                      <td className="px-3 py-2 text-right">{fmt.currencyDecimal(row.invoicePending)}</td>
                      <td className="px-3 py-2 text-right"><button type="button" disabled={busy} onClick={() => void saveService(row.serviceId)}
                        className="text-xs font-semibold text-divoc-navy underline disabled:opacity-40">Guardar tramo ({siblings.length} pax)</button></td>
                    </tr>
                  )
                })}</tbody>
              </table>
            </div>
          </div>
        )
      })}
      {showNoteHistory && (itinerary.notes ?? []).length > 0 && (
        <div>
          <p className="mb-2 text-xs font-semibold uppercase text-content-secondary">Historial de Notas</p>
          <div className="space-y-2">{itinerary.notes.map(note => (
            <div key={note.id} className="flex flex-wrap items-center gap-3 rounded-lg bg-slate-50 px-3 py-2 text-sm">
              <span className="font-mono text-xs">{note.folio}</span>
              <BillingStateBadge label={note.billingScope === 'segment' ? 'Tramo completo' : 'Por pasajero'} tone="info" />
              <span>{note.passengerName ?? itinerary.customer.company ?? itinerary.customer.name ?? 'Empresa'}</span>
              <span className="font-semibold">{fmt.currencyDecimal(note.total)}</span><span className="text-xs text-slate-500">{note.status === 'issued' ? 'Emitida' : 'Cancelada'}</span>
              <button type="button" onClick={() => api.exports.serviceNote(note.id, 'pdf')} className="ml-auto text-xs font-semibold underline">PDF</button>
              {note.status === 'issued' && <button type="button" disabled={busy} onClick={() => void cancelNote(note.id)} className="text-xs font-semibold text-red-600">Cancelar</button>}
            </div>
          ))}</div>
        </div>
      )}
    </section>
  )
}
