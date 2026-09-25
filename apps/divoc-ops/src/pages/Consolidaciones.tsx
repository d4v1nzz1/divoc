import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowDown, ArrowUp, RefreshCw } from 'lucide-react'
import { businessDateKey, businessDateTimeToInstant, businessTimeValue, type ConsolidationCandidate, type ConsolidationPayload, type ConsolidationPreview, type ConsolidationView } from '@divoc/shared-types'
import TopBar from '@/components/layout/TopBar'
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'
import type { DriverSummary, VehicleSummary } from '@/types'

const localTime = (v: string) => `${businessDateKey(v)}T${businessTimeValue(v)}`
const instant = (v: string) => { const [date, time] = v.split('T'); return businessDateTimeToInstant(date!, time!).toISOString() }
const field = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm'
const button = 'min-h-11 rounded-lg bg-divoc-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-40'
const money = (value: string) => fmt.currencyDecimal(value)

export default function Consolidaciones() {
  const [params] = useSearchParams()
  const [candidates, setCandidates] = useState<ConsolidationCandidate[]>([])
  const [rows, setRows] = useState<ConsolidationView[]>([])
  const [drivers, setDrivers] = useState<DriverSummary[]>([])
  const [vehicles, setVehicles] = useState<VehicleSummary[]>([])
  const [selected, setSelected] = useState<string[]>([])
  const [stops, setStops] = useState<ConsolidationPayload['stops']>([])
  const [centers, setCenters] = useState<Record<string, string>>({})
  const [driverId, setDriver] = useState('')
  const [vehicleId, setVehicle] = useState('')
  const [total, setTotal] = useState('')
  const [collectionMethod, setCollectionMethod] = useState<NonNullable<ConsolidationPayload['collectionMethod']>>('transfer')
  const [contact, setContact] = useState('')
  const [authorizedAt, setAuthorizedAt] = useState(localTime(new Date().toISOString()))
  const [medium, setMedium] = useState<ConsolidationPayload['authorization']['medium']>('email')
  const [evidence, setEvidence] = useState('')
  const [accepted, setAccepted] = useState(false)
  const [preview, setPreview] = useState<ConsolidationPreview | null>(null)
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [closeId, setCloseId] = useState<string | null>(null)
  const [method, setMethod] = useState<'cash' | 'card_zettle' | 'transfer'>('transfer')
  const key = useRef(crypto.randomUUID())
  const pending = useRef<Parameters<typeof api.consolidations.confirm>[0] | null>(null)
  const chosen = candidates.filter(c => selected.includes(c.id))

  async function load() {
    const [c, r, d, v] = await Promise.all([api.consolidations.candidates(), api.consolidations.list(), api.drivers.list({ status: 'available', limit: 100 }), api.vehicles.list({ status: 'available', limit: 100 })])
    setCandidates(c.data); setRows(r.data); setDrivers(d.data); setVehicles(v.data)
  }
  useEffect(() => { void load().catch(e => setError((e as Error).message)) }, [])
  function changed() { setPreview(null); setAccepted(false); setMessage(''); pending.current = null; key.current = crypto.randomUUID() }
  function toggle(candidate: ConsolidationCandidate) {
    changed()
    const next = selected.includes(candidate.id) ? selected.filter(id => id !== candidate.id) : [...selected, candidate.id]
    setSelected(next)
    const nextCandidates = candidates.filter(c => next.includes(c.id))
    setStops(nextCandidates.flatMap(c => c.stops.map(s => ({ reservationStopId: s.id, plannedAt: s.plannedAt }))).sort((a, b) => a.plannedAt.localeCompare(b.plannedAt)))
    setCenters(current => ({ ...current, [candidate.id]: current[candidate.id] ?? candidate.costCenter }))
  }
  function proposal(): ConsolidationPayload {
    if (!accepted) throw new Error('Confirme que el cliente autorizó las condiciones y el reparto.')
    return { reservationIds: selected, driverId, vehicleId, total, stops, collectionMethod,
      costCenters: selected.map(id => ({ reservationId: id, name: centers[id] ?? '' })),
      authorization: { contact, authorizedAt: instant(authorizedAt), medium, evidence, accepted: true } }
  }
  async function run(action: () => Promise<void>) {
    setBusy(true); setError(''); setMessage('')
    try { await action() } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  async function validate() { const response = await api.consolidations.preview(proposal()); setPreview(response.preview) }
  async function confirm() {
    if (!preview) return
    pending.current ??= { proposal: proposal(), previewHash: preview.previewHash, idempotencyKey: key.current }
    let consolidation: ConsolidationView
    try {
      consolidation = (await api.consolidations.confirm(pending.current)).consolidation
    } catch (e) {
      if ((e as { status?: number }).status === 409) { pending.current = null; setPreview(null); setAccepted(false) }
      throw e
    }
    setPreview(null); setSelected([]); setStops([]); setAccepted(false); pending.current = null; key.current = crypto.randomUUID()
    setMessage(`Consolidación ${consolidation.operation.folio} confirmada. Las reservaciones conservan sus cargos separados.`)
    await load()
  }
  const filtered = candidates.filter(c => (!chosen[0] || c.clientId === chosen[0].clientId) && `${c.folio} ${c.clientName} ${c.pickup} ${c.dropoff}`.toLowerCase().includes(search.toLowerCase()))
  return <div className="flex min-h-0 flex-1 flex-col">
    <TopBar title="Consolidar traslados" subtitle="Un viaje compartido · reservaciones y cargos separados"><Link to="/reservaciones" className="text-sm underline">Reservaciones</Link></TopBar>
    <main className="space-y-6 overflow-auto p-4 md:p-6">
      <p className="max-w-3xl text-sm text-slate-600">Seleccione los tramos que compartirán unidad. Cada reservación conserva su folio, pasajeros y centro de costo. El importe final autorizado se reparte por número de pasajeros.</p>
      <a href="/manuales/consolidacion-traslados.html" target="_blank" rel="noreferrer" className="inline-block text-sm underline">Consultar manual de consolidación</a>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">{error}</p>}
      {message && <p role="status" className="rounded-xl bg-emerald-50 p-4 text-emerald-800">{message}</p>}
      <form onSubmit={e => { e.preventDefault(); void run(preview ? confirm : validate) }} className="space-y-5 rounded-xl border bg-white p-4 md:p-6">
        <fieldset disabled={busy || pending.current !== null} className="space-y-5">
          <legend className="mb-3 font-semibold">1. Reservaciones participantes</legend>
          <label className="block text-sm">Buscar por folio, cliente o recorrido<input className={`${field} mt-1`} value={search} onChange={e => setSearch(e.target.value)} /></label>
          <div className="max-h-64 overflow-auto rounded-lg border">
            {filtered.length === 0 && <p className="p-4 text-sm text-slate-500">No hay reservaciones elegibles para esta búsqueda.</p>}
            {filtered.map(c => <label key={c.id} className="flex cursor-pointer gap-3 border-b p-3 last:border-0">
              <input type="checkbox" className="mt-1 h-4 w-4" checked={selected.includes(c.id)} onChange={() => toggle(c)} />
              <span className="text-sm"><strong>{c.folio}</strong> · {c.clientName} · {c.passengers} pasajeros<br />{fmt.datetime(c.scheduledAt)} · {c.pickup} → {c.dropoff}</span>
            </label>)}
          </div>
          {chosen.map(c => <label key={c.id} className="block text-sm">Centro de costo / referencia administrativa de {c.folio}<input required maxLength={120} className={`${field} mt-1`} value={centers[c.id] ?? ''} onChange={e => { changed(); setCenters({ ...centers, [c.id]: e.target.value }) }} placeholder="Ej. Ventas / Proyecto Norte" /></label>)}
          <p className="font-semibold">2. Operación e importe</p>
          <div className="grid gap-4 md:grid-cols-3">
            <label className="text-sm">Unidad<select required className={`${field} mt-1`} value={vehicleId} onChange={e => { changed(); setVehicle(e.target.value) }}><option value="">Seleccione</option>{vehicles.map(v => <option key={v.id} value={v.id}>{v.plate} · {v.capacity} pasajeros</option>)}</select></label>
            <label className="text-sm">Chofer<select required className={`${field} mt-1`} value={driverId} onChange={e => { changed(); setDriver(e.target.value) }}><option value="">Seleccione</option>{drivers.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
            <label className="text-sm">Total final autorizado (MXN)<input required type="number" min="0" step="0.01" className={`${field} mt-1`} value={total} onChange={e => { changed(); setTotal(e.target.value) }} /><span className="text-xs text-slate-500">Incluye impuestos y conceptos acordados.</span></label>
          </div>
          <label className="block text-sm">Forma de pago pactada (si es cobro directo)<select className={`${field} mt-1`} value={collectionMethod} onChange={e => { changed(); setCollectionMethod(e.target.value as typeof collectionMethod) }}><option value="transfer">Transferencia</option><option value="cash">Efectivo</option><option value="card_zettle">Tarjeta</option><option value="check">Cheque</option></select></label>
          <p className="text-sm font-semibold">Orden y horario de paradas · hora de Ciudad Juárez</p>
          {stops.map((s, i) => {
            const owner = chosen.find(c => c.stops.some(stop => stop.id === s.reservationStopId))
            const original = owner?.stops.find(stop => stop.id === s.reservationStopId)
            return <div key={s.reservationStopId} className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-3">
              <div className="flex">{[-1, 1].map(dir => <button key={dir} type="button" aria-label={`${dir < 0 ? 'Subir' : 'Bajar'} parada ${i + 1}`} disabled={i + dir < 0 || i + dir >= stops.length} className="min-h-10 min-w-10 disabled:opacity-25" onClick={() => { changed(); const next = [...stops]; [next[i], next[i + dir]] = [next[i + dir]!, next[i]!]; setStops(next) }}>{dir < 0 ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />}</button>)}</div>
              <span className="min-w-40 flex-1 text-sm">{i + 1}. {original?.address}<span className="block text-xs text-slate-500">{owner?.folio}</span></span>
              <label className="text-xs">Horario de parada {i + 1}<input required type="datetime-local" className={`${field} mt-1`} value={localTime(s.plannedAt)} onChange={e => { if (!e.target.value) return; changed(); setStops(stops.map((item, j) => j === i ? { ...item, plannedAt: instant(e.target.value) } : item)) }} /></label>
            </div>
          })}
          <p className="font-semibold">3. Autorización del cliente</p>
          <div className="grid gap-4 md:grid-cols-3">
            <label className="text-sm">Contacto que autoriza<input required minLength={3} maxLength={200} className={`${field} mt-1`} value={contact} onChange={e => { changed(); setContact(e.target.value) }} /></label>
            <label className="text-sm">Fecha y hora de autorización<input required type="datetime-local" className={`${field} mt-1`} value={authorizedAt} onChange={e => { changed(); setAuthorizedAt(e.target.value) }} /></label>
            <label className="text-sm">Medio<select className={`${field} mt-1`} value={medium} onChange={e => { changed(); setMedium(e.target.value as typeof medium) }}><option value="email">Correo</option><option value="whatsapp">WhatsApp</option><option value="phone">Teléfono</option><option value="written">Por escrito</option></select></label>
          </div>
          <label className="block text-sm">Evidencia o referencia verificable<textarea required minLength={10} maxLength={2000} rows={3} className={`${field} mt-1`} value={evidence} onChange={e => { changed(); setEvidence(e.target.value) }} placeholder="Referencia del correo o conversación, fecha y condiciones aceptadas. En llamadas, registre contacto, hora y acuerdo." /></label>
          <label className="flex gap-3 text-sm"><input type="checkbox" checked={accepted} onChange={e => { setPreview(null); setAccepted(e.target.checked) }} />El cliente autorizó estos pasajeros, horarios, recorrido, total y reparto proporcional.</label>
        </fieldset>
        {preview && <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4"><p className="font-semibold">Reparto validado · {preview.passengers} pasajeros · {money(preview.total)}</p><AllocationTable rows={preview.participants.map(p => ({ folio: p.folio, passengers: p.passengers, amount: p.amount, costCenter: p.costCenter, percentage: p.percentage }))} /><p className="text-xs text-slate-600">Base {money(preview.financials.baseAmount!)} · Servicio {money(preview.financials.serviceAmount!)} · Nocturnidad {money(preview.financials.nightAmount!)} · IVA {money(preview.financials.vatAmount!)}</p></div>}
        <button className={button} disabled={busy || selected.length < 2 || !accepted}>{busy ? 'Procesando…' : preview ? 'Confirmar consolidación' : 'Validar consolidación'}</button>
      </form>
      <section className="space-y-4"><div className="flex items-center justify-between"><h2 className="font-semibold">Consolidaciones registradas</h2><button type="button" className="flex min-h-11 items-center gap-2 text-sm" disabled={busy} onClick={() => void run(load)}><RefreshCw className="h-4 w-4" />Actualizar</button></div>
        {rows.length === 0 && <p className="text-sm text-slate-500">Aún no hay consolidaciones registradas.</p>}
        {rows.map(row => <article key={row.id} id={row.id} className={`space-y-3 rounded-xl border bg-white p-4 ${params.get('id') === row.id ? 'ring-2 ring-violet-400' : ''}`}>
          <div className="flex flex-wrap justify-between gap-2"><strong>{row.operation.folio} · {row.operation.passengers} pasajeros</strong><span>{row.status === 'closed' ? 'Cierre registrado' : row.status === 'reversed' ? 'Deshecha' : row.operation.status === 'completed' ? 'Pendiente de cierre' : 'Activa'} · {money(row.total)}</span></div>
          <p className="text-sm">{fmt.datetime(row.operation.scheduledAt)} · {row.operation.driver?.name ?? 'Sin chofer'} · {row.operation.vehicle?.plate ?? 'Sin unidad'}</p>
          <AllocationTable rows={row.participations.map(p => ({ folio: p.reservation.folio, passengers: p.passengers, amount: p.amount, costCenter: p.costCenter }))} />
          <details className="text-sm"><summary className="cursor-pointer">Autorización del cliente</summary><p className="mt-2">{row.authorization.contact} · {fmt.datetime(row.authorization.authorizedAt)} · {row.authorization.medium}</p><p className="whitespace-pre-wrap">{row.authorization.evidence}</p></details>
          <div className="flex flex-wrap gap-3"><Link className="py-2 text-sm underline" to={`/reservaciones?open=${encodeURIComponent(row.operation.folio)}`}>Ver viaje operativo</Link>
            {row.status === 'active' && row.operation.operationalStatus === 'assigned' && <button disabled={busy} type="button" className="text-sm text-red-700 underline" onClick={() => { if (window.confirm('¿Deshacer la consolidación? Las reservaciones quedarán confirmadas y requerirán asignar unidad y chofer nuevamente.')) void run(async () => { await api.consolidations.reverse(row.id); await load() }) }}>Deshacer consolidación</button>}
            {row.status === 'active' && ['completed', 'finishing'].includes(row.operation.operationalStatus ?? '') && <button type="button" className={button} onClick={() => setCloseId(closeId === row.id ? null : row.id)}>Registrar cierre conjunto</button>}
          </div>
          {closeId === row.id && <div className="flex flex-wrap items-end gap-3 rounded-lg bg-slate-50 p-4"><p className="w-full text-sm">Se crearán los cargos indicados para cada reservación. En cobro directo, confirmar registra también el dinero recibido.</p><label className="text-sm">Forma de pago<select className={`${field} mt-1`} value={method} onChange={e => setMethod(e.target.value as typeof method)}><option value="transfer">Transferencia</option><option value="cash">Efectivo</option><option value="card_zettle">Tarjeta</option></select></label><button disabled={busy} type="button" className={button} onClick={() => void run(async () => { await api.consolidations.close(row.id, method); setCloseId(null); await load(); setMessage('Cierre registrado. Los cargos están disponibles por reservación para facturación.') })}>Confirmar cierre por {money(row.total)}</button></div>}
        </article>)}
      </section>
    </main>
  </div>
}

function AllocationTable({ rows }: { rows: { folio: string; passengers: number; amount: string; costCenter: string; percentage?: string }[] }) {
  const totalPax = rows.reduce((s, r) => s + r.passengers, 0)
  return <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b"><th className="p-2">Reservación</th><th className="p-2">Centro de costo</th><th className="p-2">PAX</th><th className="p-2">Proporción</th><th className="p-2 text-right">Cargo</th></tr></thead><tbody>{rows.map(r => <tr key={r.folio} className="border-b last:border-0"><td className="p-2"><Link className="underline" to={`/reservaciones?open=${encodeURIComponent(r.folio)}`}>{r.folio}</Link></td><td className="p-2">{r.costCenter}</td><td className="p-2">{r.passengers}</td><td className="p-2">{r.percentage ?? (100 * r.passengers / totalPax).toFixed(2)} %</td><td className="whitespace-nowrap p-2 text-right font-semibold">{money(r.amount)}</td></tr>)}</tbody></table></div>
}
