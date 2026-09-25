import { useId, useState } from 'react'
import { businessDateKey, businessTimeValue, businessDateTimeToInstant, updateServiceScheduleSchema } from '@divoc/shared-types'
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'
import type { ReservationDetail, ReservationEvent } from '@/types'

const localValue = (value: string) => `${businessDateKey(value)}T${businessTimeValue(value)}`
const instant = (value: string) => {
  const [date, time] = value.split('T')
  if (!date || !time) throw new Error('Indique fecha y hora completas')
  return businessDateTimeToInstant(date, time).toISOString()
}

export default function ServiceSchedulePanel({ reservation: res, events, canEdit, onSaved, onEditing }: {
  reservation: ReservationDetail; events: ReservationEvent[]; canEdit: boolean
  onSaved: () => Promise<void>; onEditing: (editing: boolean) => void
}) {
  const id = useId()
  const [snapshot, setSnapshot] = useState<ReservationDetail | null>(null)
  const [value, setValue] = useState('')
  const [end, setEnd] = useState('')
  const [reason, setReason] = useState('')
  const [reference, setReference] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const actual = (snapshot ?? res).status === 'completed'
  const editable = canEdit && !res.requestDraft && (res.status === 'completed'
    || (!res.consolidationId && !res.operatedConsolidation && ['pending', 'confirmed', 'assigned', 'in_progress'].includes(res.status)))
  const last = [...events].reverse().find(e => ['scheduled_at_changed', 'actual_service_at_changed'].includes(e.type))
  function close() { setSnapshot(null); onEditing(false); setError('') }
  function open() {
    setSnapshot(res); setValue(res.status === 'completed' ? (res.actualServiceAt ? localValue(res.actualServiceAt) : '') : localValue(res.scheduledAt))
    setEnd(res.scheduledEndAt ? localValue(res.scheduledEndAt) : '')
    setReason(''); setReference(''); setError(''); setMessage(''); onEditing(true)
  }
  async function save(event: React.FormEvent) {
    event.preventDefault()
    if (!snapshot) return
    setBusy(true); setError('')
    try {
      const common = { expectedUpdatedAt: snapshot.updatedAt, reason, reference }
      const input = actual
        ? { ...common, kind: 'actual' as const, actualServiceAt: instant(value) }
        : { ...common, kind: 'scheduled' as const, scheduledAt: instant(value), scheduledEndAt: end ? instant(end) : null }
      const parsed = updateServiceScheduleSchema.safeParse(input)
      if (!parsed.success) throw new Error('Capture fecha y hora válidas y un motivo de 3 a 500 caracteres.')
      const result = await api.reservations.updateSchedule(res.id, parsed.data)
      close()
      setMessage(['Horario guardado con trazabilidad.', ...result.warnings].join(' '))
      await onSaved()
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo guardar el horario') }
    finally { setBusy(false) }
  }
  const inputClass = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-divoc-ink'
  return <section className="col-span-full space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4" aria-label="Horarios del servicio">
    <div className="grid gap-3 sm:grid-cols-3">
      <div><p className="text-xs font-semibold text-content-secondary">{res.originalScheduleSource === 'migration_baseline' ? 'Programación conocida al migrar' : 'Horario programado original'}</p><p className="text-sm font-medium">{res.originalScheduledAt ? fmt.datetime(res.originalScheduledAt) : 'Sin evidencia registrada'}</p></div>
      <div><p className="text-xs font-semibold text-content-secondary">Horario programado vigente</p><p className="text-sm font-medium">{fmt.datetime(res.scheduledAt)}</p>{res.scheduledEndAt && <p className="text-xs">Fin programado: {fmt.datetime(res.scheduledEndAt)}</p>}</div>
      <div><p className="text-xs font-semibold text-content-secondary">Horario real · inicio del servicio</p><p className="text-sm font-medium">{res.actualServiceAt ? fmt.datetime(res.actualServiceAt) : 'Sin registrar'}</p></div>
    </div>
    <p className="text-xs text-content-secondary">Hora de Ciudad Juárez. {res.originalScheduleSource === 'migration_baseline' && 'El horario original anterior a la migración no está comprobado; consulte los cambios disponibles en Bitácora.'}</p>
    {last && <div className="text-xs text-slate-600"><p>Último ajuste: {last.actorName ?? 'Usuario registrado'} · {fmt.datetime(last.createdAt)}</p><p>Motivo: {last.reason ?? 'No registrado en el historial anterior'}</p></div>}
    {message && <p role="status" className="text-sm text-teal-800">{message}</p>}
    {!snapshot && editable && <button type="button" onClick={open} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold">{actual ? (res.actualServiceAt ? 'Corregir horario real' : 'Registrar horario real') : 'Cambiar horario programado'}</button>}
    {snapshot && <form onSubmit={save} className="space-y-3 border-t border-slate-200 pt-3">
      <p className="text-sm">Valor anterior: {actual ? (snapshot.actualServiceAt ? fmt.datetime(snapshot.actualServiceAt) : 'Sin registrar') : fmt.datetime(snapshot.scheduledAt)}</p>
      <div className="grid gap-3 sm:grid-cols-2"><div><label htmlFor={`${id}-start`} className="mb-1 block text-xs font-semibold">{actual ? 'Nuevo horario real' : 'Nuevo horario programado'} · Ciudad Juárez</label><input id={`${id}-start`} type="datetime-local" required className={inputClass} value={value} disabled={busy} onChange={e => {
        const next = e.target.value
        if (!actual && value && next && end) {
          try { setEnd(localValue(new Date(new Date(instant(end)).getTime() + new Date(instant(next)).getTime() - new Date(instant(value)).getTime()).toISOString())) } catch { /* validation is shown on submit */ }
        }
        setValue(next)
      }} /></div>
      {!actual && <div><label htmlFor={`${id}-end`} className="mb-1 block text-xs font-semibold">Fin programado{res.isMultiDay ? ' (obligatorio)' : ' (opcional)'}</label><input id={`${id}-end`} type="datetime-local" required={res.isMultiDay} className={inputClass} value={end} disabled={busy} onChange={e => setEnd(e.target.value)} /></div>}</div>
      {!actual && <p className="text-xs text-slate-600">Las paradas pendientes se desplazan con el inicio. El fin programado puede ajustarse; las paradas ya atendidas conservan sus registros.</p>}
      <div><label htmlFor={`${id}-reason`} className="mb-1 block text-xs font-semibold">Motivo del cambio *</label><textarea id={`${id}-reason`} required minLength={3} maxLength={500} className={inputClass} value={reason} disabled={busy} onChange={e => setReason(e.target.value)} /></div>
      <div><label htmlFor={`${id}-reference`} className="mb-1 block text-xs font-semibold">Referencia (opcional)</label><input id={`${id}-reference`} maxLength={250} className={inputClass} value={reference} disabled={busy} onChange={e => setReference(e.target.value)} /></div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-2"><button disabled={busy} type="submit" className="rounded-lg bg-divoc-ink px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Guardando…' : 'Guardar horario'}</button><button type="button" disabled={busy} onClick={close} className="rounded-lg border px-4 py-2 text-sm">Cancelar</button>{error && <button type="button" disabled={busy} onClick={async () => { close(); await onSaved() }} className="rounded-lg border px-4 py-2 text-sm">Recargar servicio</button>}</div>
    </form>}
  </section>
}
