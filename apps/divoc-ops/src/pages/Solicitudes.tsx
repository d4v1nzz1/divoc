import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ClipboardList, ExternalLink, Search, X } from 'lucide-react'
import TopBar from '@/components/layout/TopBar'
import { api } from '@/lib/api'
import type { Paginated, ReservationRequestDetail, ReservationRequestSummary } from '@/types'
import { useAuth } from '@/contexts/AuthContext'

const STATUS_LABELS: Record<string, string> = {
  received: 'Recibida',
  in_review: 'En revisión',
  in_design: 'En diseño',
  quote_sent: 'Cotización enviada',
  quote_approved: 'Cotización aprobada',
  converted: 'Convertida',
  rejected: 'Rechazada',
  cancelled: 'Cancelada',
}

const ORIGIN_LABELS: Record<string, string> = {
  cdivoc_web: 'CDIVOC.COM',
  client_portal: 'DIVOC-CLIENT',
  legacy_web: 'WEB HISTÓRICO',
}

function when(value: string) {
  return new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

export default function Solicitudes() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const [result, setResult] = useState<Paginated<ReservationRequestSummary> | null>(null)
  const [selected, setSelected] = useState<ReservationRequestDetail | null>(null)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [origin, setOrigin] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const params: Record<string, string | number> = { limit: 100 }
      if (search.trim()) params.search = search.trim()
      if (status) params.status = status
      if (origin) params.origin = origin
      if (from) params.from = new Date(`${from}T00:00:00`).toISOString()
      if (to) params.to = new Date(`${to}T23:59:59.999`).toISOString()
      setResult(await api.reservationRequests.list(params))
    } catch (loadError) {
      setError((loadError as Error).message)
    } finally {
      setLoading(false)
    }
  }, [from, origin, search, status, to])

  useEffect(() => { void load() }, [load])

  useEffect(() => {
    const openId = searchParams.get('open')
    if (!openId) return
    void openRequest(openId)
    setSearchParams(previous => { previous.delete('open'); return previous }, { replace: true })
  }, [searchParams, setSearchParams])

  async function openRequest(id: string) {
    setBusy(true)
    setError('')
    try {
      const response = await api.reservationRequests.get(id)
      setSelected(response.request)
    } catch (openError) {
      setError((openError as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function takeRequest() {
    const notification = selected?.notifications[0]
    if (!selected || !notification) return
    setBusy(true)
    try {
      await api.notifications.claim(notification.id)
      await openRequest(selected.id)
      await load()
    } catch (takeError) {
      setError((takeError as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function cancelRequest() {
    if (!selected) return
    const reason = window.prompt('Motivo de cancelación de la solicitud:')?.trim()
    if (!reason) return
    setBusy(true)
    try {
      const response = await api.reservationRequests.cancel(selected.id, reason)
      setSelected(response.request)
      await load()
    } catch (cancelError) {
      setError((cancelError as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function rejectRequest() {
    if (!selected) return
    const reason = window.prompt('Motivo de rechazo de la solicitud:')?.trim()
    if (!reason) return
    setBusy(true)
    try {
      await api.reservationRequests.reject(selected.id, reason)
      await openRequest(selected.id)
      await load()
    } catch (rejectError) {
      setError((rejectError as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const notification = selected?.notifications[0]
  const canManage = user?.capabilities?.canAcceptQuotesManually
    ?? (user?.role === 'admin' || user?.email.toLowerCase() === 'reservaciones@cdivoc.com')
  const canDesign = canManage && selected?.status === 'in_review' && notification?.status === 'in_progress'
  const draftId = selected?.segments.find(segment => segment.draftReservationId)?.draftReservationId

  return (
    <div>
      <TopBar title="Solicitudes" subtitle="Revisión, diseño multitramos y cotización de folios SOL" />
      <main className="p-6">
        <div className="mb-5 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 md:grid-cols-[minmax(0,1fr)_190px_190px_150px_150px]">
          <label className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Folio SOL, alias, cliente o pasajero" className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm" />
          </label>
          <select value={status} onChange={event => setStatus(event.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 text-sm">
            <option value="">Todos los estados</option>
            {Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <select value={origin} onChange={event => setOrigin(event.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 text-sm">
            <option value="">Todos los orígenes</option>
            {Object.entries(ORIGIN_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <input type="date" aria-label="Desde" value={from} onChange={event => setFrom(event.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          <input type="date" aria-label="Hasta" value={to} onChange={event => setTo(event.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>

        {error && <p className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="grid grid-cols-[1.1fr_1fr_1.4fr_110px_120px] gap-4 border-b border-slate-200 bg-slate-50 px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <span>Solicitud</span><span>Cliente / pasajero</span><span>Ruta</span><span>Tramos</span><span>Estado</span>
          </div>
          {loading ? <p className="p-8 text-center text-sm text-slate-500">Cargando solicitudes…</p> : result?.data.length ? result.data.map(request => (
            <button key={request.id} onClick={() => void openRequest(request.id)} className="grid w-full grid-cols-[1.1fr_1fr_1.4fr_110px_120px] gap-4 border-b border-slate-100 px-5 py-4 text-left text-sm transition hover:bg-amber-50/40">
              <span><strong className="block font-mono text-divoc-navy">{request.folio}</strong><small className="text-slate-500">{ORIGIN_LABELS[request.origin]}</small></span>
              <span><strong className="block truncate">{request.client?.commercialName ?? request.client?.name ?? request.company ?? request.passengerName}</strong><small className="text-slate-500">{when(request.receivedAt)}</small></span>
              <span className="min-w-0"><span className="block truncate">{request.pickup}</span><small className="block truncate text-slate-500">→ {request.dropoff}</small></span>
              <span>{request._count.segments} SOL<br /><small className="text-slate-500">{request._count.resultReservations} RSV</small></span>
              <span className="self-center rounded-full bg-slate-100 px-2 py-1 text-center text-xs font-semibold">{STATUS_LABELS[request.status]}</span>
            </button>
          )) : <div className="p-10 text-center text-slate-500"><ClipboardList className="mx-auto mb-2 h-7 w-7" /><p>No hay solicitudes con estos filtros.</p></div>}
        </div>
      </main>

      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/30" onMouseDown={event => { if (event.target === event.currentTarget) setSelected(null) }}>
          <aside className="h-full w-full max-w-2xl overflow-y-auto bg-white p-6 shadow-2xl">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div><p className="text-xs font-semibold text-slate-500">SOLICITUD · {ORIGIN_LABELS[selected.origin]}</p><h2 className="font-display text-xl font-bold text-divoc-navy">{selected.folio}</h2><p className="text-sm text-slate-500">{STATUS_LABELS[selected.status]}</p></div>
              <button onClick={() => setSelected(null)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
            </div>
            {selected.aliases.length > 0 && <p className="mb-4 rounded-xl bg-slate-50 px-4 py-3 text-xs text-slate-600">Alias históricos: {selected.aliases.map(alias => alias.folio).join(', ')}</p>}
            <div className="grid gap-4 rounded-2xl border border-slate-200 p-4 text-sm sm:grid-cols-2">
              <div><p className="text-xs font-semibold uppercase text-slate-500">Contacto</p><p className="mt-1 font-semibold">{selected.passengerName}</p><p>{selected.passengerEmail}</p><p>{selected.passengerPhone}</p></div>
              <div><p className="text-xs font-semibold uppercase text-slate-500">Recepción</p><p className="mt-1">{when(selected.receivedAt)}</p><p>{selected.segments.length} tramo{selected.segments.length === 1 ? '' : 's'}</p></div>
            </div>
            <div className="mt-5 space-y-3">
              {selected.segments.map(segment => <div key={segment.id} className="rounded-2xl border border-slate-200 p-4 text-sm"><div className="flex justify-between gap-3"><strong>Tramo {segment.sequence}</strong><span>{when(segment.scheduledAt)}</span></div><p className="mt-2">{segment.pickup}</p><p className="text-slate-500">→ {segment.dropoff}</p>{segment.budgetAmount && <p className="mt-2 font-semibold">Borrador: ${Number(segment.budgetAmount).toLocaleString('es-MX', { minimumFractionDigits: 2 })}</p>}</div>)}
            </div>
            <div className="mt-6 border-t border-slate-200 pt-5">
              <h3 className="text-sm font-semibold text-divoc-navy">Bitácora</h3>
              <div className="mt-3 space-y-2">
                {selected.auditTrail.length > 0 ? selected.auditTrail.map(event => {
                  const payload = event.payload && typeof event.payload === 'object' ? event.payload as Record<string, unknown> : {}
                  return <div key={event.id} className="rounded-xl bg-slate-50 px-4 py-3 text-xs"><div className="flex justify-between gap-3"><strong>{String(payload.operation ?? payload.event ?? event.action)}</strong><span className="text-slate-500">{when(event.timestamp)}</span></div><p className="mt-1 text-slate-500">{event.user?.name ?? event.userEmail ?? 'Sistema'}</p></div>
                }) : <p className="text-xs text-slate-500">Sin eventos adicionales.</p>}
              </div>
            </div>
            <div className="mt-6 flex flex-wrap gap-3 border-t border-slate-200 pt-5">
              {canManage && selected.status === 'received' && <button disabled={busy || !notification} onClick={() => void takeRequest()} className="rounded-xl bg-divoc-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">Tomar solicitud</button>}
              {canDesign && <button onClick={() => navigate(`/reservaciones/nueva?request=${selected.id}`)} className="rounded-xl bg-divoc-gold px-4 py-2 text-sm font-semibold text-divoc-navy">Diseñar y cotizar</button>}
              {canDesign && <button disabled={busy} onClick={() => void rejectRequest()} className="rounded-xl border border-red-300 px-4 py-2 text-sm font-semibold text-red-600">Rechazar</button>}
              {draftId && <button onClick={() => navigate(`/reservaciones?open=${draftId}`)} className="flex items-center gap-2 rounded-xl bg-divoc-gold px-4 py-2 text-sm font-semibold text-divoc-navy">Abrir diseño y cotización <ExternalLink className="h-4 w-4" /></button>}
              {selected.resultReservations.map(reservation => <button key={reservation.id} onClick={() => navigate(`/reservaciones?open=${reservation.id}`)} className="flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold">{reservation.folio} <ExternalLink className="h-4 w-4" /></button>)}
              {canManage && !['converted', 'rejected', 'cancelled'].includes(selected.status) && <button disabled={busy} onClick={() => void cancelRequest()} className="ml-auto rounded-xl border border-red-300 px-4 py-2 text-sm font-semibold text-red-600">Cancelar solicitud</button>}
            </div>
          </aside>
        </div>
      )}
    </div>
  )
}
