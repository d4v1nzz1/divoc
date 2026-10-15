import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  CircleDollarSign,
  ClipboardList,
  Loader2,
  MapPin,
  MailWarning,
  UserCheck,
} from 'lucide-react'
import type { ChangeRequestResolution, OpsNotification } from '@divoc/shared-types'
import Drawer from '@/components/ui/Drawer'
import { useAuth } from '@/contexts/AuthContext'
import { canAccessOpsModule } from '@divoc/shared-types'
import { useNotifications } from '@/contexts/NotificationsContext'
import { fmt } from '@/lib/format'
import { api } from '@/lib/api'

function money(data: Record<string, unknown> | null, key: string): string {
  const value = data?.[key]
  return value === undefined || value === null ? '—' : fmt.currencyDecimal(String(value))
}

export function NotificationCard({ notification }: { notification: OpsNotification }) {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { claim, release, resolve, retryReservationEmail, retryReservationRequestEmail, setDrawerOpen } = useNotifications()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [resolving, setResolving] = useState(false)
  const [note, setNote] = useState('')
  const [outcome, setOutcome] = useState<ChangeRequestResolution | ''>('')
  const [rejecting, setRejecting] = useState(false)
  const [rejectionReason, setRejectionReason] = useState('')
  const isMine = notification.claimedBy?.id === user?.id
  const isReservationsOperator = user?.role === 'admin' || user?.role === 'ops' || user?.role === 'coordinador'
  const canManage = isReservationsOperator && (isMine || user?.role === 'admin')
  const isChange = notification.type === 'passenger_change_request'
  const isClientRequest = notification.type === 'client_service_request'
  const isQuoteAccepted = notification.type === 'service_quote_accepted'
  const isReservationEmailFailure = notification.type === 'reservation_email_failed'
  const isPublicRequest = notification.type === 'public_reservation_request'
  const isRequestEmailFailure = notification.type === 'reservation_request_email_failed'
  const isSegmentCompleted = notification.type === 'segment_completed'
  const isServiceCompleted = notification.type === 'service_completed'
  const isCompletion = isSegmentCompleted || isServiceCompleted
  const isRequestRelated = isPublicRequest || isClientRequest || isRequestEmailFailure

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (caught) {
      setError((caught as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function submitResolution() {
    if (note.trim().length < 3 || (isChange && !outcome)) return
    await run(() => resolve(notification.id, note.trim(), outcome || undefined))
  }

  async function submitRejection() {
    if (!notification.reservationRequest || rejectionReason.trim().length < 3) return
    await run(async () => {
      await api.reservationRequests.reject(notification.reservationRequest!.id, rejectionReason.trim())
      setRejecting(false)
    })
  }

  return (
    <article className={`rounded-xl border p-4 ${
      notification.severity === 'urgent'
        ? 'border-red-200 bg-red-50/40'
        : isCompletion ? 'border-emerald-200 bg-emerald-50/40' : 'border-amber-200 bg-amber-50/40'
    }`}>
      <div className="flex items-start gap-3">
        {isChange
          ? <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          : isClientRequest
            ? <ClipboardList className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" />
            : isQuoteAccepted || isCompletion
              ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            : isReservationEmailFailure || isRequestEmailFailure
              ? <MailWarning className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            : isPublicRequest
              ? <ClipboardList className="mt-0.5 h-5 w-5 shrink-0 text-divoc-gold" />
            : <CircleDollarSign className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-divoc-ink">{notification.title}</p>
            <span className={`rounded-full px-2 py-0.5 text-ops-caption font-semibold ${
              notification.status === 'pending'
                ? 'bg-amber-100 text-amber-700'
                : notification.status === 'in_progress'
                  ? 'bg-blue-100 text-blue-700'
                  : 'bg-emerald-100 text-emerald-700'
            }`}>
              {notification.status === 'pending' ? 'Pendiente' : notification.status === 'in_progress' ? 'En gestión' : 'Resuelta'}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-600">{notification.message}</p>
          <p className="mt-1 text-ops-caption text-content-secondary">{fmt.datetime(notification.createdAt)}</p>
        </div>
      </div>

      {isChange && notification.changeRequest && (
        <div className="mt-3 space-y-1 rounded-lg bg-white/80 p-3 text-xs text-slate-600">
          <p>{notification.changeRequest.message}</p>
          {notification.changeRequest.newPickup && <p><b>Nuevo origen:</b> {notification.changeRequest.newPickup}</p>}
          {notification.changeRequest.newDropoff && <p><b>Nuevo destino:</b> {notification.changeRequest.newDropoff}</p>}
        </div>
      )}

      {isClientRequest && !notification.reservationRequest && (
        <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-white/80 p-3 text-xs">
          <div><span className="text-content-secondary">Servicio</span><p className="font-semibold">{String(notification.data?.itineraryFolio ?? '—')}</p></div>
          <div><span className="text-content-secondary">Tramos</span><p className="font-semibold">{String(notification.data?.segmentCount ?? '—')}</p></div>
          <div className="col-span-2"><span className="text-content-secondary">Folios</span><p className="font-semibold">{Array.isArray(notification.data?.reservationFolios) ? notification.data.reservationFolios.join(', ') : '—'}</p></div>
          <div className="col-span-2"><span className="text-content-secondary">Presupuesto calculado</span><p className="font-semibold">{notification.data?.budgetTotal ? money(notification.data, 'budgetTotal') : 'Requiere revisión manual'}</p></div>
        </div>
      )}

      {isQuoteAccepted && (
        <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-white/80 p-3 text-xs">
          <div><span className="text-content-secondary">Servicio</span><p className="font-semibold">{String(notification.data?.itineraryFolio ?? '—')}</p></div>
          <div><span className="text-content-secondary">Cotización</span><p className="font-semibold">{String(notification.data?.quoteFolio ?? '—')}</p></div>
          <div><span className="text-content-secondary">Versión</span><p className="font-semibold">{String(notification.data?.quoteVersion ?? '—')}</p></div>
          <div><span className="text-content-secondary">Total aceptado</span><p className="font-semibold text-emerald-700">{money(notification.data, 'budgetTotal')}</p></div>
        </div>
      )}

      {isCompletion && (
        <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-white/80 p-3 text-xs">
          <div><span className="text-content-secondary">Servicio</span><p className="font-semibold">{String(notification.data?.itineraryFolio ?? '—')}</p></div>
          <div><span className="text-content-secondary">Tramo completado</span><p className="font-semibold">{String(notification.data?.completedReservationFolio ?? '—')}</p></div>
          {isSegmentCompleted && <>
            <div><span className="text-content-secondary">Siguiente tramo</span><p className="font-semibold">{String(notification.data?.nextReservationFolio ?? '—')}</p></div>
            <div><span className="text-content-secondary">Horario</span><p className="font-semibold">{notification.data?.nextScheduledAt ? fmt.datetime(String(notification.data.nextScheduledAt)) : '—'}</p></div>
            <div className="col-span-2"><span className="text-content-secondary">Ruta</span><p className="font-semibold">{String(notification.data?.nextPickup ?? '—')} → {String(notification.data?.nextDropoff ?? '—')}</p></div>
          </>}
          {isServiceCompleted && <div className="col-span-2"><span className="text-content-secondary">Monto cobrado</span><p className="font-semibold text-emerald-700">{money(notification.data, 'collectedAmount')} MXN</p><p className="mt-1 text-content-secondary">Cobros registrados al completar el servicio.</p></div>}
        </div>
      )}

      {isRequestRelated && notification.reservationRequest && (
        <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-white/80 p-3 text-xs">
          <div><span className="text-content-secondary">Folio</span><p className="font-semibold">{notification.reservationRequest.folio}</p></div>
          <div><span className="text-content-secondary">Servicio</span><p className="font-semibold">{fmt.datetime(notification.reservationRequest.scheduledAt)}</p></div>
          <div><span className="text-content-secondary">Pasajero</span><p className="font-semibold">{notification.reservationRequest.passengerName}</p></div>
          <div><span className="text-content-secondary">Contacto</span><p className="font-semibold">{notification.reservationRequest.passengerPhone}</p></div>
          <div className="col-span-2"><span className="text-content-secondary">Correo</span><p className="break-all font-semibold">{notification.reservationRequest.passengerEmail}</p></div>
          <div className="col-span-2"><span className="text-content-secondary">Ruta</span><p className="font-semibold">{notification.reservationRequest.pickup} → {notification.reservationRequest.dropoff}</p></div>
          <div><span className="text-content-secondary">Pasajeros</span><p className="font-semibold">{notification.reservationRequest.passengers}</p></div>
          <div><span className="text-content-secondary">Equipaje</span><p className="font-semibold">{notification.reservationRequest.luggage}</p></div>
          {notification.reservationRequest.flightNumber && <div><span className="text-content-secondary">Vuelo</span><p className="font-semibold">{notification.reservationRequest.flightNumber}</p></div>}
          {notification.reservationRequest.company && <div><span className="text-content-secondary">Empresa</span><p className="font-semibold">{notification.reservationRequest.company}</p></div>}
          {notification.reservationRequest.notes && <div className="col-span-2"><span className="text-content-secondary">Notas</span><p className="whitespace-pre-wrap font-semibold">{notification.reservationRequest.notes}</p></div>}
        </div>
      )}

      {!isChange && !isClientRequest && !isQuoteAccepted && !isReservationEmailFailure && !isRequestRelated && !isCompletion && (
        <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-white/80 p-3 text-xs">
          <div><span className="text-content-secondary">Límite</span><p className="font-semibold">{money(notification.data, 'creditLimit')}</p></div>
          <div><span className="text-content-secondary">Exposición</span><p className="font-semibold">{money(notification.data, 'exposure')}</p></div>
          <div><span className="text-content-secondary">Tramo</span><p className="font-semibold">{money(notification.data, 'segmentAmount')}</p></div>
          <div><span className="text-content-secondary">Excedente</span><p className="font-semibold text-red-600">{money(notification.data, 'exceededBy')}</p></div>
        </div>
      )}

      {notification.claimedBy && notification.status !== 'resolved' && (
        <p className="mt-2 flex items-center gap-1 text-ops-caption text-slate-500">
          <UserCheck className="h-3 w-3" /> En gestión por {notification.claimedBy.name}
        </p>
      )}
      {notification.status === 'resolved' && (
        <div className="mt-3 rounded-lg bg-emerald-50 p-3 text-xs text-emerald-700">
          <p className="flex items-center gap-1 font-semibold"><CheckCircle2 className="h-3.5 w-3.5" /> Resuelta por {notification.resolvedBy?.name ?? 'Ops'}</p>
          <p className="mt-1">{notification.resolutionNote}</p>
        </div>
      )}

      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}

      {notification.status !== 'resolved' && (
        <div className="mt-3 flex flex-wrap gap-2">
          {notification.reservation && (
            <button
              onClick={() => {
                setDrawerOpen(false)
                navigate(`/reservaciones?open=${notification.reservation!.id}`)
              }}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:border-divoc-gold"
            >
              Abrir reservación
            </button>
          )}
          {isSegmentCompleted && typeof notification.data?.nextReservationId === 'string' && (
            <button onClick={() => {
              setDrawerOpen(false)
              navigate(`/reservaciones?open=${notification.data!.nextReservationId}`)
            }} className="rounded-lg bg-divoc-navy px-3 py-1.5 text-xs font-semibold text-white">
              Abrir siguiente tramo
            </button>
          )}
          {canAccessOpsModule(user, '/facturacion') && !isChange && !isClientRequest && !isQuoteAccepted && !isReservationEmailFailure && !isRequestRelated && !isCompletion && (
            <button onClick={() => navigate('/facturacion')} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:border-divoc-gold">
              Ir a Facturación
            </button>
          )}
          {isReservationEmailFailure && notification.reservation && (
            <button
              disabled={busy}
              onClick={() => run(() => retryReservationEmail(notification.reservation!.id))}
              className="rounded-lg bg-divoc-gold px-3 py-1.5 text-xs font-semibold text-divoc-navy disabled:opacity-50"
            >
              Reintentar correo
            </button>
          )}
          {isRequestEmailFailure && notification.reservationRequest && (
            <button
              disabled={busy}
              onClick={() => run(() => retryReservationRequestEmail(
                notification.reservationRequest!.id,
                String(notification.data?.purpose) as 'ops_notification' | 'passenger_acknowledgement' | 'rejection_notification',
              ))}
              className="rounded-lg bg-divoc-gold px-3 py-1.5 text-xs font-semibold text-divoc-navy disabled:opacity-50"
            >
              Reintentar correo
            </button>
          )}
          {notification.status === 'pending' && (
            <button disabled={busy} onClick={() => run(() => claim(notification.id))} className="rounded-lg bg-divoc-navy px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">
              Tomar
            </button>
          )}
          {notification.status === 'in_progress' && canManage && (
            <>
              {(isPublicRequest || isClientRequest) && notification.reservationRequest && (
                <button disabled={busy} onClick={() => {
                  setDrawerOpen(false)
                  navigate(`/cotizaciones/nueva?request=${notification.reservationRequest!.id}`)
                }} className="rounded-lg bg-divoc-gold px-3 py-1.5 text-xs font-semibold text-divoc-navy disabled:opacity-50">
                  Diseñar y cotizar
                </button>
              )}
              <button disabled={busy} onClick={() => run(() => release(notification.id))} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-500 disabled:opacity-50">
                Liberar
              </button>
              {(isPublicRequest || isClientRequest) && (
                <button disabled={busy} onClick={() => setRejecting(current => !current)} className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 disabled:opacity-50">
                  Rechazar solicitud
                </button>
              )}
              {!isRequestRelated && (
                <button disabled={busy} onClick={() => setResolving(current => !current)} className="rounded-lg bg-divoc-gold px-3 py-1.5 text-xs font-semibold text-divoc-navy disabled:opacity-50">
                  Resolver
                </button>
              )}
            </>
          )}
          {busy && <Loader2 className="h-4 w-4 animate-spin text-content-secondary" />}
        </div>
      )}

      {resolving && notification.status === 'in_progress' && (
        <div className="mt-3 space-y-2 border-t border-slate-200 pt-3">
          {isChange && (
            <select value={outcome} onChange={event => setOutcome(event.target.value as ChangeRequestResolution | '')} className="w-full rounded-lg border border-line-control bg-white px-3 py-2 text-xs">
              <option value="">Seleccione el resultado…</option>
              <option value="applied">Cambio aplicado</option>
              <option value="not_possible">No fue posible</option>
            </select>
          )}
          <textarea value={note} onChange={event => setNote(event.target.value)} rows={3} placeholder="Nota de resolución obligatoria" className="w-full resize-none rounded-lg border border-line-control bg-white px-3 py-2 text-xs" />
          <button disabled={busy || note.trim().length < 3 || (isChange && !outcome)} onClick={submitResolution} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">
            Confirmar resolución
          </button>
        </div>
      )}
      {rejecting && isPublicRequest && notification.status === 'in_progress' && (
        <div className="mt-3 space-y-2 border-t border-red-200 pt-3">
          <textarea value={rejectionReason} onChange={event => setRejectionReason(event.target.value)} rows={3} placeholder="Motivo obligatorio; se incluirá en el correo al cliente" className="w-full resize-none rounded-lg border border-red-200 bg-white px-3 py-2 text-xs" />
          <button disabled={busy || rejectionReason.trim().length < 3} onClick={submitRejection} className="rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">
            Confirmar rechazo y notificar
          </button>
        </div>
      )}
    </article>
  )
}

export function NotificationBell() {
  const { openCount, drawerOpen, setDrawerOpen } = useNotifications()
  return (
    <button
      onClick={() => setDrawerOpen(!drawerOpen)}
      title={`${openCount} alerta${openCount === 1 ? '' : 's'} pendiente${openCount === 1 ? '' : 's'}`}
      className="relative flex h-9 w-9 items-center justify-center rounded-xl text-content-secondary transition hover:bg-black/5 hover:text-divoc-ink"
    >
      <Bell className="h-4 w-4" />
      {openCount > 0 && (
        <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-red-500 px-1 text-center text-ops-caption font-bold leading-5 text-white">
          {openCount > 99 ? '99+' : openCount}
        </span>
      )}
    </button>
  )
}

export function NotificationDrawer() {
  const { notifications, loading, drawerOpen, setDrawerOpen } = useNotifications()
  const [showResolved, setShowResolved] = useState(false)
  if (!drawerOpen) return null
  const visible = notifications.filter(notification => (
    showResolved ? notification.status === 'resolved' : notification.status !== 'resolved'
  ))

  return (
    <Drawer title="Alertas de Ops" subtitle="Bandeja compartida del equipo" onClose={() => setDrawerOpen(false)} width="lg">
      {/*
        Inactive tab sits on slate-100, where `content-secondary` renders 4.34:1 and misses AA.
        slate-600 (`neutral.mutedStrong`) is the next step of the same scale and gives 6.92:1.
      */}
      <div className="mb-4 flex rounded-lg bg-slate-100 p-1">
        <button onClick={() => setShowResolved(false)} className={`flex-1 rounded-md px-3 py-2 text-xs font-semibold ${!showResolved ? 'bg-white text-divoc-ink shadow-sm' : 'text-slate-600'}`}>
          Pendientes
        </button>
        <button onClick={() => setShowResolved(true)} className={`flex-1 rounded-md px-3 py-2 text-xs font-semibold ${showResolved ? 'bg-white text-divoc-ink shadow-sm' : 'text-slate-600'}`}>
          Resueltas
        </button>
      </div>
      {loading ? (
        <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-content-accent" /></div>
      ) : visible.length === 0 ? (
        <div className="py-12 text-center">
          {/* Decorative empty-state illustration: the message below carries the information. */}
          {showResolved ? <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-300" /> : <AlertTriangle className="mx-auto h-8 w-8 text-slate-600" />}
          <p className="mt-2 text-sm text-content-secondary">{showResolved ? 'Sin alertas resueltas recientes' : 'No hay alertas pendientes'}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map(notification => <NotificationCard key={notification.id} notification={notification} />)}
        </div>
      )}
    </Drawer>
  )
}
