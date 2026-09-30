import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { businessDateKey, businessTimeValue, businessDateTimeToInstant, TRIP_CATEGORY_LABELS, MANUAL_COMPLETION_LABEL,
  type RegularizationContext, type RegularizationProposal, type RegularizationPreview, type RegularizationCommand } from '@divoc/shared-types'
import TopBar from '@/components/layout/TopBar'
import { useAuth } from '@/contexts/AuthContext'
import { api } from '@/lib/api'

const input = 'w-full rounded-xl border border-line-control bg-white px-3 py-2 text-sm'
const button = 'rounded-xl border border-line-control px-4 py-2 text-sm font-medium disabled:opacity-50'
const local = (v: string) => v ? `${businessDateKey(v)}T${businessTimeValue(v)}` : ''
const instant = (v: string) => businessDateTimeToInstant(v.slice(0,10), v.slice(11)).toISOString()
const cash = (v: string | number | null) => v == null ? '—' : Number(v).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })
const loaders = {
  clients: async (search: string) => (await api.clients.list({ search, limit: 30 })).data.map(x => ({ id: x.id, name: x.name })),
  drivers: async (search: string) => (await api.drivers.list({ search, limit: 30 })).data.map(x => ({ id: x.id, name: x.name })),
  vehicles: async (search: string) => (await api.vehicles.list({ search, limit: 30 })).data.map(x => ({ id: x.id, name: `${x.plate} · ${x.brand} ${x.model}` })),
  passengers: async (search: string) => (await api.passengers.list({ search, limit: 30 })).data.map(x => ({ id: x.id, name: x.name })),
}
function Choice({ label, kind, value, name, onChange }: { label: string; kind: keyof typeof loaders; value: string; name?: string; onChange: (id: string, name: string) => void }) {
  const [search, setSearch] = useState(''), [rows,setRows] = useState<Array<{ id: string; name: string }>>([]), [error,setError] = useState('')
  useEffect(() => { let alive = true; const timer = setTimeout(() => { loaders[kind](search).then(v => { if (alive) { setRows(v); setError('') } }).catch(() => { if (alive) setError('No se pudo cargar el catálogo') }) }, 250); return () => { alive = false; clearTimeout(timer) } }, [search,kind])
  return <fieldset><legend className="text-sm font-medium">{label}</legend><input className={input} aria-label={`Buscar ${label}`} placeholder="Buscar…" value={search} onChange={e => setSearch(e.target.value)} />
    <select className={input} aria-label={label} value={value} onChange={e => onChange(e.target.value,rows.find(r => r.id === e.target.value)?.name ?? '')}><option value="">Seleccionar…</option>
      {value && !rows.some(r => r.id === value) && <option value={value}>{name || 'Selección guardada'}</option>}{rows.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select>{error && <p role="alert">{error}</p>}</fieldset>
}
function Field({ label, value, onChange, type = 'text' }: { label: string; value: string | number; onChange: (v: string) => void; type?: string }) {
  return <label className="block text-sm">{label}<input required className={input} type={type} value={value} step={type === 'number' ? '0.01' : undefined} min={type === 'number' ? 0 : undefined} onChange={e => onChange(e.target.value)} /></label>
}
export default function RegularizarServicio() {
  const { id = '' } = useParams(), { user } = useAuth()
  const [context,setContext] = useState<RegularizationContext | null>(null), [p,setP] = useState<RegularizationProposal | null>(null)
  const [preview,setPreview] = useState<RegularizationPreview | null>(null), [command,setCommand] = useState<RegularizationCommand | null>(null)
  const [error,setError] = useState(''), [busy,setBusy] = useState(false), [attested,setAttested] = useState(false)
  const [evidence,setEvidence] = useState<Array<{ id: string; name: string }>>([])
  const [collection,setCollection] = useState({ amount: '', method: 'transfer' as 'transfer' | 'cash' | 'card_zettle', receivedAt: local(new Date().toISOString()), reference: '' })
  const key = useRef<string>(crypto.randomUUID()), collectionKey = useRef<string>(crypto.randomUUID()), saving = useRef(false)
  const storageKey = `divoc-regularization-${user?.id}-${id}`
  const load = () => api.regularization.context(id).then(c => { setContext(c); setP(c.proposal); const saved = sessionStorage.getItem(storageKey); if (saved && !c.regularization) { try { setP(JSON.parse(saved).command.proposal) } catch { /* ignore obsolete draft */ } } })
  useEffect(() => { if (user?.role !== 'admin') return; load().catch(e => setError(e.message));
    const receipt = sessionStorage.getItem(`${storageKey}-collection`); if (receipt) { try { const v = JSON.parse(receipt); collectionKey.current = v.idempotencyKey; setCollection({ ...v, amount: String(v.amount), receivedAt: local(v.receivedAt) }) } catch { /* ignore obsolete draft */ } }
    const saved = sessionStorage.getItem(storageKey); if (saved) { try { const pending = JSON.parse(saved) as { command: RegularizationCommand; preview: RegularizationPreview }; setCommand(pending.command); setPreview(pending.preview); key.current = pending.command.idempotencyKey } catch { sessionStorage.removeItem(storageKey) } }
  }, [id,user?.id])
  if (user?.role !== 'admin') return <Navigate to="/reservaciones" replace />
  const patch = (value: Partial<RegularizationProposal>) => { setP(old => old ? { ...old,...value } : old); setPreview(null); setCommand(null) }
  async function run(fn: () => Promise<void>) { if (saving.current) return; saving.current = true; setBusy(true); setError(''); try { await fn() } catch (e) { setError((e as Error).message) } finally { setBusy(false); saving.current = false } }
  async function upload(files: FileList | null) {
    if (!files || !p) return
    await run(async () => {
      if (files.length + p.evidenceIds.length > 5) throw new Error('Máximo cinco evidencias')
      for (const f of Array.from(files)) {
        if (f.size > 10 * 1024 * 1024) throw new Error(`${f.name}: máximo 10 MB`)
        const content = await new Promise<string>((resolve,reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(',')[1]!); reader.onerror = reject; reader.readAsDataURL(f) })
        const saved = await api.regularization.upload({ name: f.name, mime: f.type, content })
        setEvidence(old => [...old,saved]); setP(old => old ? { ...old,evidenceIds: [...old.evidenceIds,saved.id] } : old)
      }
    })
  }
  return <div><TopBar title="Regularizar servicio realizado" /><main className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
    <Link className="text-sm underline" to={`/reservaciones?open=${id}`}>Volver a la reservación</Link>
    {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">{error}</p>}
    {!context || !p ? <p>Cargando reservación…</p> : <>
      <section className="rounded-2xl border bg-white p-5"><h1 className="text-xl font-semibold">{context.reservation.folio}</h1><p>Estado: {context.regularization ? MANUAL_COMPLETION_LABEL : context.reservation.status}</p><p>Programación: {local(context.reservation.scheduledAt).replace('T',' ')} · Horarios de Ciudad Juárez</p></section>
      {context.regularization ? <>
        <section className="space-y-3 rounded-2xl border bg-white p-5"><h2 className="text-lg font-semibold">{MANUAL_COMPLETION_LABEL}</h2><p>{context.regularization.actorName} · {local(context.regularization.createdAt).replace('T',' ')}</p><p><strong>Motivo:</strong> {context.regularization.reason}</p><p>{context.regularization.notes}</p>
          <p>Total: {cash(context.reservation.total)} · Aplicado al servicio: {cash(context.reservation.paid)} · Saldo: {cash(context.reservation.balance)}</p>
          <p>Chofer: {context.reservation.driverName} · Unidad: {context.reservation.vehicleName} · Cliente: {context.reservation.clientName}</p>
          <p>{context.regularization.proposal.pickup} → {context.regularization.proposal.dropoff}</p>
          <p>Inicio real: {local(context.regularization.proposal.startedAt).replace('T',' ')} · Término real: {local(context.regularization.proposal.completedAt).replace('T',' ')}</p>
          <p>Pasajeros: {context.regularization.proposal.passengers.map(v => v.name).join(', ')}</p>
          <p>Espera: {context.regularization.proposal.waitingMinutes} min / {cash(context.regularization.proposal.waitingAmount)} · Kilómetros adicionales: {context.regularization.proposal.extraKm} / {cash(context.regularization.proposal.extraKmAmount)}</p>
          {context.regularization.proposal.extras.map((v,i) => <p key={i}>{v.description}: {cash(v.amount)}</p>)}
          <p>La cancelación original y los datos anteriores permanecen en Auditoría.</p>
          {context.regularization.evidence.map(f => <button key={f.id} className={button} onClick={() => run(async () => { const blob = await api.regularization.evidence(f.id); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(url),1000) })}>{f.name}</button>)}
          <Link className="block underline" to="/facturacion">Gestionar facturación y pagos</Link><Link className="block underline" to="/reportes/comisiones">Comisiones al cobrar</Link>
        </section>
        {Number(context.reservation.balance) > 0 && !context.reservation.invoiced && <form className="space-y-4 rounded-2xl border bg-white p-5" onSubmit={e => { e.preventDefault(); run(async () => { const receipt = { ...collection, amount: Number(collection.amount), receivedAt: instant(collection.receivedAt), idempotencyKey: collectionKey.current }; sessionStorage.setItem(`${storageKey}-collection`,JSON.stringify(receipt)); await api.regularization.collect(id,receipt); sessionStorage.removeItem(`${storageKey}-collection`); collectionKey.current = crypto.randomUUID(); await load() }) }}>
          <h2 className="text-lg font-semibold">Registrar cobro recibido</h2><p>Capture únicamente dinero recibido. La comisión se reconoce proporcionalmente al cobro.</p>
          <Field label="Importe recibido" value={collection.amount} type="number" onChange={amount => setCollection(c => ({ ...c,amount }))} />
          <Field label="Fecha y hora del cobro" value={collection.receivedAt} type="datetime-local" onChange={receivedAt => setCollection(c => ({ ...c,receivedAt }))} />
          <label>Medio<select className={input} value={collection.method} onChange={e => setCollection(c => ({ ...c,method: e.target.value as typeof c.method }))}><option value="transfer">Transferencia</option><option value="cash">Efectivo</option><option value="card_zettle">Tarjeta</option></select></label>
          <Field label="Referencia del cobro" value={collection.reference} onChange={reference => setCollection(c => ({ ...c,reference }))} /><button className={button} disabled={busy}>Registrar cobro</button>
        </form>}
      </> : context.issue ? <p role="alert" className="rounded-xl bg-amber-50 p-4">{context.issue}</p> : preview && command ? <section className="space-y-4 rounded-2xl border bg-white p-5">
        <h2 className="text-lg font-semibold">Revisar regularización</h2><div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr><th>Dato</th><th>Antes</th><th>Después</th></tr></thead><tbody>{preview.changes.map(c => <tr className="border-t" key={c.field}><td className="p-2">{c.field}</td><td>{c.before}</td><td>{c.after}</td></tr>)}</tbody></table></div>
        <p>Tarifa y adicionales: {cash(preview.fare)} · Servicio: {cash(preview.serviceAmount)} · Nocturno: {cash(preview.nightAmount)} · IVA: {cash(preview.vatAmount)}</p>
        <p className="font-semibold">Total: {cash(preview.total)} · Pagos aplicables: {cash(preview.paid)} · Saldo: {cash(preview.balance)}</p>
        <p>Comisión: {preview.commissionPercent}% sobre {cash(preview.commissionBase)} sin IVA ni propina. Potencial al cobrar el total: {cash(preview.commissionPotential)}.</p>
        <p>Motivo: {command.proposal.reason}</p><p>Evidencias: {command.proposal.evidenceIds.length}</p>
        <label className="flex gap-3"><input type="checkbox" checked={attested} onChange={e => setAttested(e.target.checked)} />Confirmo que el servicio sí se realizó y que los datos capturados corresponden a su ejecución real.</label>
        <div className="flex gap-3"><button className={button} disabled={busy} onClick={() => { sessionStorage.removeItem(storageKey); setPreview(null); setCommand(null); key.current = crypto.randomUUID() }}>Editar captura</button>
          <button className={`${button} bg-divoc-ink text-white`} disabled={busy || !attested} onClick={() => run(async () => { sessionStorage.setItem(storageKey,JSON.stringify({ command,preview })); await api.regularization.confirm(id,command); sessionStorage.removeItem(storageKey); await load(); setCommand(null); setPreview(null) })}>{busy ? 'Guardando…' : 'Confirmar regularización'}</button></div>
      </section> : <form className="space-y-5" onSubmit={e => { e.preventDefault(); run(async () => { const result = await api.regularization.preview(id,p); setPreview(result); setCommand({ proposal: p,previewHash: result.previewHash,idempotencyKey: key.current }); setAttested(false) }) }}>
        <fieldset disabled={busy} className="space-y-5">
          <section className="grid gap-4 rounded-2xl border bg-white p-5 sm:grid-cols-2"><h2 className="text-lg font-semibold sm:col-span-2">Ejecución real</h2>
            <Choice label="Chofer" kind="drivers" value={p.driverId} name={context.reservation.driverName} onChange={(driverId) => { patch({ driverId }); if (driverId) api.drivers.get(driverId).then(({ driver }) => setP(old => old?.driverId === driverId ? { ...old, commissionPercent: Number(driver.commissionPct ?? 0) } : old)).catch(() => setError('Confirme manualmente el porcentaje de comisión del chofer')) }} />
            <Choice label="Unidad" kind="vehicles" value={p.vehicleId} name={context.reservation.vehicleName} onChange={(vehicleId) => patch({ vehicleId })} />
            <Field label="Inicio real" type="datetime-local" value={local(p.startedAt)} onChange={v => patch({ startedAt: v ? instant(v) : '' })} />
            <Field label="Término real" type="datetime-local" value={local(p.completedAt)} onChange={v => patch({ completedAt: v ? instant(v) : '' })} />
            <Field label="Origen" value={p.pickup} onChange={pickup => patch({ pickup })} /><Field label="Destino" value={p.dropoff} onChange={dropoff => patch({ dropoff })} />
            <label>Tipo de servicio<select className={input} value={p.category} onChange={e => patch({ category: e.target.value as RegularizationProposal['category'] })}>{Object.entries(TRIP_CATEGORY_LABELS).map(([v,label]) => <option key={v} value={v}>{label}</option>)}</select></label>
            <Choice label="Cliente" kind="clients" value={p.clientId} name={context.reservation.clientName} onChange={clientId => patch({ clientId })} />
          </section>
          <section className="space-y-4 rounded-2xl border bg-white p-5"><h2 className="text-lg font-semibold">Pasajeros</h2>{p.passengers.map((person,i) => <div key={i} className="grid gap-3 border-t pt-3 sm:grid-cols-2">
            <Choice label={`Pasajero ${i+1} del catálogo (opcional)`} kind="passengers" value={person.passengerId ?? ''} name={person.name} onChange={(passengerId,name) => patch({ passengers: p.passengers.map((v,j) => j === i ? { ...v,passengerId: passengerId || undefined,name: name || v.name } : v) })} />
            <Field label={`Nombre del pasajero ${i+1}`} value={person.name} onChange={name => patch({ passengers: p.passengers.map((v,j) => j === i ? { ...v,name } : v) })} />
            {context.reservation.stops.length > 2 && (['pickupStopId','dropoffStopId'] as const).map(k => <label key={k}>{k === 'pickupStopId' ? 'Subida' : 'Bajada'}<select required className={input} value={person[k] ?? ''} onChange={e => patch({ passengers: p.passengers.map((v,j) => j === i ? { ...v,[k]: e.target.value } : v) })}><option value="">Seleccionar…</option>{context.reservation.stops.map(s => <option key={s.id} value={s.id}>{s.address}</option>)}</select></label>)}
            {p.passengers.length > 1 && <button type="button" className={button} onClick={() => patch({ passengers: p.passengers.filter((_,j) => j !== i) })}>Quitar pasajero</button>}
          </div>)}<button type="button" className={button} onClick={() => patch({ passengers: [...p.passengers,{ name: '' }] })}>Agregar pasajero</button></section>
          <section className="grid gap-4 rounded-2xl border bg-white p-5 sm:grid-cols-2"><h2 className="text-lg font-semibold sm:col-span-2">Importe a cobrar</h2><p className="sm:col-span-2">Importes en MXN antes de IVA y recargos. Confirme las condiciones pactadas del servicio. IVA: {context.reservation.vatRate === 'reduced_8' ? '8%' : '16%'}.</p>
            {([['fare','Tarifa base'],['waitingMinutes','Minutos de espera'],['waitingAmount','Cargo por espera'],['extraKm','Kilómetros adicionales'],['extraKmAmount','Cargo por kilómetros'],['servicePercent','Servicio (%)'],['nightPercent','Nocturno (%)'],['commissionPercent','Comisión del chofer (%) confirmada para este servicio']] as const).map(([k,label]) => <Field key={k} label={label} type="number" value={p[k]} onChange={v => patch({ [k]: Number(v) })} />)}
            <Field label="Vencimiento del saldo pactado" type="datetime-local" value={local(p.dueAt)} onChange={v => patch({ dueAt: v ? instant(v) : '' })} />
            {p.extras.map((extra,i) => <div key={i} className="space-y-2 sm:col-span-2"><Field label="Cargo extraordinario" value={extra.description} onChange={description => patch({ extras: p.extras.map((v,j) => j === i ? { ...v,description } : v) })} /><Field label="Importe extraordinario" type="number" value={extra.amount} onChange={v => patch({ extras: p.extras.map((x,j) => j === i ? { ...x,amount: Number(v) } : x) })} /><button type="button" className={button} onClick={() => patch({ extras: p.extras.filter((_,j) => j !== i) })}>Quitar cargo</button></div>)}
            <button type="button" className={button} onClick={() => patch({ extras: [...p.extras,{ description: '',amount: 0 }] })}>Agregar cargo extraordinario</button>
          </section>
          <section className="space-y-4 rounded-2xl border bg-white p-5"><h2 className="text-lg font-semibold">Justificación y evidencia</h2><label className="block">Motivo obligatorio<textarea required minLength={10} maxLength={2000} className={input} value={p.reason} onChange={e => patch({ reason: e.target.value })} /></label><label className="block">Observaciones<textarea className={input} value={p.notes} onChange={e => patch({ notes: e.target.value })} /></label>
            <label className="block">Evidencia opcional (PDF, JPG, PNG o WebP; hasta 5 archivos de 10 MB)<input className={input} type="file" multiple accept="application/pdf,image/jpeg,image/png,image/webp" onChange={e => upload(e.target.files)} /></label>
            {evidence.map(f => <div key={f.id}>{f.name} <button className="underline" type="button" onClick={() => { setEvidence(v => v.filter(e => e.id !== f.id)); patch({ evidenceIds: p.evidenceIds.filter(id => id !== f.id) }) }}>Quitar</button></div>)}
          </section><button className={`${button} bg-divoc-ink text-white`} disabled={busy}>{busy ? 'Validando…' : 'Revisar regularización'}</button>
        </fieldset>
      </form>}
    </>}
  </main></div>
}
