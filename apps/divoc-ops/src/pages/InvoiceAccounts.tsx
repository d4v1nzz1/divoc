import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createPortal } from 'react-dom'
import { useSearchParams } from 'react-router-dom'
import { ArrowLeft, ReceiptText, RefreshCw, Search } from 'lucide-react'
import { INVOICE_STATUS_LABELS, type InvoiceAccountFilters } from '@divoc/shared-types'
import TopBar from '@/components/layout/TopBar'
import Modal from '@/components/ui/Modal'
import { ServiceInvoiceModal } from '@/components/reservations/ServiceInvoiceEditor'
import PassengerBillingPanel from '@/components/reservations/PassengerBillingPanel'
import AccountAdvances from '@/components/reservations/AccountAdvances'
import { InvoiceModal, NewInvoiceModal } from './Facturacion'
import { useAuth } from '@/contexts/AuthContext'
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'

const button = 'rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold disabled:opacity-40'
const primary = 'rounded-lg bg-divoc-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-40'
const tabs = [['close', 'Tramos y cierre'], ['notes', 'Notas'], ['invoices', 'Facturas y pagos'], ['advances', 'Anticipos'], ['history', 'Historial']] as const
type Tab = typeof tabs[number][0]
const eventLabels: Record<string, string> = {
  financial_closed: 'Cierre financiero', financial_close: 'Cierre financiero', service_cancelled: 'Servicio cancelado',
  waiting_time_registered: 'Waiting Time registrado', note_issued: 'Nota emitida', note_cancelled: 'Nota cancelada',
  advance_payment_recorded: 'Anticipo recibido', payment_request_created: 'Solicitud de anticipo',
  service_completed: 'Servicio completado', invoice_created: 'Factura registrada',
}

export default function InvoiceAccounts() {
  const [params] = useSearchParams()
  const [open, setOpen] = useState(true)
  return <>
    <TopBar title="INVOICE" />
    <div className="p-6"><div className="max-w-xl rounded-2xl border border-cyan-200 bg-white p-6">
      <ReceiptText className="h-8 w-8 text-cyan-700" /><h1 className="mt-3 text-xl font-bold">Cuentas de servicios</h1>
      <p className="my-3 text-sm text-slate-500">Administra los tramos, cierres, documentos y pagos de cada cotización aceptada.</p>
      <button className={primary} onClick={() => setOpen(true)}>Abrir INVOICE</button>
    </div></div>
    {open && <InvoiceAccountsModal initialAccountId={params.get('account') ?? undefined} onClose={() => setOpen(false)} />}
  </>
}

export function InvoiceAccountsModal({ initialAccountId, onClose, onChanged }: { initialAccountId?: string; onClose: () => void; onChanged?: () => Promise<void> }) {
  const [selected, setSelected] = useState(initialAccountId ?? '')
  const [search, setSearch] = useState('')
  const [term, setTerm] = useState('')
  const [state, setState] = useState<InvoiceAccountFilters['state']>('all')
  const [page, setPage] = useState(1)
  const [busy, setBusy] = useState(false)
  useEffect(() => { const timer = setTimeout(() => { setTerm(search); setPage(1) }, 300); return () => clearTimeout(timer) }, [search])
  const query = useQuery({ queryKey: ['invoice-accounts', term, state, page],
    queryFn: () => api.reservations.invoiceAccounts({ search: term, state, page, limit: 12 }),
    enabled: !selected, retry: false, refetchInterval: selected ? false : 30000,
  })
  return createPortal(<Modal title="INVOICE · Administración de cuentas" size="full" onClose={() => { if (!busy) onClose() }}>
    {selected ? <Account key={selected} id={selected} onChanged={onChanged} busy={busy} setBusy={setBusy} onBack={() => setSelected('')} /> : <div className="space-y-5">
      <p className="text-sm text-slate-500">Una cuenta por servicio, disponible desde la aceptación de su cotización. El saldo corresponde a los tramos ya cerrados.</p>
      <div className="flex flex-wrap gap-3">
        <label className="relative min-w-0 flex-1"><Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <input aria-label="Buscar cuentas" value={search} onChange={e => setSearch(e.target.value)} placeholder="Servicio, cotización, tramo o cliente" maxLength={120} className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm" /></label>
        <select aria-label="Estado de cierres" value={state} onChange={e => { setState(e.target.value as typeof state); setPage(1) }} className={button}>
          <option value="all">Todas las cuentas</option><option value="open">Con cierres pendientes</option><option value="closed">Sin cierres pendientes</option>
        </select>
        <button aria-label="Actualizar cuentas" className={button} disabled={query.isFetching} onClick={() => void query.refetch()}><RefreshCw className="h-4 w-4" /></button>
      </div>
      {query.isPending && <p role="status">Cargando cuentas…</p>}
      {query.error && <p role="alert" className="text-sm text-red-700">{(query.error as Error).message}</p>}
      {query.data && <>
        <p className="text-sm text-slate-500">{query.data.total} cuentas</p>
        {!query.data.data.length && <p className="rounded-xl bg-slate-50 p-8 text-center text-slate-500">No hay cuentas para esta búsqueda.</p>}
        <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">{query.data.data.map(row => <button key={row.id} onClick={() => setSelected(row.id)} className="rounded-2xl border border-slate-200 p-5 text-left hover:border-cyan-400 hover:bg-cyan-50/30">
          <p className="text-xs font-bold uppercase text-cyan-700">{row.closedCount}/{row.requiredCount} cierres requeridos · {row.segmentCount} tramos</p>
          <h3 className="mt-2 font-bold text-divoc-ink">{row.folio}</h3><p className="text-sm">{row.customer}</p><p className="mt-1 text-xs text-slate-500">Cotización {row.quoteFolio} · {row.currency}</p>
          {row.sharedPartialInvoices > 0 && <p className="mt-2 text-xs text-amber-700">Revisar abonos en facturas compartidas</p>}
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">{[['Cotizado', row.quoted], ['Importe cerrado', row.closed], ['Pagos aplicados', row.paid], ['Saldo cerrado', row.outstanding]].map(([label, value]) => <div key={label}><dt className="text-xs text-slate-500">{label}</dt><dd className="font-semibold">{fmt.currencyDecimal(value)}</dd></div>)}</dl>
        </button>)}</div>
        <div className="flex items-center justify-between gap-2"><button className={button} disabled={page === 1} onClick={() => setPage(p => p - 1)}>Anterior</button>
          <span className="text-sm">Página {page} de {Math.max(1, Math.ceil(query.data.total / 12))}</span><button className={button} disabled={page * 12 >= query.data.total} onClick={() => setPage(p => p + 1)}>Siguiente</button></div>
      </>}
    </div>}
  </Modal>, document.body)
}

function Account({ id, busy, setBusy, onBack, onChanged }: { onChanged?: () => Promise<void>; id: string; busy: boolean; setBusy: (value: boolean) => void; onBack: () => void }) {
  const { user } = useAuth()
  const fiscal = user?.role === 'admin' || user?.role === 'ops'
  const client = useQueryClient()
  const [tab, setTab] = useState<Tab>('close')
  const [editor, setEditor] = useState('')
  const [error, setError] = useState('')
  const query = useQuery({ queryKey: ['invoice-account', id], queryFn: () => api.reservations.invoiceAccount(id), retry: false, refetchOnWindowFocus: false })
  const account = query.data
  const customer = useQuery({ queryKey: ['invoice-account-client', account?.itinerary.customer.clientId],
    queryFn: () => api.clients.get(account!.itinerary.customer.clientId!), enabled: fiscal && editor === 'new' && !!account?.itinerary.customer.clientId,
  })
  const customers = useQuery({ queryKey: ['invoice-account-clients'], queryFn: () => api.clients.list({ limit: 100 }),
    enabled: fiscal && editor === 'new' && !!account && !account.itinerary.customer.clientId,
  })
  async function refresh() {
    const result = await query.refetch()
    if (result.error) throw result.error
    await onChanged?.()
    await Promise.all([
      client.invalidateQueries({ queryKey: ['invoice-accounts'] }),
      client.invalidateQueries({ queryKey: ['service-invoice', id] }),
      client.invalidateQueries({ queryKey: ['service-invoice-card', id] }),
    ])
  }
  return <div className="min-w-0 space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <button className={button} disabled={busy} onClick={onBack}><ArrowLeft className="mr-1 inline h-4 w-4" />Todas las cuentas</button>
      {account && <div className="text-right"><p className="font-bold">{account.itinerary.folio}</p><p className="text-xs text-slate-500">{account.itinerary.customer.company ?? account.itinerary.customer.name}</p></div>}
      <button className={button} disabled={busy || query.isFetching} onClick={() => { setError(''); void refresh().catch(e => setError((e as Error).message)) }}>Actualizar cuenta</button>
    </div>
    {(error || query.error) && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error || (query.error as Error).message}</p>}
    {query.isPending && <p role="status">Cargando cuenta…</p>}
    {account && <>
      <nav aria-label="Administración de la cuenta" className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">{tabs.filter(([key]) => key !== 'invoices' || fiscal).map(([key, label]) => <button key={key} aria-current={tab === key ? 'page' : undefined} disabled={busy} className={tab === key ? primary : button} onClick={() => { setTab(key); setEditor(''); setError('') }}>{label}</button>)}</nav>
      {tab === 'close' && <ServiceInvoiceModal embedded itinerary={account.itinerary} externalBusy={false} onBusyChange={setBusy} onClose={onBack} onChanged={refresh} />}
      {tab === 'notes' && <PassengerBillingPanel itinerary={account.itinerary} busy={busy} setBusy={setBusy} setError={setError} onChanged={refresh} onGoToBilling={fiscal ? () => { setTab('invoices'); setEditor('new') } : undefined} />}
      {tab === 'advances' && <AccountAdvances account={account} busy={busy} setBusy={setBusy} onChanged={refresh} />}
      {tab === 'invoices' && fiscal && <div className="space-y-4">
        {editor ? <button className={button} disabled={busy} onClick={() => setEditor('')}>Volver a facturas y pagos</button> : <>
          <div className="flex flex-wrap items-start justify-between gap-3"><p className="max-w-2xl text-sm text-slate-500">Registra un CFDI y sus pagos usando los cargos de esta cuenta. Un documento existente puede reunir otras cuentas; sus importes y pagos corresponden al documento completo.</p><button className={primary} onClick={() => setEditor('new')}>Registrar factura / CFDI</button></div>
          {!account.invoices.length && <p className="rounded-xl bg-slate-50 p-5 text-sm">Todavía no hay facturas vinculadas. Primero cierra los tramos que vas a facturar.</p>}
          {account.invoices.map(invoice => <button key={invoice.id} className="flex w-full flex-wrap justify-between gap-3 rounded-xl border border-slate-200 p-4 text-left hover:bg-slate-50" onClick={() => setEditor(invoice.id)}>
            <div><p className="font-semibold">{invoice.folio ?? 'Sin folio'} · {(INVOICE_STATUS_LABELS as Record<string, string>)[invoice.status] ?? invoice.status}</p><p className="break-all text-xs text-slate-500">{invoice.uuid ?? 'Pendiente de UUID'}</p></div>
            <div className="text-sm">Total {fmt.currencyDecimal(invoice.amount)} · Pagado {fmt.currencyDecimal(invoice.amountPaid)} {invoice.currency}<p className="font-semibold text-cyan-700">Administrar factura y pagos →</p></div>
          </button>)}
        </>}
        {editor === 'new' && <NewInvoiceModal embedded onBusyChange={setBusy} clients={customer.data ? [customer.data.client] : customers.data?.data ?? []}
          clientsLoading={account.itinerary.customer.clientId ? customer.isPending : customers.isPending} clientsError={(customer.error ?? customers.error)?.message ?? ''}
          accountScope={{ itineraryId: id, clientId: account.itinerary.customer.clientId, reservationIds: account.itinerary.segments.map(s => s.id), noteIds: account.itinerary.notes.map(n => n.id) }}
          onClose={() => setEditor('')} onCreated={() => { void refresh().catch(e => setError((e as Error).message)) }} />}
        {editor && editor !== 'new' && <InvoiceModal key={editor} embedded id={editor} onBusyChange={setBusy} onClose={() => setEditor('')} onUpdated={() => { void refresh().catch(e => setError((e as Error).message)) }} />}
      </div>}
      {tab === 'history' && <div className="space-y-3"><p className="text-sm text-slate-500">Eventos de los tramos. Los documentos y movimientos de pago conservan su detalle en sus respectivas pestañas.</p>
        {!account.history.length && <p>No hay eventos registrados.</p>}
        {account.history.map(event => <div key={event.id} className="rounded-xl border border-slate-200 p-3 text-sm"><p className="font-semibold">{eventLabels[event.type] ?? event.type.split('_').join(' ')} · {event.folio}</p><p className="text-xs text-slate-500">{fmt.datetime(event.at)} · {event.actor ?? 'Sistema'}</p>{event.reason && <p className="mt-1">{event.reason}</p>}</div>)}
        {account.historyHasMore && <p className="text-xs text-slate-500">Se muestran los 100 eventos más recientes. El historial completo permanece en cada reservación.</p>}
      </div>}
    </>}
  </div>
}
