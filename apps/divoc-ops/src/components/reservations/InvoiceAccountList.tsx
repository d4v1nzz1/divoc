import { useEffect, useId, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown, RefreshCw, Search, X } from 'lucide-react'
import { businessDateKey, invoiceAccountFiltersSchema, type InvoiceAccountClient, type InvoiceAccountFilterValues, type InvoiceAccountSummary, type InvoiceAccountView } from '@divoc/shared-types'
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'
import { useAuth } from '@/contexts/AuthContext'

const button = 'rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold disabled:opacity-40'
const field = 'mt-1 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm'
const defaults = () => invoiceAccountFiltersSchema.parse({ limit: 20 })
const views: Array<[InvoiceAccountView, string]> = [['all', 'Todas'], ['operation', 'En operación'], ['closing', 'Por cerrar'], ['collection', 'Por cobrar'], ['unbilled', 'Sin factura emitida'], ['reconciliation', 'Por conciliar']]
export type AccountFollowUpSection = 'overview' | 'close' | 'advances' | 'invoices'
type SavedView = { name: string; filters: InvoiceAccountFilterValues }
const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const dateSource = (row: InvoiceAccountSummary) => row.openedAtSource === 'financial_close' ? 'Captura del primer cierre' : 'Aceptación de cotización'
const day = (value: string | null) => value ? businessDateKey(value).split('-').reverse().join('/') : 'Sin fecha registrada'

function ClientPicker({ clients, value, onChange, loading }: { clients: InvoiceAccountClient[]; value: string; onChange: (value: string) => void; loading: boolean }) {
  const ref = useRef<HTMLDetailsElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const [search, setSearch] = useState('')
  const selected = value === 'all' ? 'Todos los clientes' : value === 'unlinked' ? 'Sin empresa vinculada' : clients.find(c => c.id === value)?.name ?? 'Cliente seleccionado'
  const matching = clients.filter(c => normalize(c.name + ' ' + (c.commercialName ?? '')).includes(normalize(search)))
  function select(id: string) { onChange(id); setSearch(''); if (ref.current) { ref.current.open = false; ref.current.querySelector('summary')?.focus() } }
  return <div className="min-w-0 text-sm"><span className="font-medium">Cliente</span>
    <details ref={ref} className="relative mt-1" onToggle={() => { if (ref.current?.open) searchRef.current?.focus() }}
      onBlur={e => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node) && ref.current) ref.current.open = false }}
      onKeyDown={e => { if (e.key === 'Escape' && ref.current?.open) { e.preventDefault(); e.stopPropagation(); ref.current.open = false; ref.current.querySelector('summary')?.focus() } }}>
      <summary aria-label={'Cliente: ' + selected} className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2"><span className="truncate">{selected}</span><ChevronDown className="h-4 w-4 shrink-0" /></summary>
      <div className="absolute left-0 right-0 z-20 min-w-0 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
        <input ref={searchRef} aria-label="Buscar cliente" value={search} onChange={e => setSearch(e.target.value)} placeholder="Nombre o razón social" className="mb-2 w-full rounded-lg border p-2" />
        <div className="max-h-64 overflow-y-auto">
          {[{ id: 'all', name: 'Todos los clientes', commercialName: null }, { id: 'unlinked', name: 'Sin empresa vinculada', commercialName: null }, ...matching].map(c => <button key={c.id} type="button" aria-pressed={value === c.id} onClick={() => select(c.id)} className={'block w-full rounded-lg p-2 text-left hover:bg-cyan-50 ' + (value === c.id ? 'bg-cyan-50 font-semibold text-cyan-800' : '')}><span className="block">{c.name}</span>{c.commercialName && c.commercialName !== c.name && <span className="text-xs text-slate-500">{c.commercialName}</span>}</button>)}
          {loading && <p className="p-2 text-xs text-slate-500">Cargando clientes…</p>}
          {!loading && search && !matching.length && <p className="p-2 text-xs text-slate-500">Sin clientes coincidentes.</p>}
        </div>
      </div>
    </details>
  </div>
}

function Pending({ row }: { row: InvoiceAccountSummary }) {
  const labels: Array<[boolean, string, string]> = [
    [row.inOperation, 'En operación', 'bg-blue-50 text-blue-800'],
    [row.pendingClosure > 0, `${row.pendingClosure} por cerrar`, 'bg-amber-50 text-amber-800'],
    [row.needsCollection, 'Por cobrar', 'bg-rose-50 text-rose-800'],
    [row.unbilledCloses > 0, `${row.unbilledCloses} ${row.unbilledCloses === 1 ? 'cierre' : 'cierres'} sin factura emitida`, 'bg-amber-50 text-amber-800'],
    [row.needsReconciliation, 'Por conciliar', 'bg-violet-50 text-violet-800'],
  ]
  return <div className="flex flex-wrap gap-1">{labels.filter(([show]) => show).map(([, label, color]) => <span key={label} className={'rounded-full px-2 py-1 text-xs font-medium ' + color}>{label}</span>)}
    {!labels.some(([show]) => show) && <span className="rounded-full bg-slate-100 px-2 py-1 text-xs text-slate-600">Sin pendientes</span>}
  </div>
}

export default function InvoiceAccountList({ onSelect, active, initialView }: { onSelect: (id: string, section?: AccountFollowUpSection) => void; active: boolean; initialView?: InvoiceAccountView }) {
  const { user } = useAuth()
  const storageKey = 'divoc:invoice-filters:v1:' + user?.id
  const [filters, setFilters] = useState<InvoiceAccountFilterValues>(() => {
    if (initialView) return { ...defaults(), view: initialView }
    try { const parsed = invoiceAccountFiltersSchema.safeParse(JSON.parse(localStorage.getItem(storageKey) ?? '{}')); return parsed.success ? { ...parsed.data, limit: 20 } : defaults() } catch { return defaults() }
  })
  const [saved, setSaved] = useState<SavedView[]>(() => {
    try {
      const data: unknown = JSON.parse(localStorage.getItem(storageKey + ':views') ?? '[]')
      return Array.isArray(data) ? data.slice(0, 10).flatMap(item => {
        const parsed = invoiceAccountFiltersSchema.safeParse(item?.filters)
        return typeof item?.name === 'string' && item.name.trim() && item.name.length <= 60 && parsed.success ? [{ name: item.name, filters: parsed.data }] : []
      }) : []
    } catch { return [] }
  })
  const [savedName, setSavedName] = useState('')
  const [showSave, setShowSave] = useState(false)
  const [showFilters, setShowFilters] = useState(false)
  const [newName, setNewName] = useState('')
  const [storageError, setStorageError] = useState('')
  const [term, setTerm] = useState(filters.search)
  const id = useId()
  useEffect(() => { const timer = setTimeout(() => setTerm(filters.search), 300); return () => clearTimeout(timer) }, [filters.search])
  const parsed = invoiceAccountFiltersSchema.safeParse({ ...filters, search: term })
  const valid = parsed.success
  useEffect(() => {
    if (!invoiceAccountFiltersSchema.safeParse(filters).success) return
    try { localStorage.setItem(storageKey, JSON.stringify(filters)) } catch { setStorageError('El navegador no permitió guardar tus filtros. Puedes continuar trabajando.') }
  }, [filters, storageKey])
  const query = useQuery({ queryKey: ['invoice-accounts', { ...filters, search: term }],
    queryFn: () => api.reservations.invoiceAccounts({ ...filters, search: term }), enabled: active && valid,
    retry: false, refetchInterval: active && valid ? 30000 : false,
  })
  const customers = useQuery({ queryKey: ['invoice-account-client-options'], queryFn: () => api.reservations.invoiceAccountClients(), staleTime: 60000 })
  const clients = customers.data?.clients ?? []
  const result = valid && !query.isFetching && !query.error ? query.data : undefined
  useEffect(() => { if (result && filters.page > Math.max(1, Math.ceil(result.total / filters.limit))) setFilters(current => ({ ...current, page: Math.max(1, Math.ceil(result.total / current.limit)) })) }, [result, filters.page, filters.limit])
  function update(patch: Partial<InvoiceAccountFilterValues>) { setFilters(current => ({ ...current, ...patch, page: 1 })); setSavedName('') }
  function clear() { setFilters(defaults()); setTerm(''); setSavedName('') }
  function period(monthOffset: number) {
    const [year, month] = businessDateKey().split('-').map(Number)
    const first = new Date(Date.UTC(year!, month! - 1 + monthOffset, 1))
    const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0))
    update({ from: first.toISOString().slice(0, 10), to: last.toISOString().slice(0, 10) })
  }
  function persistViews(next: SavedView[]) {
    try { localStorage.setItem(storageKey + ':views', JSON.stringify(next)); setSaved(next); setStorageError(''); return true }
    catch { setStorageError('No se pudo guardar la vista en este navegador.'); return false }
  }
  function saveView() {
    const name = newName.trim()
    const checked = invoiceAccountFiltersSchema.safeParse(filters)
    if (!name || !checked.success) return
    const previous = saved.find(v => normalize(v.name) === normalize(name))
    if (!previous && saved.length >= 10) { setStorageError('Puedes guardar hasta 10 vistas. Elimina una para agregar otra.'); return }
    const next = [...saved.filter(v => v !== previous), { name, filters: { ...checked.data, page: 1 } }]
    if (persistViews(next)) { setSavedName(name); setShowSave(false); setNewName('') }
  }
  const clientLabel = filters.clientId === 'unlinked' ? 'Sin empresa vinculada' : clients.find(c => c.id === filters.clientId)?.name ?? 'Cliente seleccionado'
  function actions(row: InvoiceAccountSummary) {
    const fiscal = user?.role === 'admin' || user?.role === 'ops'
    return <div className="mt-2 flex flex-wrap gap-2 text-xs">
      {row.unbilledCloses > 0 && <button className={button} onClick={() => onSelect(row.id, 'overview')}>Revisar cierres sin factura</button>}
      {Number(row.unappliedAdvances) > 0 && <button className={button} onClick={() => onSelect(row.id, 'advances')}>Revisar anticipos sin aplicar</button>}
      {row.sharedPartialInvoices > 0 && <button className={button} onClick={() => onSelect(row.id, fiscal ? 'invoices' : 'overview')}>{fiscal ? 'Conciliar abonos compartidos' : 'Consultar cuenta por conciliar'}</button>}
    </div>
  }
  const chips: Array<[string, () => void]> = []
  if (filters.clientId !== 'all') chips.push([clientLabel, () => update({ clientId: 'all' })])
  if (filters.from || filters.to) chips.push([`Alta: ${filters.from || 'Inicio'} — ${filters.to || 'Hoy y posteriores'}`, () => update({ from: '', to: '' })])
  if (filters.view !== 'all') chips.push([views.find(([key]) => key === filters.view)![1], () => update({ view: 'all' })])
  if (filters.state !== 'all') chips.push([filters.state === 'open' ? 'Con cierres pendientes' : 'Sin cierres pendientes', () => update({ state: 'all' })])
  if (filters.search) chips.push([`Búsqueda: ${filters.search}`, () => update({ search: '' })])
  return <div className="space-y-5">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-lg font-semibold text-divoc-ink">Cuentas de servicios</h1><p className="mt-1 text-sm text-slate-500">Encuentra una cuenta por cliente, fecha de alta o pendiente por resolver.</p></div>
      <div className="flex flex-wrap items-center gap-2"><select aria-label="Vistas guardadas" value={savedName} onChange={e => { const view = saved.find(v => v.name === e.target.value); if (view) { setFilters({ ...view.filters, page: 1, limit: 20 }); setTerm(view.filters.search); setSavedName(view.name) } else setSavedName('') }} className={button}><option value="">Vistas guardadas</option>{saved.map(view => <option key={view.name}>{view.name}</option>)}</select>
        <button className={button} disabled={!valid} onClick={() => { setNewName(savedName); setShowSave(v => !v) }}>Guardar vista</button>
        {savedName && <button className={button} onClick={() => { if (persistViews(saved.filter(v => v.name !== savedName))) setSavedName('') }}>Eliminar vista</button>}
      </div>
    </div>
    {showSave && <form className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-3" onSubmit={e => { e.preventDefault(); saveView() }}><input aria-label="Nombre de la vista" required maxLength={60} value={newName} onChange={e => setNewName(e.target.value)} placeholder="Ej. ALIGN · Por cobrar" className="min-w-0 rounded-lg border p-2 text-sm" /><button className={button} disabled={!newName.trim() || !valid}>{saved.some(v => normalize(v.name) === normalize(newName.trim())) ? 'Actualizar vista guardada' : 'Guardar filtros'}</button><button type="button" className={button} onClick={() => setShowSave(false)}>Cancelar</button><p className="w-full text-xs text-slate-500">Tus vistas se guardan para tu usuario en este navegador.</p></form>}
    {storageError && <p role="status" className="text-sm text-amber-700">{storageError}</p>}
    <section aria-label="Filtros de cuentas" className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(220px,2fr)_1fr_1fr_1fr]">
        <ClientPicker clients={clients} value={filters.clientId} onChange={clientId => update({ clientId })} loading={customers.isPending} />
        <button type="button" aria-expanded={showFilters} className={button + ' md:hidden'} onClick={() => setShowFilters(v => !v)}>{showFilters ? 'Ocultar filtros' : 'Fechas, orden y cierres'}</button>
        <label className={'text-sm font-medium md:block ' + (showFilters ? '' : 'hidden')} htmlFor={id + '-from'}>Alta desde<input id={id + '-from'} type="date" className={field} value={filters.from} onChange={e => update({ from: e.target.value })} /></label>
        <label className={'text-sm font-medium md:block ' + (showFilters ? '' : 'hidden')} htmlFor={id + '-to'}>Alta hasta<input id={id + '-to'} type="date" className={field} value={filters.to} onChange={e => update({ to: e.target.value })} /></label>
        <label className={'text-sm font-medium md:block ' + (showFilters ? '' : 'hidden')}>Orden<select aria-label="Orden de cuentas" className={field} value={filters.sort} onChange={e => update({ sort: e.target.value as typeof filters.sort })}><option value="newest">Más recientes primero</option><option value="oldest">Más antiguas primero</option></select></label>
      </div>
      <div className={'mt-3 flex-wrap items-center gap-2 md:flex ' + (showFilters ? 'flex' : 'hidden')}><span className="text-xs text-slate-500">Fecha de alta: primera aceptación; sin cotización, captura del primer cierre. No es fecha del servicio ni vencimiento · horario de Ciudad Juárez.</span><button className={button} onClick={() => period(0)}>Este mes</button><button className={button} onClick={() => period(-1)}>Mes anterior</button><button className={button} onClick={() => update({ from: '', to: '' })}>Todo el periodo</button></div>
      <div className="mt-3 flex flex-wrap gap-2"><label className="relative min-w-[180px] flex-1"><Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" /><input aria-label="Buscar cuentas" value={filters.search} onChange={e => update({ search: e.target.value })} placeholder="Folio de cuenta, cotización o tramo" maxLength={120} className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm" /></label>
        <select aria-label="Estado de cierres" value={filters.state} onChange={e => update({ state: e.target.value as typeof filters.state })} className={button + ' md:block ' + (showFilters ? '' : 'hidden')}><option value="all">Todos los cierres</option><option value="open">Con cierres pendientes</option><option value="closed">Sin cierres pendientes</option></select>
        <button aria-label="Actualizar cuentas" className={button} disabled={query.isFetching || !valid} onClick={() => void query.refetch()}><RefreshCw className="h-4 w-4" /></button>
      </div>
      {customers.error && <p role="alert" className="mt-2 text-sm text-red-700">No se pudieron cargar los clientes. <button className="underline" onClick={() => void customers.refetch()}>Reintentar</button></p>}
      {!valid && <p role="alert" className="mt-2 text-sm text-red-700">Revisa el periodo: Desde debe ser anterior o igual a Hasta.</p>}
      {chips.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{chips.map(([label, remove]) => <button key={label} aria-label={'Quitar filtro ' + label} onClick={remove} className="flex max-w-full items-center gap-1 rounded-full bg-cyan-50 px-3 py-1 text-xs text-cyan-900"><span className="truncate">{label}</span><X className="h-3 w-3 shrink-0" /></button>)}<button className="text-xs font-semibold underline" onClick={clear}>Limpiar filtros</button></div>}
    </section>
    <nav aria-label="Pendientes de cuentas" className="flex flex-wrap gap-2">{views.map(([key, label]) => <button key={key} aria-pressed={filters.view === key} onClick={() => update({ view: key })} className={filters.view === key ? 'rounded-lg bg-divoc-navy px-3 py-2 text-sm font-semibold text-white' : button}>{label} <span className="ml-1 opacity-70">{result?.viewCounts?.[key] ?? '—'}</span></button>)}</nav>
    <p className="text-xs text-slate-500">Una cuenta puede tener varios pendientes. Los contadores respetan cliente, fechas, búsqueda y cierres.</p>
    {filters.view === 'unbilled' && <p className="text-sm text-slate-600">Cuentas con cierres que aún tienen saldo sin factura emitida; los borradores conservan el pendiente. Los importes muestran la cuenta completa, incluida su parte facturada. Abre la cuenta para revisar cada cierre y su fecha de cobro.</p>}
    {filters.view === 'reconciliation' && <p className="text-sm text-slate-600">Revisa anticipos recibidos sin aplicar y abonos compartidos sin asignación. Los abonos compartidos aún pueden reducir el saldo mostrado; confirma su aplicación antes de cobrar.</p>}
    {query.error && <p role="alert" className="text-sm text-red-700">{(query.error as Error).message}</p>}
    {query.isFetching && valid && <p role="status" className="text-sm text-slate-500">Consultando cuentas…</p>}
    {result && <>
      {result.summary?.map(total => <div key={total.currency} className="rounded-xl border border-slate-200 p-4"><p className="mb-3 text-xs text-slate-500">Totales de las {result.total} cuentas filtradas · {total.currency} · todas las páginas</p><dl className="grid grid-cols-2 gap-3 md:grid-cols-4">{[['Importe cerrado', total.closed], ['Pagos aplicados', total.paid], ['Saldo cerrado', total.outstanding], ['Anticipos sin aplicar', total.unappliedAdvances]].map(([label, value]) => <div key={label}><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-1 text-lg font-semibold">{fmt.currencyDecimal(value)}</dd></div>)}</dl></div>)}
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-500"><p>{result.total} {result.total === 1 ? 'cuenta' : 'cuentas'} · {filters.sort === 'newest' ? 'Más recientes primero' : 'Más antiguas primero'}</p><p>Selecciona una cuenta para administrarla</p></div>
      {!result.data.length && <div className="rounded-xl bg-slate-50 p-8 text-center"><p className="text-slate-500">No hay cuentas para esta búsqueda.</p><button onClick={clear} className="mt-3 text-sm font-semibold underline">Limpiar filtros</button></div>}
      {!!result.data.length && <>
        <div className="hidden overflow-x-auto rounded-xl border border-slate-200 md:block"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr>{['Cliente / Cuenta', 'Fecha de alta', 'Cierres / Tramos', 'Importe cerrado', 'Saldo cerrado', 'Pendientes'].map(label => <th key={label} className="px-4 py-3">{label}</th>)}</tr></thead>
          <tbody>{result.data.map(row => <tr key={row.id} className="border-t border-slate-100 hover:bg-cyan-50/30"><td className="max-w-[280px] px-4 py-4"><p className="truncate font-medium" title={row.customer}>{row.customer}</p><button className="mt-1 font-semibold text-cyan-800 underline decoration-cyan-200 underline-offset-4" onClick={() => onSelect(row.id)} aria-label={'Abrir cuenta ' + row.folio}>{row.folio}</button><p className="mt-1 text-xs text-slate-500">{row.quoteFolio ?? 'Sin cotización vinculada'}</p></td><td className="whitespace-nowrap px-4 py-4">{day(row.openedAt)}<span className="block text-xs text-slate-500">{dateSource(row)}</span></td><td className="px-4 py-4"><p>{row.closedCount}/{row.requiredCount} cierres</p><p className="text-xs text-slate-500">{row.segmentCount} tramos</p></td><td className="px-4 py-4 font-medium tabular-nums">{fmt.currencyDecimal(row.closed)}<span className="block text-xs font-normal text-slate-500">{row.currency}</span></td><td className="px-4 py-4 font-semibold tabular-nums">{fmt.currencyDecimal(row.outstanding)}<span className="block text-xs font-normal text-slate-500">{row.currency}</span></td><td className="max-w-[240px] px-4 py-4"><Pending row={row} />{row.sharedPartialInvoices > 0 && <p className="mt-1 text-xs text-violet-700">Abonos en factura compartida</p>}{actions(row)}</td></tr>)}</tbody></table></div>
        <div className="grid gap-3 md:hidden">{result.data.map(row => <article key={row.id} className="min-w-0 rounded-xl border border-slate-200 p-4 text-left"><p className="truncate text-sm font-medium">{row.customer}</p><button aria-label={'Abrir cuenta ' + row.folio} onClick={() => onSelect(row.id)} className="mt-1 font-semibold text-cyan-800 underline">{row.folio}</button><p className="mt-1 text-xs text-slate-500">{row.quoteFolio ?? 'Sin cotización vinculada'}</p><p className="mt-1 text-xs text-slate-500">{dateSource(row)}</p><p className="my-2 text-xs text-slate-500">Alta: {day(row.openedAt)} · {row.closedCount}/{row.requiredCount} cierres · {row.segmentCount} tramos</p><Pending row={row} /><dl className="mt-3 grid grid-cols-2 gap-3 text-sm"><div><dt className="text-xs text-slate-500">Importe cerrado</dt><dd>{fmt.currencyDecimal(row.closed)}</dd></div><div><dt className="text-xs text-slate-500">Saldo cerrado · {row.currency}</dt><dd className="font-semibold">{fmt.currencyDecimal(row.outstanding)}</dd></div></dl>{actions(row)}</article>)}</div>
      </>}
      <p className="text-xs text-slate-500">El saldo considera cargos cerrados y pagos atribuibles a la cuenta. Los abonos compartidos sin asignación requieren conciliación.</p>
      <div className="flex items-center justify-between gap-2"><button className={button} disabled={filters.page <= 1 || query.isFetching} onClick={() => setFilters(f => ({ ...f, page: f.page - 1 }))}>Anterior</button><span className="text-sm">Página {filters.page} de {Math.max(1, Math.ceil(result.total / filters.limit))}</span><button className={button} disabled={filters.page * filters.limit >= result.total || query.isFetching} onClick={() => setFilters(f => ({ ...f, page: f.page + 1 }))}>Siguiente</button></div>
    </>}
  </div>
}
