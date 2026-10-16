import { canRegularizeServices } from '@divoc/shared-types'
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Check, CheckCircle2, ClipboardCheck, Clock3, CreditCard, Download, FileCheck2, FileText, MapPin, Paperclip, Plus, ReceiptText, ShieldCheck, Trash2, Users, Wallet } from 'lucide-react'
import { businessDateKey, businessTimeValue, businessDateTimeToInstant, TRIP_CATEGORY_LABELS, MANUAL_COMPLETION_LABEL,
  type RegularizationContext, type RegularizationProposal, type RegularizationPreview, type RegularizationCommand, type RegularizationCollection } from '@divoc/shared-types'
import TopBar from '@/components/layout/TopBar'
import StatusBadge from '@/components/ui/StatusBadge'
import { CatalogChoice, Field, LoadingCards, Metric, Notice, Section, control, money, primaryAction, quietAction, secondaryAction } from '@/components/regularization/RegularizationUI'
import RegularizationReview, { dateTime } from '@/components/regularization/RegularizationReview'
import { useAuth } from '@/contexts/AuthContext'
import { api } from '@/lib/api'

const local = (v: string) => v ? `${businessDateKey(v)}T${businessTimeValue(v)}` : ''
const instant = (v: string) => businessDateTimeToInstant(v.slice(0, 10), v.slice(11)).toISOString()
const rejected = (e: unknown) => typeof e === 'object' && e !== null && 'status' in e && Number(e.status) >= 400 && Number(e.status) < 500

export default function RegularizarServicio() {
  const { id = '' } = useParams(), { user } = useAuth()
  const [context, setContext] = useState<RegularizationContext | null>(null), [p, setP] = useState<RegularizationProposal | null>(null)
  const [preview, setPreview] = useState<RegularizationPreview | null>(null), [command, setCommand] = useState<RegularizationCommand | null>(null)
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [attested, setAttested] = useState(false)
  const [pendingConfirmation, setPendingConfirmation] = useState(false), [pendingReceipt, setPendingReceipt] = useState<RegularizationCollection | null>(null)
  const [catalogLabels, setCatalogLabels] = useState<Record<string, string>>({})
  const [evidence, setEvidence] = useState<Array<{ id: string; name: string }>>([])
  const [collection, setCollection] = useState({ amount: '', method: 'transfer' as 'transfer' | 'cash' | 'card_zettle', receivedAt: local(new Date().toISOString()), reference: '' })
  const key = useRef<string>(crypto.randomUUID()), collectionKey = useRef<string>(crypto.randomUUID()), saving = useRef(false)
  const errorRef = useRef<HTMLDivElement>(null), stageRef = useRef<HTMLDivElement>(null)
  const storageKey = `divoc-regularization-${user?.id}-${id}`
  const load = () => api.regularization.context(id).then(c => {
    setContext(c); setP(c.proposal)
    const saved = sessionStorage.getItem(storageKey)
    if (saved && !c.regularization) { try { setP(JSON.parse(saved).command.proposal) } catch { /* ignore obsolete draft */ } }
  })
  useEffect(() => {
    if (!canRegularizeServices(user)) return
    load().catch(e => setError(e.message))
    const receipt = sessionStorage.getItem(`${storageKey}-collection`)
    if (receipt) { try { const v = JSON.parse(receipt) as RegularizationCollection; setPendingReceipt(v); collectionKey.current = v.idempotencyKey; setCollection({ ...v, amount: String(v.amount), receivedAt: local(v.receivedAt) }) } catch { /* ignore obsolete draft */ } }
    const saved = sessionStorage.getItem(storageKey)
    if (saved) { try { const pending = JSON.parse(saved) as { command: RegularizationCommand; preview: RegularizationPreview }; setCommand(pending.command); setPreview(pending.preview); key.current = pending.command.idempotencyKey; setPendingConfirmation(true) } catch { sessionStorage.removeItem(storageKey) } }
  }, [id, user?.id])
  useEffect(() => { if (error) errorRef.current?.focus() }, [error])
  useEffect(() => { if (preview || context?.regularization) { stageRef.current?.focus(); stageRef.current?.scrollIntoView({ block: 'start' }) } }, [!!preview, !!context?.regularization])
  if (!canRegularizeServices(user)) return <Navigate to="/reservaciones" replace />
  const patch = (value: Partial<RegularizationProposal>) => { setP(old => old ? { ...old, ...value } : old); setPreview(null); setCommand(null) }
  async function run(fn: () => Promise<void>) {
    if (saving.current) return
    saving.current = true; setBusy(true); setError('')
    try { await fn() } catch (e) { setError(e instanceof TypeError ? 'No se pudo confirmar la respuesta del servidor. Revise su conexión y reintente la misma operación.' : (e as Error).message) }
    finally { setBusy(false); saving.current = false }
  }
  async function upload(files: FileList | null) {
    if (!files || !p) return
    await run(async () => {
      if (files.length + p.evidenceIds.length > 5) throw new Error('Puede adjuntar hasta cinco evidencias.')
      for (const f of Array.from(files)) {
        if (f.size > 10 * 1024 * 1024) throw new Error(`${f.name}: el tamaño máximo es 10 MB.`)
        if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(f.type)) throw new Error(`${f.name}: seleccione un archivo PDF, JPG, PNG o WebP.`)
        const content = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(',')[1]!); reader.onerror = reject; reader.readAsDataURL(f) })
        const saved = await api.regularization.upload({ name: f.name, mime: f.type, content })
        setEvidence(old => [...old, saved]); setP(old => old ? { ...old, evidenceIds: [...old.evidenceIds, saved.id] } : old)
      }
    })
  }
  async function confirm() {
    if (!command || !preview) return
    await run(async () => {
      sessionStorage.setItem(storageKey, JSON.stringify({ command, preview })); setPendingConfirmation(true)
      try { await api.regularization.confirm(id, command) } catch (e) {
        if (rejected(e)) { sessionStorage.removeItem(storageKey); setPendingConfirmation(false) }
        throw e
      }
      sessionStorage.removeItem(storageKey); setPendingConfirmation(false)
      await load(); setCommand(null); setPreview(null)
    })
  }
  async function collect() {
    await run(async () => {
      const receipt = pendingReceipt ?? { ...collection, amount: Number(collection.amount), receivedAt: instant(collection.receivedAt), idempotencyKey: collectionKey.current }
      sessionStorage.setItem(`${storageKey}-collection`, JSON.stringify(receipt)); setPendingReceipt(receipt)
      try { await api.regularization.collect(id, receipt) } catch (e) {
        if (rejected(e)) { sessionStorage.removeItem(`${storageKey}-collection`); setPendingReceipt(null) }
        throw e
      }
      // Refresh first: if the read fails, keep the same receipt for a safe retry.
      await load()
      sessionStorage.removeItem(`${storageKey}-collection`); setPendingReceipt(null)
      collectionKey.current = crypto.randomUUID(); setCollection(c => ({ ...c, amount: '', reference: '' }))
    })
  }
  const done = context?.regularization
  const stage = done ? 2 : preview ? 1 : 0
  return <div className="min-h-screen bg-surface-raised text-content">
    <TopBar title="Regularizar servicio" subtitle="Centro Operativo · Captura excepcional" />
    <main className="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
      <Link className="inline-flex min-h-10 items-center gap-2 text-ops-control text-content-secondary-on-tint hover:underline" to={`/reservaciones?open=${id}`}><ArrowLeft className="h-4 w-4" aria-hidden="true" />Volver a la reservación</Link>
      {error && <div ref={errorRef} tabIndex={-1} className="scroll-mt-28"><Notice danger>{error}</Notice>{!context && <button className={secondaryAction} onClick={() => run(load)} disabled={busy}>Reintentar carga</button>}</div>}
      {!context || !p ? !error && <LoadingCards /> : <>
        <section className="overflow-hidden rounded-xl border border-line bg-surface shadow-sm" aria-label="Reservación y progreso">
          <div className="h-1 bg-divoc-gold" />
          <div className="flex flex-wrap items-start justify-between gap-4 p-4 sm:p-6">
            <div className="min-w-0"><p className="text-ops-label uppercase tracking-wider text-content-secondary">Reservación</p><p className="mt-1 break-words text-ops-page">{context.reservation.folio}</p><p className="mt-1 text-ops-body text-content-secondary">{context.reservation.clientName || 'Cliente por confirmar'}</p></div>
            <div className="space-y-2 [&>span]:whitespace-normal"><StatusBadge status={done ? 'manual_completed' : context.reservation.status} /><p className="flex items-center gap-1.5 text-ops-caption text-content-secondary"><ShieldCheck className="h-4 w-4" aria-hidden="true" />Historial de auditoría</p></div>
          </div>
          <div ref={stageRef} tabIndex={-1} className="scroll-mt-28 border-t border-line bg-surface-raised px-4 py-4 sm:px-6">
            <ol aria-label="Progreso de regularización" className="grid grid-cols-3 gap-2 sm:gap-4">{['Capturar servicio', 'Revisar cambios', 'Gestionar cobro'].map((label, i) => <li key={label} aria-current={stage === i ? 'step' : undefined} className={`flex min-w-0 flex-col items-start gap-2 sm:flex-row sm:items-center ${stage === i ? 'text-content' : 'text-content-secondary'}`}>
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-ops-label ${stage >= i ? 'bg-divoc-navy text-white' : 'border border-line-control bg-surface'}`}>{stage > i ? <Check className="h-4 w-4" aria-hidden="true" /> : i + 1}</span><span className={stage === i ? 'text-ops-label sm:text-ops-control' : 'text-ops-caption sm:text-ops-body'}>{label}</span>
            </li>)}</ol>
          </div>
        </section>
        {done ? <>
          <div className="flex items-start gap-3 rounded-xl border border-status-success/20 bg-status-success-bg p-4 text-status-success"><CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0" aria-hidden="true" /><div><h2 className="text-ops-panel">{MANUAL_COMPLETION_LABEL}</h2><p className="mt-1 text-ops-body">La reservación conserva su folio y está disponible para cobro y facturación.</p></div></div>
          <div className="grid gap-3 sm:grid-cols-3"><Metric label="Total del servicio" value={money(context.reservation.total)} /><Metric label="Cobrado / aplicado" value={money(context.reservation.paid)} /><Metric label="Saldo por cobrar" value={money(context.reservation.balance)} emphasized /></div>
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
            <div className="min-w-0 space-y-5">
              <Section title="Servicio realizado" description="Horarios de Ciudad Juárez" icon={MapPin}>
                <dl className="grid gap-4 sm:grid-cols-2">{[['Chofer', context.reservation.driverName], ['Unidad', context.reservation.vehicleName], ['Cliente', context.reservation.clientName], ['Tipo de servicio', TRIP_CATEGORY_LABELS[done.proposal.category]], ['Inicio real', dateTime(done.proposal.startedAt)], ['Término real', dateTime(done.proposal.completedAt)]].map(([label, value]) => <div key={label}><dt className="text-ops-caption text-content-secondary">{label}</dt><dd className="mt-1 break-words text-ops-control">{value || 'Sin registrar'}</dd></div>)}</dl>
                <div className="space-y-4 rounded-lg border border-line bg-surface-raised p-4">{[['Origen', done.proposal.pickup], ['Destino', done.proposal.dropoff]].map(([label, value]) => <div key={label} className="flex gap-3"><MapPin aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-content-accent" /><div><p className="text-ops-caption text-content-secondary">{label}</p><p className="mt-1 break-words">{value}</p></div></div>)}</div>
                <div><p className="text-ops-label text-content-secondary">Pasajeros · {done.proposal.passengers.length}</p><p className="mt-2 break-words">{done.proposal.passengers.map(v => v.name).join(', ')}</p></div>
                <dl className="space-y-2 border-t border-line pt-4">{[['Espera', `${done.proposal.waitingMinutes} min · ${money(done.proposal.waitingAmount)}`], ['Kilómetros adicionales', `${done.proposal.extraKm} km · ${money(done.proposal.extraKmAmount)}`], ...done.proposal.extras.map(v => [v.description, money(v.amount)])].map(([label, value], i) => <div key={i} className="flex flex-wrap justify-between gap-2"><dt className="break-words text-content-secondary">{label}</dt><dd className="tabular-nums">{value}</dd></div>)}</dl>
              </Section>
              <Section title="Trazabilidad del registro" description={`${done.actorName} · ${dateTime(done.createdAt)}`} icon={ShieldCheck}>
                <div><p className="text-ops-label text-content-secondary">Motivo de regularización</p><p className="mt-2 whitespace-pre-wrap break-words">{done.reason}</p></div>
                {done.notes && <div><p className="text-ops-label text-content-secondary">Observaciones</p><p className="mt-2 whitespace-pre-wrap break-words">{done.notes}</p></div>}
                <p className="text-ops-caption text-content-secondary">El estado original y los datos anteriores permanecen en Auditoría.</p>
                {done.evidence.length > 0 && <div className="space-y-2"><p className="text-ops-label text-content-secondary">Evidencias · {done.evidence.length}</p>{done.evidence.map(f => <button key={f.id} disabled={busy} className={`${secondaryAction} w-full justify-between text-left`} onClick={() => run(async () => { const blob = await api.regularization.evidence(f.id); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000) })}><span className="min-w-0 break-all">{f.name}</span><Download aria-hidden="true" className="h-4 w-4 shrink-0" /></button>)}</div>}
              </Section>
            </div>
            <aside className="min-w-0 space-y-5 xl:sticky xl:top-28" aria-label="Cobro y facturación">
              {(Number(context.reservation.balance) > 0 && !context.reservation.invoiced) || pendingReceipt ? <Section title="Registrar cobro recibido" description="La comisión se reconoce proporcionalmente al cobro." icon={CreditCard}>
                <form className="space-y-4" onSubmit={e => { e.preventDefault(); collect() }}>
                  {pendingReceipt && <Notice>La respuesta del cobro está pendiente de verificar. Conservamos los datos enviados; verifique el resultado con el botón inferior.</Notice>}
                  <fieldset disabled={busy || !!pendingReceipt} className="space-y-4">
                    <Field label="Importe recibido" hint={`Saldo disponible: ${money(context.reservation.balance)} MXN`} value={collection.amount} min={0.01} max={pendingReceipt ? undefined : Number(context.reservation.balance)} type="number" onChange={amount => setCollection(c => ({ ...c, amount }))} />
                    <Field label="Fecha y hora del cobro" hint="Horario de Ciudad Juárez" value={collection.receivedAt} type="datetime-local" max={local(new Date().toISOString())} onChange={receivedAt => setCollection(c => ({ ...c, receivedAt }))} />
                    <label className="block text-ops-control">Medio de pago<select className={`${control} mt-1.5`} value={collection.method} onChange={e => setCollection(c => ({ ...c, method: e.target.value as typeof c.method }))}><option value="transfer">Transferencia</option><option value="cash">Efectivo</option><option value="card_zettle">Tarjeta</option></select></label>
                    <Field label="Referencia del cobro" hint="Folio del recibo, transferencia o comprobante." minLength={3} maxLength={200} value={collection.reference} onChange={reference => setCollection(c => ({ ...c, reference }))} />
                  </fieldset>
                  <button className={`${primaryAction} w-full`} disabled={busy}><ReceiptText className="h-4 w-4 shrink-0" aria-hidden="true" />{busy ? 'Verificando…' : pendingReceipt ? 'Verificar cobro registrado' : 'Registrar cobro'}</button>
                </form>
              </Section> : <div className="rounded-xl border border-line bg-surface p-5"><CheckCircle2 className="mb-3 h-6 w-6 text-status-success" aria-hidden="true" /><h2 className="text-ops-panel">{Number(context.reservation.balance) === 0 ? 'Servicio liquidado' : 'Cobro desde Facturación'}</h2><p className="mt-2 text-ops-body text-content-secondary">{Number(context.reservation.balance) === 0 ? 'Los cobros aplicados cubren el total del servicio.' : 'Este servicio ya tiene factura. Gestione ahí sus pagos.'}</p></div>}
              <div className="space-y-2 rounded-xl border border-line bg-surface p-4"><Link className={`${secondaryAction} w-full`} to="/facturacion"><FileText className="h-4 w-4 shrink-0" aria-hidden="true" />Gestionar facturación</Link><Link className={`${quietAction} w-full`} to="/reportes/comisiones">Ver comisiones al cobrar<ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" /></Link></div>
            </aside>
          </div>
        </> : context.issue ? <Notice danger>{context.issue}</Notice> : preview && command ? <RegularizationReview preview={preview} command={command} busy={busy} pending={pendingConfirmation} attested={attested} onAttest={setAttested} onConfirm={confirm} onEdit={() => { sessionStorage.removeItem(storageKey); setPreview(null); setCommand(null); key.current = crypto.randomUUID(); setError(''); stageRef.current?.scrollIntoView({ block: 'start' }) }} /> :
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
            <form id="regularization-form" className="min-w-0" onSubmit={e => { e.preventDefault(); run(async () => { const result = await api.regularization.preview(id, p); setPreview(result); setCommand({ proposal: p, previewHash: result.previewHash, idempotencyKey: key.current }); setAttested(false) }) }}>
              <fieldset disabled={busy} className="min-w-0 space-y-5">
                <Section id="ejecucion" title="Ejecución real" description="Confirme quién realizó el servicio, la unidad y el recorrido." icon={MapPin}>
                  <div className="grid gap-5 sm:grid-cols-2">
                    <CatalogChoice label="Chofer" kind="drivers" value={p.driverId} name={catalogLabels[p.driverId] ?? (p.driverId === context.proposal.driverId ? context.reservation.driverName : undefined)} onChange={(driverId, name) => { setCatalogLabels(v => ({ ...v, [driverId]: name })); patch({ driverId }); if (driverId) api.drivers.get(driverId).then(({ driver }) => setP(old => old?.driverId === driverId ? { ...old, commissionPercent: Number(driver.commissionPct ?? 0) } : old)).catch(() => setError('Confirme manualmente el porcentaje de comisión del chofer.')) }} />
                    <CatalogChoice label="Unidad" kind="vehicles" value={p.vehicleId} name={catalogLabels[p.vehicleId] ?? (p.vehicleId === context.proposal.vehicleId ? context.reservation.vehicleName : undefined)} onChange={(vehicleId, name) => { setCatalogLabels(v => ({ ...v, [vehicleId]: name })); patch({ vehicleId }) }} />
                    <Field label="Inicio real" type="datetime-local" hint="Horario de Ciudad Juárez" value={local(p.startedAt)} max={local(new Date().toISOString())} onChange={v => patch({ startedAt: v ? instant(v) : '' })} />
                    <Field label="Término real" type="datetime-local" hint="Debe ser posterior al inicio." value={local(p.completedAt)} min={local(p.startedAt)} max={local(new Date().toISOString())} onChange={v => patch({ completedAt: v ? instant(v) : '' })} />
                    <Field label="Origen" minLength={2} maxLength={1000} value={p.pickup} onChange={pickup => patch({ pickup })} />
                    <Field label="Destino" minLength={2} maxLength={1000} value={p.dropoff} onChange={dropoff => patch({ dropoff })} />
                    <label className="block text-ops-control">Tipo de servicio<select className={`${control} mt-1.5`} value={p.category} onChange={e => patch({ category: e.target.value as RegularizationProposal['category'] })}>{Object.entries(TRIP_CATEGORY_LABELS).map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></label>
                    <CatalogChoice label="Cliente" kind="clients" value={p.clientId} name={catalogLabels[p.clientId] ?? (p.clientId === context.proposal.clientId ? context.reservation.clientName : undefined)} onChange={(clientId, name) => { setCatalogLabels(v => ({ ...v, [clientId]: name })); patch({ clientId }) }} />
                  </div>
                </Section>
                <Section id="pasajeros" title="Pasajeros" description="Capture el nombre o seleccione un pasajero del catálogo." icon={Users}>
                  {p.passengers.map((person, i) => <div key={i} className="space-y-4 rounded-lg border border-line bg-surface-raised p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-ops-control">Pasajero {i + 1}</h3>{p.passengers.length > 1 && <button type="button" className={quietAction} aria-label={`Quitar pasajero ${i + 1}`} onClick={() => patch({ passengers: p.passengers.filter((_, j) => j !== i) })}><Trash2 className="h-4 w-4" aria-hidden="true" />Quitar</button>}</div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <CatalogChoice label={`Pasajero ${i + 1} del catálogo (opcional)`} optional kind="passengers" value={person.passengerId ?? ''} name={person.name} onChange={(passengerId, name) => patch({ passengers: p.passengers.map((v, j) => j === i ? { ...v, passengerId: passengerId || undefined, name: name || v.name } : v) })} />
                      <Field label={`Nombre del pasajero ${i + 1}`} minLength={2} maxLength={200} value={person.name} onChange={name => patch({ passengers: p.passengers.map((v, j) => j === i ? { ...v, name } : v) })} />
                      {context.reservation.stops.length > 2 && (['pickupStopId', 'dropoffStopId'] as const).map(k => <label key={k} className="text-ops-control">{k === 'pickupStopId' ? 'Subida' : 'Bajada'}<select required className={`${control} mt-1.5`} value={person[k] ?? ''} onChange={e => patch({ passengers: p.passengers.map((v, j) => j === i ? { ...v, [k]: e.target.value } : v) })}><option value="">Seleccionar…</option>{context.reservation.stops.map(s => <option key={s.id} value={s.id}>{s.address}</option>)}</select></label>)}
                    </div>
                  </div>)}
                  <button type="button" className={secondaryAction} disabled={p.passengers.length >= 100} onClick={() => patch({ passengers: [...p.passengers, { name: '' }] })}><Plus className="h-4 w-4" aria-hidden="true" />Agregar pasajero</button>
                </Section>
                <Section id="importe" title="Importe a cobrar" description={`MXN antes de IVA y recargos. IVA aplicable: ${context.reservation.vatRate === 'reduced_8' ? '8%' : '16%'}.`} icon={Wallet}>
                  <div className="grid gap-5 sm:grid-cols-2"><Field label="Tarifa base" type="number" value={p.fare} max={9999999} onChange={v => patch({ fare: Number(v) })} />
                    {context.reservation.hasClose ? <div><p className="text-ops-control">Vencimiento guardado</p><p className="mt-2 text-ops-body">{dateTime(context.proposal.dueAt)}</p><p className="mt-1 text-ops-caption text-content-secondary">La regularización conserva la fecha del cierre existente.</p></div>
                    : <div className="space-y-3"><label className="block text-ops-control">Vencimiento del saldo<select className={`${control} mt-1.5`} value={p.dueDateBasis ?? 'agreement'} onChange={e => patch({ dueDateBasis: e.target.value as 'completedAt' | 'agreement', dueAt: '' })}><option value="completedAt">Días de crédito desde el término real</option><option value="agreement">Fecha pactada expresamente</option></select></label>
                      {(p.dueDateBasis ?? 'agreement') === 'agreement' ? <Field label="Fecha y hora pactadas" hint="Documente el acuerdo en la justificación de esta regularización." type="datetime-local" value={local(p.dueAt)} onChange={v => patch({ dueAt: v ? instant(v) : '' })} />
                      : <p className="text-ops-caption text-content-secondary">Al revisar se calculará la fecha con los días de crédito del cliente seleccionado y el término real capturado, al final del día de Ciudad Juárez. La programación y la fecha de captura no reinician el plazo.</p>}
                    </div>}
                  </div>
                  <div className="space-y-4 border-t border-line pt-5"><h3 className="text-ops-control">Espera y kilómetros adicionales</h3><p className="text-ops-caption text-content-secondary">Deje en cero los conceptos que no correspondan.</p><div className="grid gap-5 sm:grid-cols-2">
                    {([['waitingMinutes', 'Minutos de espera'], ['waitingAmount', 'Cargo por espera'], ['extraKm', 'Kilómetros adicionales'], ['extraKmAmount', 'Cargo por kilómetros']] as const).map(([k, label]) => <Field key={k} label={label} type="number" step={k === 'waitingMinutes' ? 1 : 0.01} value={p[k]} onChange={v => patch({ [k]: Number(v) })} />)}
                  </div></div>
                  <div className="space-y-4 border-t border-line pt-5"><h3 className="text-ops-control">Recargos y comisión</h3><div className="grid gap-5 sm:grid-cols-2">
                    {([['servicePercent', 'Servicio (%)'], ['nightPercent', 'Nocturno (%)'], ['commissionPercent', 'Comisión del chofer (%)']] as const).map(([k, label]) => <Field key={k} label={label} type="number" max={100} hint={k === 'commissionPercent' ? 'Confirme el porcentaje acordado para este servicio. Se reconoce al cobrar.' : undefined} value={p[k]} onChange={v => patch({ [k]: Number(v) })} />)}
                  </div></div>
                  <div className="space-y-4 border-t border-line pt-5">
                    {p.extras.map((extra, i) => <div key={i} className="space-y-3 rounded-lg bg-surface-raised p-4"><div className="grid gap-4 sm:grid-cols-2"><Field label={`Cargo extraordinario ${i + 1}`} minLength={3} maxLength={300} value={extra.description} onChange={description => patch({ extras: p.extras.map((v, j) => j === i ? { ...v, description } : v) })} /><Field label={`Importe extraordinario ${i + 1}`} type="number" value={extra.amount} onChange={v => patch({ extras: p.extras.map((x, j) => j === i ? { ...x, amount: Number(v) } : x) })} /></div><button type="button" className={quietAction} aria-label={`Quitar cargo ${i + 1}`} onClick={() => patch({ extras: p.extras.filter((_, j) => j !== i) })}><Trash2 className="h-4 w-4" aria-hidden="true" />Quitar cargo</button></div>)}
                    <button type="button" className={secondaryAction} disabled={p.extras.length >= 30} onClick={() => patch({ extras: [...p.extras, { description: '', amount: 0 }] })}><Plus className="h-4 w-4 shrink-0" aria-hidden="true" />Agregar cargo extraordinario</button>
                  </div>
                </Section>
                <Section id="evidencia" title="Justificación y evidencia" description="Explique por qué la operación no se registró oportunamente." icon={FileCheck2}>
                  <div><label htmlFor="regularization-reason" className="mb-1.5 block text-ops-control">Motivo obligatorio</label><textarea id="regularization-reason" required minLength={10} maxLength={2000} rows={4} aria-describedby="reason-hint" className={control} placeholder="Describa la omisión operativa y cómo se confirmó que el servicio sí se realizó." value={p.reason} onChange={e => patch({ reason: e.target.value })} /><p id="reason-hint" className="mt-1.5 text-ops-caption text-content-secondary">Mínimo 10 caracteres · {p.reason.length}/2000</p></div>
                  <div><label htmlFor="regularization-notes" className="mb-1.5 block text-ops-control">Observaciones <span className="font-normal text-content-secondary">(opcional)</span></label><textarea id="regularization-notes" rows={3} maxLength={5000} className={control} value={p.notes} onChange={e => patch({ notes: e.target.value })} /></div>
                  <div className="rounded-lg border border-dashed border-line-control bg-surface-raised p-4"><label htmlFor="regularization-files" className="flex items-center gap-2 text-ops-control"><Paperclip className="h-4 w-4 shrink-0" aria-hidden="true" />Adjuntar evidencia <span className="font-normal">(opcional)</span></label><p id="evidence-hint" className="my-2 text-ops-caption text-content-secondary">PDF, JPG, PNG o WebP. Hasta 5 archivos de 10 MB cada uno.</p><input id="regularization-files" aria-describedby="evidence-hint" className="peer sr-only" aria-label="Seleccionar archivos de evidencia" type="file" multiple accept="application/pdf,image/jpeg,image/png,image/webp" onChange={e => { upload(e.target.files); e.target.value = '' }} /><label htmlFor="regularization-files" className={`${secondaryAction} cursor-pointer peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus`}>Seleccionar archivos</label></div>
                  {evidence.map(f => <div key={f.id} className="flex items-center justify-between gap-3 rounded-lg border border-line px-3 py-1"><span className="min-w-0 break-all text-ops-body">{f.name}</span><button className={quietAction} aria-label={`Quitar evidencia ${f.name}`} type="button" onClick={() => { setEvidence(v => v.filter(e => e.id !== f.id)); patch({ evidenceIds: p.evidenceIds.filter(eid => eid !== f.id) }) }}><Trash2 className="h-4 w-4" aria-hidden="true" /><span className="sr-only">Quitar</span></button></div>)}
                </Section>
                <div className="flex flex-col items-stretch gap-3 rounded-xl border border-line bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"><p className="text-ops-caption text-content-secondary">Revise los cambios y el importe final antes de confirmar.</p><button className={primaryAction} disabled={busy}>{busy ? 'Validando…' : 'Revisar regularización'}<ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" /></button></div>
              </fieldset>
            </form>
            <aside className="hidden space-y-5 xl:sticky xl:top-28 xl:block" aria-label="Guía de captura">
              <div className="rounded-xl border border-line bg-surface p-5"><div className="mb-3 flex items-center gap-2 text-ops-control"><ClipboardCheck className="h-5 w-5 text-content-accent" aria-hidden="true" />En esta captura</div><nav aria-label="Secciones del formulario" className="space-y-1">{[['ejecucion', 'Ejecución real'], ['pasajeros', 'Pasajeros'], ['importe', 'Importe a cobrar'], ['evidencia', 'Justificación y evidencia']].map(([anchor, label], i) => <a key={anchor} className="flex min-h-11 items-center gap-3 rounded-lg px-2 text-ops-body hover:bg-surface-raised" href={`#${anchor}`}><span className="text-ops-label text-content-accent">0{i + 1}</span>{label}</a>)}</nav></div>
              <div className="space-y-4 rounded-xl border border-line bg-surface p-5"><p className="flex items-center gap-2 text-ops-control"><Clock3 className="h-4 w-4" aria-hidden="true" />Programación original</p><p className="text-ops-body">{dateTime(context.reservation.scheduledAt)}</p><p className="text-ops-caption text-content-secondary">Todos los horarios se capturan en la zona de Ciudad Juárez.</p><div className="border-t border-line pt-4"><p className="text-ops-control">Comisión al cobrar</p><p className="mt-2 text-ops-caption text-content-secondary">Se calcula sobre la base sin IVA ni propina, proporcional al dinero recibido.</p></div></div>
              <p className="flex items-start gap-2 px-1 text-ops-caption text-content-secondary"><ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />La regularización actualiza esta reservación y conserva el historial de cambios.</p>
            </aside>
          </div>}
      </>}
    </main>
  </div>
}
