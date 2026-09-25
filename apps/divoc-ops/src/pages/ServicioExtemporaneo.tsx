import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { businessDateKey, businessTimeValue, businessDateTimeToInstant, PAYMENT_TYPE_LABELS, TRIP_CATEGORY_LABELS, type HistoricalServicePayload, type HistoricalServicePreview, type HistoricalServiceResult } from '@divoc/shared-types'
import TopBar from '@/components/layout/TopBar'
import { useAuth } from '@/contexts/AuthContext'
import { api } from '@/lib/api'

type Segment = HistoricalServicePayload['segments'][number]
type Choice = { id: string; name: string }
const inputClass = 'w-full rounded-xl border border-line-control bg-white px-3 py-2 text-sm text-divoc-ink focus:outline-none focus:ring-2 focus:ring-divoc-gold'
const buttonClass = 'rounded-xl border border-line-control px-4 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50'
const blank = (): Segment => ({ pickup: '', dropoff: '', scheduledAt: '', startedAt: '', completedAt: '', driverId: '', vehicleId: '', passengerKeys: ['p1'], category: 'local', paymentType: 'cxc', fare: 0, tip: 0, vatRate: 'standard_16', servicePercent: 0, nightPercent: 0, payments: [] })
const loaders = {
  clients: async (search: string) => (await api.clients.list({ search, limit: 30 })).data.map(x => ({ id: x.id, name: x.name })),
  drivers: async (search: string) => (await api.drivers.list({ search, limit: 30 })).data.map(x => ({ id: x.id, name: x.name })),
  vehicles: async (search: string) => (await api.vehicles.list({ search, limit: 30 })).data.map(x => ({ id: x.id, name: `${x.plate} · ${x.brand} ${x.model}` })),
  passengers: async (search: string) => (await api.passengers.list({ search, limit: 30 })).data.map(x => ({ id: x.id, name: x.name })),
}

function SearchSelect({ label, kind, value, onChange }: { label: string; kind: keyof typeof loaders; value: string; onChange: (c: Choice) => void }) {
  const [search, setSearch] = useState('')
  const [choices, setChoices] = useState<Choice[]>([])
  const [selected, setSelected] = useState<Choice | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    const timer = setTimeout(() => { loaders[kind](search).then(rows => { if (active) { setChoices(rows); setError('') } }).catch(() => { if (active) setError('No se pudo cargar el catálogo; cambie la búsqueda para reintentar.') }) }, 250)
    return () => { active = false; clearTimeout(timer) }
  }, [kind, search])
  const rows = selected && value === selected.id && !choices.some(c => c.id === value) ? [selected, ...choices] : choices
  return <fieldset className="space-y-1"><legend className="text-xs font-medium text-slate-600">{label}</legend>
    <input className={inputClass} aria-label={`Buscar ${label}`} placeholder="Buscar en catálogo…" value={search} onChange={e => setSearch(e.target.value)} />
    <select aria-label={label} className={inputClass} value={value} onChange={e => { const c = rows.find(c => c.id === e.target.value) ?? { id: '', name: '' }; setSelected(c); onChange(c) }}>
      <option value="">Seleccionar…</option>{rows.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
    </select>{error && <p role="alert" className="text-xs text-red-700">{error}</p>}
  </fieldset>
}

function Field({ label, value, onChange, type = 'text', required = false }: { label: string; value: string | number; onChange: (s: string) => void; type?: string; required?: boolean }) {
  return <label className="block text-xs font-medium text-slate-600">{label}<input required={required} type={type} step={type === 'number' ? '0.01' : undefined} min={type === 'number' ? 0 : undefined} className={`${inputClass} mt-1`} value={value} onChange={e => onChange(e.target.value)} /></label>
}

export default function ServicioExtemporaneo() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [clientId, setClientId] = useState('')
  const [reason, setReason] = useState('')
  const [passengers, setPassengers] = useState<HistoricalServicePayload['passengers']>([{ key: 'p1', name: '' }])
  const [segments, setSegments] = useState<Segment[]>([blank()])
  const [preview, setPreview] = useState<HistoricalServicePreview | null>(null)
  const [submitted, setSubmitted] = useState<HistoricalServicePayload | null>(null)
  const [result, setResult] = useState<HistoricalServiceResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [uncertain, setUncertain] = useState(false)
  const [error, setError] = useState('')
  const inFlight = useRef(false)
  const key = useRef<string>(crypto.randomUUID())
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem('divoc-historical-pending')
      if (!saved) return
      const pending = JSON.parse(saved) as { payload: HistoricalServicePayload; preview: HistoricalServicePreview; userId: string }
      if (pending.userId !== user?.id) return
      key.current = pending.payload.idempotencyKey
      setSubmitted(pending.payload); setPreview(pending.preview); setUncertain(true)
      const local = (value: string) => `${businessDateKey(value)}T${businessTimeValue(value)}`
      setReason(pending.payload.reason); setClientId(pending.payload.clientId ?? ''); setPassengers(pending.payload.passengers)
      setSegments(pending.payload.segments.map(s => ({ ...s, scheduledAt: local(s.scheduledAt), startedAt: local(s.startedAt), completedAt: local(s.completedAt),
        dueAt: s.dueAt ? local(s.dueAt) : undefined, payments: s.payments.map(p => ({ ...p, receivedAt: local(p.receivedAt) })) })))
    } catch { /* malformed local draft does not affect server records */ }
  }, [user?.id])
  if (!user || !['admin', 'ops'].includes(user.role)) return <Navigate to="/reservaciones" replace />
  const patch = (index: number, changes: Partial<Segment>) => { setSegments(rows => rows.map((s, i) => i === index ? { ...s, ...changes } : s)); setPreview(null) }
  const instant = (v: string) => { const [day, time] = v.split('T'); return businessDateTimeToInstant(day!, time!).toISOString() }

  async function review() {
    setError(''); setBusy(true)
    try {
      const payload: HistoricalServicePayload = { idempotencyKey: key.current, reason, clientId: clientId || undefined, passengers,
        segments: segments.map(s => ({ ...s, scheduledAt: instant(s.scheduledAt), startedAt: instant(s.startedAt), completedAt: instant(s.completedAt), dueAt: s.dueAt ? instant(s.dueAt) : undefined,
          payments: s.payments.map(p => ({ ...p, receivedAt: instant(p.receivedAt) })) })) }
      setPreview(await api.historicalServices.preview(payload)); setSubmitted(payload)
    } catch (e) { setError(e instanceof Error ? e.message : 'Revise los datos y las fechas') }
    finally { setBusy(false) }
  }
  async function save() {
    if (!submitted || inFlight.current) return
    inFlight.current = true; setBusy(true); setError('')
    try {
      sessionStorage.setItem('divoc-historical-pending', JSON.stringify({ payload: submitted, preview, userId: user?.id }))
      setResult(await api.historicalServices.create(submitted)); setUncertain(false)
      sessionStorage.removeItem('divoc-historical-pending')
    }
    catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo confirmar el registro')
      const status = (e as { status?: number }).status
      const retry = !status || status >= 500
      setUncertain(retry)
      if (!retry) sessionStorage.removeItem('divoc-historical-pending')
    }
    finally { inFlight.current = false; setBusy(false) }
  }

  return <><TopBar title="Servicio extemporáneo" subtitle="Registrar tramos ya realizados" />
    <main className="mx-auto max-w-5xl space-y-6 p-4 md:p-8">
      {result ? <section className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-6" aria-live="polite">
        <h1 className="text-xl font-semibold text-emerald-900">Servicio registrado · {result.itineraryFolio}</h1>
        <p>{result.reservations.map(r => r.folio).join(' · ')}</p>
        <p>Total: ${result.preview.total} · Recibido: ${result.preview.paid} · Saldo: ${result.preview.balance} MXN</p>
        <button className={buttonClass} onClick={() => navigate(`/reservaciones?open=${result.reservations[0]!.id}`)}>Ver servicio y documentos</button>
      </section> : <>
        <p className="text-sm text-slate-600">Capture lo realizado y los pagos recibidos. Las fechas corresponden a Ciudad Juárez. Los importes están expresados en MXN.</p>
        {error && <div role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</div>}
        <form onSubmit={e => { e.preventDefault(); void review() }} className="space-y-6">
          <fieldset disabled={busy || !!preview || uncertain} className="space-y-6 disabled:opacity-75">
            <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="text-lg font-semibold">Cliente y pasajeros</h2>
              <SearchSelect label="Cliente (obligatorio para CxC)" kind="clients" value={clientId} onChange={c => setClientId(c.id)} />
              {passengers.map((p, i) => <div key={p.key} className="grid gap-3 border-t pt-3 sm:grid-cols-2">
                <SearchSelect label={`Pasajero ${i + 1} del catálogo (opcional)`} kind="passengers" value={p.passengerId ?? ''} onChange={c => setPassengers(rows => rows.map((v, j) => j === i ? { ...v, passengerId: c.id || undefined, name: c.name || v.name } : v))} />
                <Field label="Nombre del pasajero" value={p.name} required onChange={name => setPassengers(rows => rows.map((v, j) => j === i ? { ...v, name } : v))} />
                {passengers.length > 1 && <button type="button" className={buttonClass} onClick={() => { setPassengers(rows => rows.filter(v => v.key !== p.key)); setSegments(rows => rows.map(s => ({ ...s, passengerKeys: s.passengerKeys.filter(k => k !== p.key) }))) }}>Quitar pasajero</button>}
              </div>)}
              <button type="button" className={buttonClass} disabled={passengers.length >= 20} onClick={() => setPassengers(rows => [...rows, { key: crypto.randomUUID(), name: '' }])}>Añadir pasajero</button>
              <label className="block text-xs font-medium text-slate-600">Motivo de captura tardía<textarea required minLength={5} maxLength={1000} className={`${inputClass} mt-1`} value={reason} onChange={e => setReason(e.target.value)} /></label>
            </section>
            {segments.map((s, i) => <section key={i} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex justify-between"><h2 className="text-lg font-semibold">Tramo {i + 1}</h2>{segments.length > 1 && <button type="button" className={buttonClass} onClick={() => setSegments(rows => rows.filter((_, j) => j !== i))}>Quitar tramo</button>}</div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Origen" value={s.pickup} required onChange={pickup => patch(i, { pickup })} /><Field label="Destino" value={s.dropoff} required onChange={dropoff => patch(i, { dropoff })} />
                <Field label="Fecha y hora programadas" type="datetime-local" value={s.scheduledAt} required onChange={scheduledAt => patch(i, { scheduledAt })} />
                <Field label="Inicio real" type="datetime-local" value={s.startedAt} required onChange={startedAt => patch(i, { startedAt })} />
                <Field label="Finalización real" type="datetime-local" value={s.completedAt} required onChange={completedAt => patch(i, { completedAt })} />
                <label className="text-xs font-medium text-slate-600">Categoría<select className={`${inputClass} mt-1`} value={s.category} onChange={e => patch(i, { category: e.target.value as Segment['category'] })}>{Object.entries(TRIP_CATEGORY_LABELS).map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></label>
                <SearchSelect label="Chofer que realizó el tramo" kind="drivers" value={s.driverId} onChange={c => patch(i, { driverId: c.id })} />
                <SearchSelect label="Unidad utilizada" kind="vehicles" value={s.vehicleId} onChange={c => patch(i, { vehicleId: c.id })} />
              </div>
              <fieldset><legend className="mb-2 text-xs font-medium text-slate-600">Pasajeros de este tramo</legend><div className="flex flex-wrap gap-4">{passengers.map(p => <label key={p.key} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={s.passengerKeys.includes(p.key)} onChange={e => patch(i, { passengerKeys: e.target.checked ? [...s.passengerKeys, p.key] : s.passengerKeys.filter(k => k !== p.key) })} />{p.name || 'Sin nombre'}</label>)}</div></fieldset>
              <label className="block text-xs font-medium text-slate-600">Modalidad<select aria-label="Modalidad" className={`${inputClass} mt-1`} value={s.paymentType} onChange={e => patch(i, { paymentType: e.target.value as Segment['paymentType'], payments: [], agreedAmount: undefined, ...(e.target.value === 'courtesy' ? { fare: 0, tip: 0 } : {}) })}>{Object.entries(PAYMENT_TYPE_LABELS).map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></label>
              <p className="text-xs text-slate-500">Ingrese las condiciones que se aplicaron al servicio. La base no incluye propina, recargos ni IVA; el resumen calcula el total.</p>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Base antes de recargos e IVA" type="number" value={s.fare} onChange={v => patch(i, { fare: Number(v) })} />
                <Field label="Propina" type="number" value={s.tip} onChange={v => patch(i, { tip: Number(v) })} />
                <label className="text-xs font-medium text-slate-600">IVA<select className={`${inputClass} mt-1`} value={s.vatRate} onChange={e => patch(i, { vatRate: e.target.value as Segment['vatRate'] })}><option value="standard_16">16%</option><option value="reduced_8">8%</option></select></label>
                <Field label="Servicio (%)" type="number" value={s.servicePercent} onChange={v => patch(i, { servicePercent: Number(v) })} />
                <Field label="Fuera de horario (%)" type="number" value={s.nightPercent} onChange={v => patch(i, { nightPercent: Number(v) })} />
                <Field label="Vencimiento pactado (si queda saldo)" type="datetime-local" value={s.dueAt ?? ''} onChange={dueAt => patch(i, { dueAt: dueAt || undefined })} />
                {s.paymentType.startsWith('prepaid_') && <Field label="Total acordado para el prepago" type="number" required value={s.agreedAmount ?? ''} onChange={v => patch(i, { agreedAmount: Number(v) })} />}
              </div>
              {s.paymentType !== 'courtesy' && <div className="space-y-3 border-t pt-4"><h3 className="font-medium">Pagos recibidos</h3><p className="text-xs text-slate-500">Registre cada recepción con su fecha real. Si el 50% restante ya fue pagado, añada también esa liquidación.</p>
                {s.payments.map((p, j) => { const change = (values: Partial<Segment['payments'][number]>) => patch(i, { payments: s.payments.map((v, k) => k === j ? { ...v, ...values } : v) }); return <div key={j} className="grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-3">
                  <label className="text-xs">Concepto<select aria-label={`Concepto pago ${j + 1}`} className={inputClass} value={p.kind} onChange={e => change({ kind: e.target.value as typeof p.kind })}>{s.paymentType.startsWith('prepaid_') && <option value="advance">Pago previo</option>}<option value="settlement">Cobro / liquidación</option></select></label>
                  <Field label={p.collectionGroup ? 'Parte recibida para este tramo' : 'Importe recibido'} type="number" value={p.amount} required onChange={v => change({ amount: Number(v) })} />
                  <Field label="Fecha y hora de recepción" type="datetime-local" value={p.receivedAt} required onChange={receivedAt => change({ receivedAt })} />
                  <label className="text-xs">Medio<select className={inputClass} value={p.method} onChange={e => change({ method: e.target.value as typeof p.method })}><option value="cash">Efectivo</option><option value="transfer">Transferencia</option><option value="card_zettle">Tarjeta</option><option value="check">Cheque</option></select></label>
                  <Field label="Referencia (opcional)" value={p.reference ?? ''} onChange={reference => change({ reference })} />
                  {p.kind === 'settlement' && segments.length > 1 && <Field label="Identificador de cobro conjunto (opcional)" value={p.collectionGroup ?? ''} onChange={collectionGroup => change({ collectionGroup: collectionGroup || undefined })} />}
                  {p.collectionGroup && <p className="text-xs sm:col-span-3">Repita este identificador, fecha, medio y referencia en los tramos cubiertos por el mismo cobro. Capture solo la parte de cada tramo; se registrará una única recepción por la suma.</p>}
                  <button type="button" className={buttonClass} onClick={() => patch(i, { payments: s.payments.filter((_, k) => k !== j) })}>Quitar pago</button>
                </div> })}
                <button type="button" className={buttonClass} disabled={s.payments.length >= 20} onClick={() => patch(i, { payments: [...s.payments, { kind: s.paymentType.startsWith('prepaid_') && !s.payments.some(p => p.kind === 'advance') ? 'advance' : 'settlement', amount: 0, receivedAt: '', method: 'transfer' }] })}>Añadir pago recibido</button>
              </div>}
            </section>)}
            <button type="button" className={buttonClass} disabled={segments.length >= 20} onClick={() => setSegments(rows => [...rows, { ...blank(), passengerKeys: passengers.map(p => p.key) }])}>Añadir tramo</button>
          </fieldset>
          {!preview && <button type="submit" disabled={busy} className="rounded-xl bg-divoc-navy px-6 py-3 font-semibold text-white disabled:opacity-50">{busy ? 'Validando…' : 'Revisar registro'}</button>}
        </form>
        {preview && <section className="space-y-4 rounded-2xl border border-amber-200 bg-amber-50 p-5" aria-live="polite">
          <h2 className="text-lg font-semibold">Resumen antes de registrar</h2>
          <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th>Tramo</th><th>Total</th><th>Recibido</th><th>Saldo</th></tr></thead><tbody>{preview.segments.map((s, i) => <tr key={i}><td className="py-2">{i + 1}</td><td>${s.total}</td><td>${s.paid}</td><td>${s.balance}</td></tr>)}</tbody></table></div>
          <p className="font-semibold">Total ${preview.total} · Recibido ${preview.paid} · Saldo ${preview.balance} MXN</p>
          <p className="text-sm">Los tramos quedarán realizados. Las notas y facturas se gestionan desde el servicio registrado.</p>
          {uncertain && <p className="text-sm">Reintente confirmar para recuperar el resultado de esta misma captura. Se conservarán sus datos y su clave de registro.</p>}
          <div className="flex gap-3"><button disabled={busy} className="rounded-xl bg-divoc-navy px-6 py-3 font-semibold text-white disabled:opacity-50" onClick={() => void save()}>{busy ? 'Registrando…' : uncertain ? 'Reintentar confirmación' : 'Confirmar registro'}</button>
          {!uncertain && <button disabled={busy} className={buttonClass} onClick={() => { setPreview(null); setSubmitted(null) }}>Corregir datos</button>}</div>
        </section>}
      </>}
    </main>
  </>
}
