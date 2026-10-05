import InvoiceAccountList, { type AccountFollowUpSection } from '@/components/reservations/InvoiceAccountList'
import { invoiceAccountFiltersSchema, type InvoiceAccountView } from '@divoc/shared-types'
import InvoiceAccountOverview from '@/components/reservations/InvoiceAccountOverview'
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createPortal } from 'react-dom'
import { useSearchParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import AccountInvoiceActions, { type AccountInvoiceIntent } from '@/components/reservations/AccountInvoiceActions'
import TopBar from '@/components/layout/TopBar'
import Modal from '@/components/ui/Modal'
import { ServiceInvoiceModal } from '@/components/reservations/ServiceInvoiceEditor'
import PassengerBillingPanel from '@/components/reservations/PassengerBillingPanel'
import AccountAdvances from '@/components/reservations/AccountAdvances'
import AccountCosts from '@/components/reservations/AccountCosts'
import AccountNoteHistory from '@/components/reservations/AccountNoteHistory'
import { InvoiceModal, NewInvoiceModal } from './Facturacion'
import { useAuth } from '@/contexts/AuthContext'
import { api } from '@/lib/api'
import { fmt } from '@/lib/format'

const button = 'rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold disabled:opacity-40'
const primary = 'rounded-lg bg-divoc-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-40'
const tabs = [['overview', 'Resumen'], ['close', 'Tramos y cierre'], ['notes', 'Notas'], ['invoices', 'Facturas y pagos'], ['advances', 'Anticipos'], ['costs', 'Costos vinculados'], ['history', 'Historial']] as const
type Tab = typeof tabs[number][0]
const eventLabels: Record<string, string> = {
  financial_closed: 'Cierre financiero', financial_close: 'Cierre financiero', service_cancelled: 'Servicio cancelado',
  waiting_time_registered: 'Waiting Time registrado', note_issued: 'Nota emitida', note_cancelled: 'Nota cancelada',
  advance_payment_recorded: 'Anticipo recibido', payment_request_created: 'Solicitud de anticipo',
  service_completed: 'Servicio completado', invoice_created: 'Factura registrada',
}

export default function InvoiceAccounts() {
  const [params] = useSearchParams()
  const parsed = invoiceAccountFiltersSchema.safeParse({ view: params.get('view') ?? undefined })
  const initialView = params.has('view') && parsed.success ? parsed.data.view : undefined
  return <>
    <TopBar title="Invoice" />
    <div className="flex-1 bg-white p-4 md:p-6">
      <InvoiceAccountsModal key={initialView ?? 'saved'} inline initialView={initialView} initialAccountId={params.get('account') ?? undefined} />
    </div>
  </>
}

export function InvoiceAccountsModal({ initialAccountId, initialView, onClose, onChanged, inline = false, returnLabel }: { returnLabel?: string; initialAccountId?: string; initialView?: InvoiceAccountView; onClose?: () => void; onChanged?: () => Promise<void>; inline?: boolean }) {
  const [selected, setSelected] = useState(initialAccountId ?? '')
  const [section, setSection] = useState<AccountFollowUpSection>('overview')
  const [busy, setBusy] = useState(false)
  const list = <InvoiceAccountList initialView={initialView} active={!selected} onSelect={(id, target = 'overview') => { setSection(target); setSelected(id) }} />
  const modal = (!inline || selected) && createPortal(<Modal title="Invoice · Administración de cuentas" size="full" onClose={() => {
    if (!busy) { if (inline) setSelected(''); else onClose?.() }
  }}>
    {selected ? <Account key={selected} id={selected} initialSection={section} onChanged={onChanged} busy={busy} setBusy={setBusy} backLabel={returnLabel} onBack={() => { if (returnLabel && onClose) onClose(); else setSelected('') }} /> : list}
  </Modal>, document.body)
  return <>{inline && list}{modal}</>
}

function Account({ id, initialSection, busy, setBusy, onBack, onChanged, backLabel }: { backLabel?: string; initialSection: AccountFollowUpSection; onChanged?: () => Promise<void>; id: string; busy: boolean; setBusy: (value: boolean) => void; onBack: () => void }) {
  const { user } = useAuth()
  const fiscal = user?.role === 'admin' || user?.role === 'ops'
  const client = useQueryClient()
  const [tab, setTab] = useState<Tab>(initialSection === 'invoices' && !fiscal ? 'overview' : initialSection)
  const [editor, setEditor] = useState('')
  const [invoiceIntent, setInvoiceIntent] = useState<AccountInvoiceIntent>()
  const [savedNotice, setSavedNotice] = useState('')
  const [refreshFailed, setRefreshFailed] = useState(false)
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
    // Invalidate the imperative API cache before refetching the screen queries.
    // Otherwise a manual refresh can reuse its still-fresh account response.
    await client.invalidateQueries({
      predicate: query => typeof query.queryKey[1] === 'string' && /^\/invoice-accounts(?:[/?]|$)/.test(query.queryKey[1]),
      refetchType: 'none',
    })
    // A shared invoice can affect accounts other than the one currently open.
    const results = await Promise.allSettled([
      client.invalidateQueries({ queryKey: ['invoice-account'] }, { throwOnError: true }),
      client.invalidateQueries({ queryKey: ['invoice-accounts'] }, { throwOnError: true }),
      client.invalidateQueries({ queryKey: ['invoice-account-costs', id] }, { throwOnError: true }),
      client.invalidateQueries({ queryKey: ['service-invoice'] }, { throwOnError: true }),
      client.invalidateQueries({ queryKey: ['service-invoice-card'] }, { throwOnError: true }),
    ])
    const failure = results.find((r): r is PromiseRejectedResult => r.status === 'rejected')
    if (failure) throw failure.reason
    setRefreshFailed(false)
    await onChanged?.()
    setSavedNotice(previous => previous ? 'Cambio guardado. Cuentas y saldos actualizados.' : '')
  }
  function openInvoice(invoiceId: string, intent?: AccountInvoiceIntent) {
    if (!fiscal || busy || query.isFetching || refreshFailed) return
    setTab('invoices'); setEditor(invoiceId); setInvoiceIntent(intent); setError('')
  }
  async function closeUpdated() {
    setSavedNotice('Cierre registrado. Actualizando cuenta…')
    try {
      await refresh()
      setSavedNotice('Cierre registrado. Cuenta actualizada.')
    } catch (failure) {
      setRefreshFailed(true)
      setSavedNotice('El cierre ya se guardó. Use Actualizar cuenta; no vuelva a registrar el cierre.')
      throw failure
    }
  }
  function invoiceUpdated() {
    setSavedNotice('Cambio guardado. Actualizando cuentas y saldos…'); setError('')
    void refresh().then(() => setSavedNotice('Cambio guardado. Cuentas y saldos actualizados.')).catch(e => {
      setRefreshFailed(true)
      setSavedNotice('El cambio ya se guardó. Use Actualizar cuenta antes de continuar; no vuelva a registrar el mismo pago.')
      setError((e as Error).message)
    })
  }
  return <div className="min-w-0 space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <button className={button} disabled={busy} onClick={onBack}><ArrowLeft className="mr-1 inline h-4 w-4" />{backLabel ?? 'Todas las cuentas'}</button>
      {account && <div className="text-right"><p className="font-bold">{account.itinerary.folio}</p><p className="text-xs text-slate-500">{account.itinerary.customer.company ?? account.itinerary.customer.name}</p></div>}
      <button className={button} disabled={busy || query.isFetching} onClick={() => { setError(''); void refresh().catch(e => setError((e as Error).message)) }}>Actualizar cuenta</button>
    </div>
    {(error || query.error) && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error || (query.error as Error).message}</p>}
    {savedNotice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">{savedNotice}</p>}
    {query.isPending && <p role="status">Cargando cuenta…</p>}
    {account && !query.error && !refreshFailed && <>
      <nav aria-label="Administración de la cuenta" className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">{tabs.filter(([key]) => key !== 'invoices' || fiscal).map(([key, label]) => <button key={key} aria-current={tab === key ? 'page' : undefined} disabled={busy} className={tab === key ? primary : button} onClick={() => { setTab(key); setEditor(''); setError('') }}>{label}</button>)}</nav>
      {tab === 'overview' && <InvoiceAccountOverview account={account} fiscal={fiscal} busy={busy || query.isFetching} onOpenInvoice={openInvoice} onNavigate={section => { setTab(section); setEditor(''); setError('') }} />}
      {tab === 'close' && <ServiceInvoiceModal embedded itinerary={account.itinerary} externalBusy={false} onBusyChange={setBusy} onClose={onBack} onChanged={closeUpdated} />}
      {tab === 'notes' && <><AccountNoteHistory account={account} fiscal={fiscal} busy={busy || query.isFetching} setBusy={setBusy} setError={setError} onChanged={refresh} onOpenInvoice={openInvoice} /><PassengerBillingPanel showNoteHistory={false} itinerary={account.itinerary} busy={busy} setBusy={setBusy} setError={setError} onChanged={refresh} onGoToBilling={fiscal ? () => { setTab('invoices'); setEditor('new') } : undefined} /></>}
      {tab === 'advances' && <AccountAdvances account={account} busy={busy} setBusy={setBusy} onChanged={refresh} />}
      {tab === 'costs' && <AccountCosts id={id} />}
      {tab === 'invoices' && fiscal && <div className="space-y-4">
        {editor ? <button className={button} disabled={busy} onClick={() => setEditor('')}>Volver a facturas y pagos</button> : <>
          <div className="flex flex-wrap items-start justify-between gap-3"><p className="max-w-2xl text-sm text-slate-500">Registra un CFDI y sus pagos usando los cargos de esta cuenta. Un documento existente puede reunir otras cuentas; sus importes y pagos corresponden al documento completo.</p><button className={primary} onClick={() => setEditor('new')}>Registrar factura / CFDI</button></div>
          {!account.invoices.length && <p className="rounded-xl bg-slate-50 p-5 text-sm">Todavía no hay facturas vinculadas. Primero cierra los tramos que vas a facturar.</p>}
          <AccountInvoiceActions invoices={account.invoices} busy={busy || query.isFetching} onOpen={openInvoice} />
        </>}
        {editor === 'new' && <NewInvoiceModal embedded onBusyChange={setBusy} clients={customer.data ? [customer.data.client] : customers.data?.data ?? []}
          clientsLoading={account.itinerary.customer.clientId ? customer.isPending : customers.isPending} clientsError={(customer.error ?? customers.error)?.message ?? ''}
          accountScope={{ itineraryId: id, clientId: account.itinerary.customer.clientId, reservationIds: account.itinerary.segments.map(s => s.id), noteIds: account.itinerary.notes.map(n => n.id) }}
          onClose={() => setEditor('')} onCreated={invoiceId => { setEditor(invoiceId); void refresh().catch(e => setError((e as Error).message)) }} />}
        {editor && editor !== 'new' && <InvoiceModal key={`${editor}-${invoiceIntent ?? 'detail'}`} embedded id={editor} initialAction={invoiceIntent} accountFolio={account.itinerary.folio} onBusyChange={setBusy} onClose={() => setEditor('')} onUpdated={invoiceUpdated} />}
      </div>}
      {tab === 'history' && <div className="space-y-3"><p className="text-sm text-slate-500">Eventos de los tramos. Los documentos y movimientos de pago conservan su detalle en sus respectivas pestañas.</p>
        {!account.history.length && <p>No hay eventos registrados.</p>}
        {account.history.map(event => <div key={event.id} className="rounded-xl border border-slate-200 p-3 text-sm"><p className="font-semibold">{eventLabels[event.type] ?? event.type.split('_').join(' ')} · {event.folio}</p><p className="text-xs text-slate-500">{fmt.datetime(event.at)} · {event.actor ?? 'Sistema'}</p>{event.reason && <p className="mt-1">{event.reason}</p>}</div>)}
        {account.historyHasMore && <p className="text-xs text-slate-500">Se muestran los 100 eventos más recientes. El historial completo permanece en cada reservación.</p>}
      </div>}
    </>}
  </div>
}
