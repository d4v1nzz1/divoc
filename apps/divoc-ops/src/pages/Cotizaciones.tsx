import AccountAccessButton from '@/components/reservations/AccountAccessButton'
import { InvoiceAccountsModal } from '@/pages/InvoiceAccounts'
import { cloneElement, useEffect, useId, useState, type ReactElement } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate, useSearchParams } from 'react-router-dom'
import QuotePricingStructure from '@/components/quotations/QuotePricingStructure'
import QuotationPdfPreview from '@/components/quotations/QuotationPdfPreview'
import LegacyQuotation from '@/components/quotations/LegacyQuotation'
import type { ItineraryView } from '@divoc/shared-types'
import { ArrowRight, Check, Copy, FileText, Mail, Plus, Search, Trash2 } from 'lucide-react'
import { businessDateKey, businessTimeValue, businessDateTimeToInstant, quotationDraftSchema, RATE_VEHICLE_CLASSES, RATE_VEHICLE_CLASS_LABELS, PAYMENT_TYPE_LABELS, type QuotationDraft, type QuotationDetail, type QuotationState } from '@divoc/shared-types'
import TopBar from '@/components/layout/TopBar'
import Modal from '@/components/ui/Modal'
import ServiceInvoiceCard from '@/components/reservations/ServiceInvoiceCard'
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'

const labels: Record<QuotationState, string> = { draft: 'Borrador', published: 'Publicada', sent: 'Enviada', accepted: 'Aceptada', expired: 'Vencida', rejected: 'Rechazada' }
const input = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-divoc-ink focus:outline-none focus:ring-2 focus:ring-divoc-gold disabled:bg-slate-50'
const secondary = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-divoc-navy disabled:opacity-40'
const primary = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-divoc-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-40'
const dateInput = (value: string) => value ? `${businessDateKey(value)}T${businessTimeValue(value)}` : ''
const instant = (value: string) => value ? businessDateTimeToInstant(value.slice(0, 10), value.slice(11)).toISOString() : ''
const freshSegment = (): QuotationDraft['segments'][number] => ({ key: crypto.randomUUID(), pickup: '', dropoff: '', scheduledAt: '', passengers: 1, vehicleClass: 'sedan', amount: 0 })
const fresh = (): QuotationDraft => ({ clientId: null, customerName: '', customerCompany: '', customerEmail: '', customerPhone: '', channel: 'whatsapp', paymentType: 'direct', paymentMethod: 'transfer', validUntil: new Date(Date.now() + 7 * 86400000).toISOString(), segments: [freshSegment()], servicePercent: 0, vatPercent: 16, tolls: 0, floorFee: 0, pets: 0, additionalPurchases: 0, discount: { type: 'none', value: 0, reason: '' }, inclusions: '', exclusions: '', paymentConditions: '' })
function Field({ label, children }: { label: string; children: ReactElement<{ id?: string }> }) {
  const id = useId()
  return <div className="min-w-0 space-y-1.5"><label htmlFor={id} className="block text-xs font-semibold text-slate-600">{label}</label>{cloneElement(children, { id })}</div>
}
function State({ state }: { state: QuotationState }) { return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${state === 'accepted' ? 'bg-emerald-50 text-emerald-700' : state === 'expired' || state === 'rejected' ? 'bg-red-50 text-red-700' : state === 'sent' || state === 'published' ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-600'}`}>{labels[state]}</span> }

export default function Cotizaciones() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const [search, setSearch] = useState('')
  const [state, setState] = useState('')
  const [page, setPage] = useState(1)
  const [opened, setOpened] = useState<QuotationDetail | 'new' | null>(null)
  const [legacy, setLegacy] = useState<ItineraryView | null>(null)
  const [error, setError] = useState('')
  const query = useQuery({ queryKey: ['quotes', 'quotation-board', search, state, page], queryFn: () => api.quotations.list({ search, ...(state ? { state } : {}), page }), refetchInterval: 15000 })
  async function open(id: string) {
    try { setError(''); setOpened((await api.quotations.get(id)).quotation) }
    catch (e) {
      if ((e as { status?: number }).status === 404) {
        try { setLegacy((await api.quotations.itinerary(id)).itinerary) } catch (error) { setError((error as Error).message) }
      } else setError((e as Error).message)
    }
  }
  useEffect(() => {
    const id = searchParams.get('open')
    if (id) void open(id)
  }, [searchParams])
  return <>
    <TopBar title="Cotizaciones" compact>
      <button aria-label="Nueva cotización" className={primary} onClick={() => navigate('/cotizaciones/nueva')}><Plus className="h-4 w-4" /><span className="hidden sm:inline">Nueva cotización</span></button>
    </TopBar>
    <div className="space-y-6 p-4 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-5">
        <div className="flex items-center gap-3"><div className="rounded-xl bg-white p-3 text-divoc-gold"><FileText className="h-6 w-6" /></div><div><p className="font-semibold text-divoc-navy">De la propuesta a la reservación</p><p className="mt-1 text-sm text-slate-500">Cotice sin asignar chofer ni unidad. Conserve cada versión y su aceptación.</p></div></div>
        <p className="text-sm text-slate-500"><strong className="text-divoc-navy">{query.data?.meta.total ?? '—'}</strong> cotizaciones</p>
      </div>
      <div className="flex flex-wrap items-center gap-3"><div className="relative min-w-0 flex-1"><Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" /><input aria-label="Buscar cotizaciones" placeholder="Buscar por folio, cliente o contacto" value={search} onChange={e => { setSearch(e.target.value); setPage(1) }} className={`${input} pl-10`} /></div><select aria-label="Estado de cotización" className={`${input} sm:w-48`} value={state} onChange={e => { setState(e.target.value); setPage(1) }}><option value="">Todos los estados</option>{Object.entries(labels).map(([key, value]) => <option key={key} value={key}>{value}</option>)}</select></div>
      {(error || query.error) && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error || (query.error as Error).message}</p>}
      {query.isLoading ? <p className="p-8 text-center text-slate-500">Cargando cotizaciones…</p> : query.data?.data.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 px-6 py-16 text-center"><FileText className="mx-auto mb-4 h-9 w-9 text-divoc-gold" /><p className="text-lg font-semibold text-divoc-navy">{search || state ? 'No hay cotizaciones con estos filtros' : 'Su próxima propuesta comienza aquí'}</p><p className="mt-2 text-sm text-slate-500">Capture el servicio, revise el importe y envíe la cotización al cliente.</p><button className={`${primary} mt-5`} onClick={() => navigate('/cotizaciones/nueva')}>Crear cotización</button></div> : <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="hidden grid-cols-[1.3fr_1.4fr_1fr_.8fr_.8fr] gap-4 border-b bg-slate-50 px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500 lg:grid"><span>Cliente / folio</span><span>Servicio</span><span>Vigencia</span><span>Importe MXN</span><span>Estado</span></div>
        {query.data?.data.map(row => <button key={row.id} onClick={() => void open(row.id)} className="grid w-full gap-3 border-b border-slate-100 px-5 py-5 text-left transition last:border-0 hover:bg-slate-50 lg:grid-cols-[1.3fr_1.4fr_1fr_.8fr_.8fr] lg:items-center lg:gap-4"><div className="min-w-0"><p className="truncate font-semibold text-divoc-navy">{row.clientName || row.customerCompany || row.customerName}</p><p className="mt-1 text-xs text-slate-500">{row.folio} · {row.customerName}</p></div><div className="min-w-0"><p className="truncate text-sm text-slate-700">{row.route}</p><p className="mt-1 text-xs text-slate-500">{row.scheduledAt ? fmt.datetime(row.scheduledAt) : 'Fecha pendiente'} · {row.segmentCount} tramo(s)</p></div><span className="text-sm text-slate-500">{row.validUntil ? fmt.datetime(row.validUntil) : '—'}</span><span className="font-semibold text-divoc-navy">{fmt.currencyDecimal(row.total)}</span><div><State state={row.state} /></div></button>)}
      </div>}
      {(query.data?.meta.totalPages ?? 0) > 1 && <div className="flex items-center justify-end gap-3 text-sm"><button className={secondary} disabled={page <= 1} onClick={() => setPage(page - 1)}>Anterior</button><span>{page} / {query.data?.meta.totalPages}</span><button className={secondary} disabled={page >= (query.data?.meta.totalPages ?? 1)} onClick={() => setPage(page + 1)}>Siguiente</button></div>}
    </div>
    {legacy && <LegacyQuotation initial={legacy} onClose={() => { setLegacy(null); setSearchParams({}) }} />}
    {opened && <QuotationEditor key={opened === 'new' ? 'new' : opened.id} initial={opened === 'new' ? null : opened} onClose={() => { setOpened(null); setSearchParams({}); void query.refetch() }} onChange={() => { void query.refetch() }} />}
  </>
}

function QuotationEditor({ initial, onClose, onChange }: { initial: QuotationDetail | null; onClose: () => void; onChange: () => void }) {
  const navigate = useNavigate()
  const [id, setId] = useState(() => initial?.id ?? crypto.randomUUID())
  const [detail, setDetail] = useState(initial)
  const [accountId, setAccountId] = useState<string | null>(null)
  const [draft, setDraft] = useState<QuotationDraft>(() => initial?.draft ?? fresh())
  const itineraryQuery = useQuery({ queryKey: ['quotes', 'quotation-itinerary', detail?.id], queryFn: () => api.quotations.itinerary(detail!.id), enabled: Boolean(detail?.draft.serviceDesign || detail?.state === 'accepted') })
  const [baseline, setBaseline] = useState(() => JSON.stringify(initial?.draft ?? null))
  const [step, setStep] = useState(initial?.draft.serviceDesign ? 1 : initial ? 2 : 0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [clientSearch, setClientSearch] = useState('')
  const [action, setAction] = useState<'accept' | 'reject' | 'close' | null>(null)
  const [note, setNote] = useState('')
  const [channel, setChannel] = useState('whatsapp')
  const [acceptedAt, setAcceptedAt] = useState(() => new Date().toISOString())
  const [calculationDraft, setCalculationDraft] = useState(draft)
  useEffect(() => { const timer = setTimeout(() => setCalculationDraft(draft), 350); return () => clearTimeout(timer) }, [draft])
  const parsed = quotationDraftSchema.safeParse(calculationDraft)
  const calculation = useQuery({ queryKey: ['quotation-calculation', calculationDraft], queryFn: () => api.quotations.calculate(calculationDraft), enabled: parsed.success, retry: false })
  const clients = useQuery({ queryKey: ['quotation-clients', clientSearch], queryFn: () => api.clients.list({ search: clientSearch, limit: 100 }) })
  const closed = detail?.state === 'accepted' || detail?.state === 'rejected'
  const dirty = JSON.stringify(draft) !== baseline
  const calculationIsCurrent = JSON.stringify(calculationDraft) === JSON.stringify(draft)
  const displayedPricing = detail && !dirty ? detail.pricing : parsed.success && calculationIsCurrent && !calculation.isFetching && !calculation.error ? calculation.data?.pricing : null
  const total = displayedPricing?.invoiceTotal ?? null
  function set<K extends keyof QuotationDraft>(key: K, value: QuotationDraft[K]) { setDraft(current => ({ ...current, [key]: value })); setNotice('') }
  function segment(index: number, changes: Partial<QuotationDraft['segments'][number]>) { set('segments', draft.segments.map((row, i) => i === index ? { ...row, ...changes } : row)) }
  function validate() {
    const result = quotationDraftSchema.safeParse(draft)
    if (!result.success) {
      const field = String(result.error.issues[0]?.path.at(-1) ?? '')
      const names: Record<string, string> = { customerName: 'el nombre del contacto', customerEmail: 'el correo', clientId: 'el cliente para crédito', pickup: 'el origen', dropoff: 'el destino', scheduledAt: 'la fecha y hora del servicio', passengers: 'la cantidad de pasajeros', amount: 'la tarifa base', validUntil: 'la vigencia', reason: 'el motivo del descuento', value: 'el descuento' }
      throw new Error(`Revise ${names[field] ?? 'los datos capturados'} antes de guardar la cotización.`)
    }
    return result.data
  }
  async function save() {
    const data = validate()
    const saved = (await api.quotations.save({ id, revision: detail?.revision ?? 0, draft: data })).quotation
    setDetail(saved); setDraft(saved.draft); setBaseline(JSON.stringify(saved.draft)); onChange(); return saved
  }
  async function run(task: () => Promise<void>) { if (busy) return; setBusy(true); setError(''); setNotice(''); try { await task() } catch (e) { setError((e as Error).message) } finally { setBusy(false) } }
  async function refresh() { const result = (await api.quotations.get(id)).quotation; setDetail(result); setDraft(result.draft); setBaseline(JSON.stringify(result.draft)); onChange(); return result }
  async function publish(send: boolean) {
    if (send && !draft.customerEmail) throw new Error('Capture el correo del cliente antes de enviar')
    const saved = dirty || !detail ? await save() : detail
    const quote = saved.quote?.status === 'published' ? saved.quote : (await api.reservations.publishQuote(id)).quote
    // Keep the published version visible even if delivery fails; a retry reuses it.
    await refresh()
    if (send) { await api.reservations.sendQuoteEmail(quote.id, draft.customerEmail); await refresh(); setNotice('Cotización enviada. El cliente recibirá su enlace de aceptación.') }
    else { await api.reservations.downloadQuotePdf(quote.id, quote.folio); setNotice('Cotización publicada. Puede compartir el PDF y registrar la aceptación por WhatsApp.') }
  }
  async function chooseClient(clientId: string) {
    if (!clientId) { set('clientId', null); return }
    const client = (await api.clients.get(clientId)).client
    setDraft(current => ({ ...current, clientId, customerCompany: client.name, customerName: client.contactName || current.customerName, customerEmail: client.email || current.customerEmail, customerPhone: client.phone || current.customerPhone, servicePercent: client.contractType === 'service_included' ? 10 : 0, vatPercent: client.vatRate === 'reduced_8' ? 8 : 16 }))
  }
  function duplicate() { setId(crypto.randomUUID()); setDetail(null); setDraft({ ...draft, sourceRequestId: undefined, validUntil: new Date(Date.now() + 7 * 86400000).toISOString(), segments: draft.segments.map(row => ({ ...row, key: crypto.randomUUID() })) }); setBaseline('null'); setStep(0); setAction(null); setNotice('Copia lista para editar. Guárdela para obtener un nuevo folio.') }
  return <><Modal suspended={!!accountId} title={detail ? `${detail.folio} · Cotización` : 'Nueva cotización'} size="full" onClose={() => { if (!busy) { if (dirty) setAction('close'); else onClose() } }}>
    <div className="mx-auto max-w-[1440px] space-y-5">
      {detail && <AccountAccessButton key={`${detail.id}-${detail.revision}-${detail.state}`} itineraryId={detail.id} disabled={busy} onOpen={setAccountId} />}
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white py-2 text-sm lg:hidden"><span className="text-slate-500">Total MXN</span><strong className="text-divoc-navy">{total ? fmt.currencyDecimal(total) : '—'}</strong></div>
      <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap gap-2">{['Cliente y servicio', 'Importes', 'Condiciones y envío'].map((label, index) => <button key={label} className={`rounded-lg px-3 py-2 text-xs font-semibold ${step === index ? 'bg-divoc-navy text-white' : 'bg-slate-100 text-slate-500'}`} onClick={() => setStep(index)}>{index + 1}. {label}</button>)}</div>{detail && <State state={detail.state} />}</div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_420px]">
        <fieldset disabled={busy || closed} className="min-w-0 space-y-5">
          {draft.serviceDesign && step === 0 && <div className="space-y-4">
            <h3 className="font-semibold text-divoc-navy">Diseño del servicio</h3>
            <p className="text-sm text-slate-500">{draft.customerCompany || draft.customerName} · {PAYMENT_TYPE_LABELS[draft.paymentType]}</p>
            <div className="flex flex-wrap gap-2">{draft.serviceDesign.passengers.map(passenger => <span key={passenger.key} className="rounded-full bg-slate-100 px-3 py-1 text-sm">{passenger.name}</span>)}</div>
            {draft.segments.map((segment, index) => <div key={segment.key} className="rounded-xl border border-slate-200 p-4 text-sm">
              <p className="font-semibold">Tramo {index + 1} · {fmt.datetime(segment.scheduledAt)}</p>
              <p className="mt-2">{segment.pickup} → {segment.dropoff}</p>
              <p className="mt-1 text-slate-500">{draft.serviceDesign!.reservations[index]?.passengerKeys.map(key => draft.serviceDesign!.passengers.find(p => p.key === key)?.name).filter(Boolean).join(', ')}</p>
              <p className="mt-2 font-semibold">{fmt.currencyDecimal(segment.amount)}</p>
            </div>)}
            {detail && <button type="button" className={primary} disabled={busy || dirty} onClick={() => navigate(`/cotizaciones/nueva?edit=${id}`)}>Editar pasajeros, calendario y tramos</button>}
          </div>}
          {step === 0 && !draft.serviceDesign && <>
            <div className="grid gap-4 sm:grid-cols-2"><Field label="Buscar cliente registrado"><input className={input} placeholder="Nombre de la empresa" value={clientSearch} onChange={e => setClientSearch(e.target.value)} /></Field><Field label="Cliente"><select className={input} value={draft.clientId ?? ''} onChange={e => void run(() => chooseClient(e.target.value))}><option value="">Prospecto / Público general</option>{draft.clientId && !clients.data?.data.some(c => c.id === draft.clientId) && <option value={draft.clientId}>{draft.customerCompany}</option>}{clients.data?.data.map(client => <option key={client.id} value={client.id}>{client.name}</option>)}</select></Field><Field label="Contacto *"><input className={input} value={draft.customerName} onChange={e => set('customerName', e.target.value)} /></Field><Field label="Empresa"><input className={input} value={draft.customerCompany} onChange={e => set('customerCompany', e.target.value)} /></Field><Field label="Correo para envío"><input type="email" className={input} value={draft.customerEmail} onChange={e => set('customerEmail', e.target.value)} /></Field><Field label="Teléfono"><input type="tel" className={input} value={draft.customerPhone} onChange={e => set('customerPhone', e.target.value)} /></Field><Field label="Canal de contacto"><select className={input} value={draft.channel} onChange={e => set('channel', e.target.value as QuotationDraft['channel'])}><option value="whatsapp">WhatsApp</option><option value="email">Correo</option><option value="phone">Teléfono</option><option value="in_person">Presencial</option></select></Field></div>
            <div className="border-t border-slate-100 pt-5"><h3 className="font-semibold text-divoc-navy">Servicio solicitado</h3><p className="mt-1 text-xs text-slate-500">Horarios de Ciudad Juárez. Los nombres de pasajeros se completan al reservar.</p></div>
            {draft.segments.map((row, index) => <div key={row.key} className="space-y-3 rounded-xl border border-slate-200 p-4"><div className="flex justify-between"><span className="text-xs font-bold uppercase tracking-wide text-divoc-gold">Tramo {index + 1}</span>{draft.segments.length > 1 && <button type="button" aria-label={`Eliminar tramo ${index + 1}`} onClick={() => set('segments', draft.segments.filter((_, i) => i !== index))} className="text-slate-400 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>}</div><div className="grid gap-3 sm:grid-cols-2"><Field label="Origen *"><input className={input} value={row.pickup} onChange={e => segment(index, { pickup: e.target.value })} placeholder="Hotel, aeropuerto o dirección" /></Field><Field label="Destino *"><input className={input} value={row.dropoff} onChange={e => segment(index, { dropoff: e.target.value })} /></Field><Field label="Fecha y hora *"><input type="datetime-local" className={input} value={dateInput(row.scheduledAt)} onChange={e => segment(index, { scheduledAt: instant(e.target.value) })} /></Field><Field label="Pasajeros *"><input type="number" min="1" max="100" className={input} value={row.passengers} onChange={e => segment(index, { passengers: Number(e.target.value) })} /></Field><Field label="Tipo de unidad"><select className={input} value={row.vehicleClass} onChange={e => segment(index, { vehicleClass: e.target.value as typeof row.vehicleClass })}>{RATE_VEHICLE_CLASSES.map(value => <option key={value} value={value}>{RATE_VEHICLE_CLASS_LABELS[value]}</option>)}</select></Field></div></div>)}
            <button className={secondary} disabled={draft.segments.length >= 30} onClick={() => set('segments', [...draft.segments, freshSegment()])}><Plus className="h-4 w-4" />Agregar tramo</button>
          </>}
          {step === 1 && draft.serviceDesign && detail && <div>
            {itineraryQuery.isLoading && <p>Cargando estructura de cotización…</p>}
            {itineraryQuery.error && <p role="alert">{(itineraryQuery.error as Error).message}</p>}
            {itineraryQuery.data && <QuotePricingStructure itinerary={itineraryQuery.data.itinerary} busy={busy} setBusy={setBusy} setError={setError} onChanged={async () => { await refresh(); await itineraryQuery.refetch() }} />}
          </div>}
          {step === 1 && (!draft.serviceDesign || !detail) && <>
            <div><h3 className="font-semibold text-divoc-navy">Importes de la propuesta</h3><p className="mt-1 text-xs text-slate-500">Capture la tarifa acordada por tramo, antes de adicionales e impuestos. Importes en MXN.</p></div>
            {draft.segments.map((row, index) => <div key={row.key} className="grid items-end gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-[1fr_180px]"><div className="min-w-0 text-sm"><p className="font-semibold text-divoc-navy">Tramo {index + 1}</p><p className="mt-1 break-words text-slate-500">{row.pickup || 'Origen'} → {row.dropoff || 'Destino'}</p></div><Field label="Tarifa base MXN"><input type="number" min="0" step="0.01" className={input} value={row.amount} onChange={e => segment(index, { amount: Number(e.target.value) })} /></Field></div>)}
            <div className="grid gap-4 sm:grid-cols-2">{([['tolls', 'Peajes'], ['floorFee', 'Derecho de piso'], ['pets', 'Mascotas'], ['additionalPurchases', 'Compras adicionales']] as const).map(([key, label]) => <Field key={key} label={`${label} MXN`}><input type="number" min="0" step="0.01" className={input} value={draft[key]} onChange={e => set(key, Number(e.target.value))} /></Field>)}<Field label="Servicio"><select className={input} value={draft.servicePercent} onChange={e => set('servicePercent', Number(e.target.value) as 0 | 10)}><option value="0">Sin servicio (0%)</option><option value="10">Servicio (10%)</option></select></Field><Field label="IVA"><select className={input} value={draft.vatPercent} onChange={e => set('vatPercent', Number(e.target.value) as 8 | 16)}><option value="16">16%</option><option value="8">8%</option></select></Field><Field label="Descuento"><select className={input} value={draft.discount.type} onChange={e => { const type = e.target.value as QuotationDraft['discount']['type']; set('discount', type === 'none' ? { type, value: 0, reason: '' } : { type, value: 0, reason: '' }) }}><option value="none">Sin descuento</option><option value="percentage">Porcentaje</option><option value="fixed">Monto fijo</option></select></Field>{draft.discount.type !== 'none' && <><Field label={draft.discount.type === 'percentage' ? 'Descuento %' : 'Descuento MXN'}><input type="number" min="0" step="0.01" className={input} value={draft.discount.value} onChange={e => { if (draft.discount.type !== 'none') set('discount', { ...draft.discount, value: Number(e.target.value) }) }} /></Field><Field label="Motivo del descuento *"><input className={input} value={draft.discount.reason} onChange={e => { if (draft.discount.type !== 'none') set('discount', { ...draft.discount, reason: e.target.value }) }} /></Field></>}</div>
          </>}
          {step === 2 && <>
            <div className="grid gap-4 sm:grid-cols-2"><Field label="Vigencia hasta *"><input type="datetime-local" className={input} value={dateInput(draft.validUntil)} onChange={e => set('validUntil', instant(e.target.value))} /></Field><Field label="Esquema de pago"><select className={input} value={draft.paymentType} disabled={Boolean(draft.serviceDesign)} onChange={e => set('paymentType', e.target.value as QuotationDraft['paymentType'])}>{Object.entries(PAYMENT_TYPE_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Field>{draft.paymentType === 'direct' && <Field label="Forma de pago"><select className={input} value={draft.paymentMethod} onChange={e => set('paymentMethod', e.target.value as QuotationDraft['paymentMethod'])}><option value="transfer">Transferencia</option><option value="cash">Efectivo</option><option value="card_zettle">Tarjeta / Zettle</option><option value="check">Cheque</option></select></Field>}<Field label="Correo para envío"><input type="email" className={input} value={draft.customerEmail} onChange={e => set('customerEmail', e.target.value)} /></Field></div>
            <Field label="Incluye"><textarea rows={3} className={input} placeholder="Un concepto por renglón" value={draft.inclusions} onChange={e => set('inclusions', e.target.value)} /></Field><Field label="No incluye"><textarea rows={3} className={input} value={draft.exclusions} onChange={e => set('exclusions', e.target.value)} /></Field><Field label="Condiciones particulares de pago"><textarea rows={2} className={input} value={draft.paymentConditions} onChange={e => set('paymentConditions', e.target.value)} /></Field>
          </>}
        </fieldset>
        <aside className="min-w-0 space-y-4 self-start lg:sticky lg:top-0"><QuotationPdfPreview detail={detail} dirty={dirty} />
          {displayedPricing && <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 text-sm" aria-label="Desglose de cotización">
            <p className="font-semibold text-divoc-navy">Importe cotizado</p>
            <p>Servicio ({displayedPricing.servicePercent}%): {fmt.currencyDecimal(displayedPricing.serviceAmount)}</p>
            {displayedPricing.nightAmount != null && <p>Recargo horario (15%): {fmt.currencyDecimal(displayedPricing.nightAmount)}</p>}
            <p>Descuento: {fmt.currencyDecimal(displayedPricing.discount.amount)}</p>
            <p>IVA ({displayedPricing.vatPercent}%): {fmt.currencyDecimal(displayedPricing.vatAmount)}</p>
            <p className="font-semibold">Total: {fmt.currencyDecimal(displayedPricing.invoiceTotal)}</p>
          </div>}
          {detail?.state === 'accepted' && <div className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800"><p className="font-semibold">Reservación generada</p><p className="mt-1 text-xs">Administre los tramos, chofer y unidad desde Reservaciones.</p>{detail.reservationId && <button className={`${secondary} mt-3 w-full`} onClick={() => navigate(`/reservaciones?open=${detail.reservationId}`)}>Abrir reservación<ArrowRight className="h-4 w-4" /></button>}</div>}
          {detail?.rejectionReason && <p className="rounded-xl bg-red-50 p-4 text-sm text-red-700">Motivo: {detail.rejectionReason}</p>}
        </aside>
      </div>
      {(error || calculation.error) && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error || (calculation.error as Error).message}</p>}
      {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
      {action && <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
        <p className="font-semibold text-divoc-navy">{action === 'close' ? 'Tiene cambios sin guardar' : action === 'accept' ? 'Registrar aceptación y generar reservación' : 'Registrar rechazo del cliente'}</p>
        {action === 'close' ? <div className="flex flex-wrap gap-2"><button className={secondary} onClick={() => setAction(null)}>Seguir editando</button><button className={secondary} onClick={onClose}>Descartar cambios y cerrar</button><button disabled={busy} className={primary} onClick={() => void run(async () => { await save(); onClose() })}>Guardar y cerrar</button></div> : <>
          {action === 'accept' && <div className="grid gap-3 sm:grid-cols-2"><Field label="Canal de aceptación"><select className={input} value={channel} onChange={e => setChannel(e.target.value)}><option value="whatsapp">WhatsApp</option><option value="email">Correo</option><option value="phone">Teléfono</option><option value="in_person">Presencial</option></select></Field><Field label="Fecha y hora de aceptación"><input type="datetime-local" className={input} value={dateInput(acceptedAt)} onChange={e => setAcceptedAt(instant(e.target.value))} /></Field></div>}
          <Field label={action === 'accept' ? 'Evidencia de aceptación *' : 'Motivo del rechazo *'}><textarea className={input} rows={2} value={note} onChange={e => setNote(e.target.value)} placeholder={action === 'accept' ? 'Quién aceptó y cómo confirmó la propuesta.' : 'Motivo informado por el cliente.'} /></Field>
          <div className="flex gap-2"><button className={secondary} disabled={busy} onClick={() => setAction(null)}>Cancelar</button><button className={primary} disabled={busy || note.trim().length < 3} onClick={() => void run(async () => {
            if (!detail) return
            if (action === 'accept' && detail.quote) await api.reservations.acceptQuoteManually(detail.quote.id, channel, note, acceptedAt)
            else await api.quotations.reject(id, detail.revision, note)
            await refresh(); setAction(null); setNotice(action === 'accept' ? 'Aceptación registrada. Los tramos están disponibles en Reservaciones.' : 'Rechazo registrado.')
          })}>{action === 'accept' ? 'Confirmar aceptación' : 'Registrar rechazo'}</button></div>
        </>}
      </div>}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
        <div className="flex flex-wrap gap-2">{detail && <button className={secondary} disabled={busy} onClick={duplicate}><Copy className="h-4 w-4" />Duplicar</button>}{!closed && detail && <button className={secondary} disabled={busy || dirty} onClick={() => { setNote(''); setAction('reject') }}>Registrar rechazo</button>}{detail?.quote && <button className={secondary} disabled={busy} onClick={() => void run(() => api.reservations.downloadQuotePdf(detail.quote!.id, detail.quote!.folio))}><FileText className="h-4 w-4" />PDF publicado</button>}</div>
        <div className="flex flex-wrap gap-2">{!closed && <><button className={secondary} disabled={busy || Boolean(detail && !dirty)} onClick={() => void run(async () => { await save(); setNotice('Borrador guardado.') })}>Guardar borrador</button>{step < 2 ? <button className={primary} disabled={busy} onClick={() => setStep(step + 1)}>Continuar<ArrowRight className="h-4 w-4" /></button> : <><button className={secondary} disabled={busy} onClick={() => void run(async () => { const saved = dirty || !detail ? await save() : detail; await api.quotations.preview(saved.id) })}>Vista previa</button><button className={secondary} disabled={busy} onClick={() => void run(() => publish(false))}>Publicar PDF</button><button className={primary} disabled={busy} onClick={() => void run(() => publish(true))}><Mail className="h-4 w-4" />{detail?.quote && !dirty ? 'Enviar cotización' : 'Publicar y enviar'}</button></>}{detail?.quote?.status === 'published' && detail.state !== 'expired' && !dirty && <button className={primary} disabled={busy} onClick={() => { setNote(''); setAcceptedAt(new Date().toISOString()); setAction('accept') }}><Check className="h-4 w-4" />Registrar aceptación</button>}</>}</div>
      </div>
      {busy && <p role="status" className="text-right text-sm text-slate-500">Procesando…</p>}
      {detail?.state === 'accepted' && itineraryQuery.data && <ServiceInvoiceCard itinerary={itineraryQuery.data.itinerary} onChanged={async () => { await itineraryQuery.refetch(); await refresh() }} />}
      {!!detail?.history.length && <details className="rounded-xl bg-slate-50 p-4 text-sm"><summary className="cursor-pointer font-semibold text-slate-600">Historial de versiones ({detail.history.length})</summary><div className="mt-3 space-y-2">{detail.history.map(row => <div key={row.id} className="flex flex-wrap items-center justify-between gap-2"><span>{row.folio} · v{row.version} · {fmt.datetime(row.publishedAt)} · {row.status === 'accepted' ? 'Aceptada' : row.status === 'cancelled' ? 'Retirada' : 'Publicada'}</span><button className={secondary} onClick={() => void run(() => api.reservations.downloadQuotePdf(row.id, row.folio))}>Descargar PDF</button></div>)}</div></details>}
    </div>
  </Modal>
    {accountId && <InvoiceAccountsModal initialAccountId={accountId} returnLabel="Volver a cotización" onClose={() => setAccountId(null)} />}
  </>
}
