import { useId, useState } from 'react'
import { businessDateKey, businessDayRange, businessDateTimeToInstant, businessTimeValue, serviceCreditDate,
  serviceCreditAgreementSchema, updateServiceCreditTermsSchema } from '@divoc/shared-types'
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'
import type { ReservationDetail } from '@/types'

export default function ServiceCreditTermsPanel({ reservation: res, canEdit, onSaved, onEditing }: {
  reservation: ReservationDetail; canEdit: boolean; onSaved: () => Promise<void>; onEditing: (editing: boolean) => void
}) {
  const id = useId()
  const [editing, setEditing] = useState<{ kind: 'agreement' | 'completion_evidence'; snapshot: ReservationDetail } | null>(null)
  const [date, setDate] = useState(''), [time, setTime] = useState(''), [useCreditDays, setUseCreditDays] = useState(false)
  const [reason, setReason] = useState(''), [reference, setReference] = useState(''), [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [message, setMessage] = useState('')
  const parsed = res.creditAgreement == null ? null : serviceCreditAgreementSchema.safeParse(res.creditAgreement)
  const compatible = !parsed || parsed.success
  const agreed = parsed?.data?.agreedDueAt ?? null
  const matchesClient = !agreed || parsed?.data?.clientId === (res.client?.id ?? null)
  const eligible = canEdit && !res.service && !res.requestDraft && !res.archivedAt && !res.manuallyRegularizedAt && !['cancelled', 'no_show', 'merged'].includes(res.status)
  const credit = ['cxc', 'courtesy'].includes(res.paymentType) && !res.operatedConsolidation
  const missingCompletion = res.status === 'completed' && res.operationalStatus === 'completed' && !res.completedAt && !res.consolidationId
  const due = compatible && matchesClient ? serviceCreditDate({ completedAt: res.completedAt, creditDays: res.client?.creditDays ?? 0, agreedDueAt: agreed }) : null
  function close() { setEditing(null); onEditing(false); setError('') }
  function open(kind: 'agreement' | 'completion_evidence') {
    setEditing({ kind, snapshot: res }); setDate(kind === 'agreement' && agreed ? businessDateKey(agreed) : '')
    setTime(kind === 'agreement' && agreed && agreed !== businessDayRange(businessDateKey(agreed)).to.toISOString() ? businessTimeValue(agreed) : '')
    setUseCreditDays(false); setReason(''); setReference(''); setConfirmed(false); setError(''); setMessage(''); onEditing(true)
  }
  async function save(event: React.FormEvent) {
    event.preventDefault()
    if (!editing) return
    setBusy(true); setError('')
    try {
      const common = { expectedUpdatedAt: editing.snapshot.updatedAt, reason, reference }
      const original = editing.snapshot.creditAgreement?.agreedDueAt
      const unchangedDate = original && businessDateKey(original) === date &&
        (time ? businessTimeValue(original) === time : original === businessDayRange(date).to.toISOString())
      const input = editing.kind === 'completion_evidence'
        ? { ...common, kind: 'completion_evidence' as const, completedAt: businessDateTimeToInstant(date, time).toISOString(), confirmed }
        : { ...common, kind: 'agreement' as const, agreedDueAt: useCreditDays ? null : unchangedDate ? original : time
          ? businessDateTimeToInstant(date, time).toISOString() : businessDayRange(date).to.toISOString() }
      const result = updateServiceCreditTermsSchema.safeParse(input)
      if (!result.success) throw new Error('Complete fecha, motivo, referencia y confirmación de la evidencia.')
      await api.reservations.updateCreditTerms(res.id, result.data)
      close(); setMessage('Registro guardado con motivo y referencia.'); await onSaved()
    } catch (e) { setError(e instanceof RangeError ? 'Indique una fecha y hora válidas de Ciudad Juárez.' : e instanceof Error ? e.message : 'No se pudo guardar.') }
    finally { setBusy(false) }
  }
  const control = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-divoc-ink'
  return <section className="col-span-full space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4" aria-label="Crédito y evidencia de realización">
    <h3 className="text-sm font-semibold">Crédito y evidencia de realización</h3>
    <p className="text-xs text-slate-600">Fin real: {res.completedAt ? fmt.datetime(res.completedAt) : 'Sin evidencia registrada'}</p>
    {credit && <p className="text-sm">{res.service ? `Vencimiento guardado: ${res.service.scheduledCollectionAt ? fmt.datetime(res.service.scheduledCollectionAt) : 'Sin fecha de cobro'}`
      : !compatible ? 'Las condiciones guardadas requieren revisión.' : !matchesClient ? 'El cliente cambió: confirme el acuerdo de pago con el cliente vigente.' : agreed ? `Fecha pactada: ${fmt.datetime(agreed)}`
      : due ? `Fecha límite: ${fmt.date(due.toISOString())} · ${res.client?.creditDays ?? 0} días desde el fin real.` : 'Fecha límite por definir: falta evidencia del fin real.'}</p>}
    {parsed?.data && <p className="text-xs text-slate-600">Último acuerdo: {parsed.data.reason} · Referencia: {parsed.data.reference}</p>}
    {message && <p role="status" className="text-sm text-teal-800">{message}</p>}
    {!editing && eligible && <div className="flex flex-wrap gap-2">
      {credit && compatible && <button type="button" className="rounded-lg border bg-white px-3 py-2 text-sm" onClick={() => open('agreement')}>{agreed ? 'Modificar acuerdo de pago' : 'Registrar fecha pactada'}</button>}
      {missingCompletion && <button type="button" className="rounded-lg border bg-white px-3 py-2 text-sm" onClick={() => open('completion_evidence')}>Registrar evidencia de fin real</button>}
    </div>}
    {editing && <form onSubmit={save} className="space-y-3 border-t border-slate-200 pt-3">
      <h4 className="text-sm font-semibold">{editing.kind === 'agreement' ? 'Acuerdo de pago antes del cierre' : 'Completar fin real ausente'}</h4>
      {editing.kind === 'agreement' && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={useCreditDays} disabled={busy} onChange={e => setUseCreditDays(e.target.checked)} />Usar días de crédito desde el fin real, sin fecha pactada</label>}
      {(editing.kind === 'completion_evidence' || !useCreditDays) && <div className="grid gap-3 sm:grid-cols-2">
        <div><label className="mb-1 block text-xs" htmlFor={`${id}-date`}>{editing.kind === 'agreement' ? 'Fecha pactada' : 'Fecha del fin real'}</label><input id={`${id}-date`} type="date" required disabled={busy} className={control} value={date} onChange={e => setDate(e.target.value)} /></div>
        <div><label className="mb-1 block text-xs" htmlFor={`${id}-time`}>{editing.kind === 'agreement' ? 'Hora pactada (opcional)' : 'Hora del fin real'}</label><input id={`${id}-time`} type="time" required={editing.kind === 'completion_evidence'} disabled={busy} className={control} value={time} onChange={e => setTime(e.target.value)} /></div>
      </div>}
      <p className="text-xs text-slate-600">Hora de Ciudad Juárez. {editing.kind === 'agreement' ? 'Sin hora pactada, el pago vence al terminar el día indicado.' : 'Consulte la evidencia; el horario programado no acredita la finalización.'}</p>
      <div><label className="mb-1 block text-xs" htmlFor={`${id}-reason`}>Motivo *</label><textarea id={`${id}-reason`} required minLength={5} maxLength={500} disabled={busy} className={control} value={reason} onChange={e => setReason(e.target.value)} /></div>
      <div><label className="mb-1 block text-xs" htmlFor={`${id}-reference`}>Referencia del acuerdo o evidencia *</label><input id={`${id}-reference`} required minLength={3} maxLength={250} disabled={busy} className={control} value={reference} onChange={e => setReference(e.target.value)} /></div>
      {editing.kind === 'completion_evidence' && <label className="flex items-start gap-2 text-sm"><input type="checkbox" required checked={confirmed} disabled={busy} onChange={e => setConfirmed(e.target.checked)} />Confirmo que verifiqué la evidencia del fin real indicado.</label>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-2"><button type="submit" disabled={busy} className="rounded-lg bg-divoc-ink px-4 py-2 text-sm font-semibold text-white">{busy ? 'Guardando…' : 'Guardar condiciones y evidencia'}</button><button type="button" disabled={busy} onClick={close} className="rounded-lg border px-4 py-2 text-sm">Cancelar</button>{error && <button type="button" disabled={busy} onClick={async () => { close(); await onSaved() }} className="rounded-lg border px-4 py-2 text-sm">Recargar reservación</button>}</div>
    </form>}
  </section>
}
