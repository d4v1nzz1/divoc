import { useEffect, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { createRealtimeInvalidator } from '@divoc/realtime-client'
import type { OperationalStatusChangedEvent, RealtimeChangeEvent } from '@divoc/shared-types'
import { useAuth } from '@/contexts/AuthContext'
import {
  DRIVER_OPERATIONAL_STATUS_CHANGED_EVENT,
  getDriverSocket,
  disconnectDriverSocket,
} from '@/lib/socket'
import { Bell, X, AlertOctagon } from 'lucide-react'

interface TripAssignedPayload {
  folio: string
  scheduledAt: string
  pickup: string
}

interface TripRemovedPayload {
  folio: string
}

type Notice =
  | { kind: 'assigned'; folio: string; scheduledAt: string; pickup: string }
  | { kind: 'cancelled' | 'unassigned'; folio: string }

/** Haptic nudge for the phone sitting on the dashboard mount. Best-effort: not
 *  every browser exposes it, and it is a no-op without a user gesture on iOS. */
function buzz(pattern: number[]): void {
  navigator.vibrate?.(pattern)
}

export default function TripAssignedBanner() {
  const { user } = useAuth()
  const [notice, setNotice] = useState<Notice | null>(null)
  const queryClient = useQueryClient()
  const invalidator = useMemo(() => createRealtimeInvalidator(queryClient), [queryClient])

  useEffect(() => {
    if (!user) return

    const socket = getDriverSocket()
    if (!socket) return

    const onAssigned = (data: TripAssignedPayload) => {
      setNotice({ kind: 'assigned', ...data })
      buzz([200, 100, 200])
    }
    // A cancellation or an unassignment makes the trip vanish from the list, so
    // it must be announced and stay on screen until the driver dismisses it —
    // never auto-dismissed, never silent (project-overview.md:142).
    const onCancelled = (data: TripRemovedPayload) => {
      setNotice({ kind: 'cancelled', folio: data?.folio ?? '' })
      buzz([300, 120, 300, 120, 300])
    }
    const onUnassigned = (data: TripRemovedPayload) => {
      setNotice({ kind: 'unassigned', folio: data?.folio ?? '' })
      buzz([300, 120, 300])
    }
    const onChanged = () => window.dispatchEvent(new Event('divoc:trips-changed'))
    const onEntityChanged = (event: RealtimeChangeEvent) => {
      invalidator.enqueue(event)
    }
    const onOperationalStatusChanged = (data: OperationalStatusChangedEvent) => {
      // Compatibility bridge for the existing targeted event. It paints the
      // open trip immediately and feeds the same invalidation path used by the
      // new entity:changed contract, so lists reconcile without polling.
      invalidator.enqueue({
        eventId: `operational:${data.id}:${data.timestamp}`,
        entity: 'reservation',
        entityId: data.id,
        operation: 'updated',
        topics: ['reservations'],
        occurredAt: data.timestamp,
        updatedAt: data.timestamp,
      })
      window.dispatchEvent(new CustomEvent<OperationalStatusChangedEvent>(
        DRIVER_OPERATIONAL_STATUS_CHANGED_EVENT,
        { detail: data },
      ))
    }
    const onConnect = () => invalidator.reconcile()

    socket.on('trip:assigned', onAssigned)
    socket.on('trip:cancelled', onCancelled)
    socket.on('trip:unassigned', onUnassigned)
    socket.on('trip:waiting_time_registered', onChanged)
    socket.on('trip:operational_status_changed', onOperationalStatusChanged)
    socket.on('entity:changed', onEntityChanged)
    socket.on('connect', onConnect)

    return () => {
      socket.off('trip:assigned', onAssigned)
      socket.off('trip:cancelled', onCancelled)
      socket.off('trip:unassigned', onUnassigned)
      socket.off('trip:waiting_time_registered', onChanged)
      socket.off('trip:operational_status_changed', onOperationalStatusChanged)
      socket.off('entity:changed', onEntityChanged)
      socket.off('connect', onConnect)
      disconnectDriverSocket()
    }
  }, [invalidator, user])

  useEffect(() => () => invalidator.dispose(), [invalidator])

  if (!notice) return null

  const removed = notice.kind !== 'assigned'

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="fixed top-0 left-0 right-0 z-50 px-4 pt-4 max-w-md mx-auto animate-slide-in-top"
    >
      {/* red-700 (#B91C1C), not red-600: white on red-600 is 4.83:1 and the
          `text-white/90` it used to carry composited to 4.14:1, i.e. below AA on
          the loudest message the app can show. red-700 puts pure white at
          6.47:1 — same reasoning as the green-700 note in TripDetail. */}
      <div className={`rounded-2xl px-4 py-4 flex items-start gap-3 ${
        removed ? 'bg-red-700 shadow-lg' : 'bg-divoc-gold shadow-gold'
      }`}>
        <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
          removed ? 'bg-black/20' : 'bg-divoc-navy/20'
        }`}>
          {removed
            ? <AlertOctagon className="w-6 h-6 text-white" />
            : <Bell className="w-6 h-6 text-divoc-navy" />}
        </div>

        <div className="flex-1 min-w-0">
          {notice.kind === 'assigned' ? (
            <>
              <p className="text-divoc-navy font-bold text-lg leading-snug">Nuevo viaje asignado</p>
              <p className="text-divoc-navy text-base mt-1 leading-snug">
                {new Date(notice.scheduledAt).toLocaleTimeString('es-MX', {
                  hour: '2-digit', minute: '2-digit', hour12: true,
                })} · {notice.pickup}
              </p>
              <p className="text-divoc-navy text-base font-mono">{notice.folio}</p>
            </>
          ) : (
            <>
              <p className="text-white font-bold text-lg leading-snug">
                {notice.kind === 'cancelled' ? 'Viaje CANCELADO' : 'Te quitaron este viaje'}
              </p>
              <p className="text-white text-base mt-1 leading-snug">
                {notice.kind === 'cancelled'
                  ? 'Ya no lo hagas. Si vas en camino, avisa a Control.'
                  : 'Se reasignó a otro chofer. Ya no aparece en tu lista.'}
              </p>
              {notice.folio && <p className="text-white text-base font-mono">{notice.folio}</p>}
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setNotice(null)}
          aria-label="Descartar aviso"
          className={`h-14 w-14 flex items-center justify-center rounded-lg shrink-0 ${
            removed ? 'bg-black/20' : 'bg-divoc-navy/10'
          }`}
        >
          <X className={`w-6 h-6 ${removed ? 'text-white' : 'text-divoc-navy'}`} />
        </button>
      </div>
    </div>
  )
}
