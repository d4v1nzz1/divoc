import { useState } from 'react'
import { AlertTriangle, MapPin, Clock, Users, ChevronRight, Loader2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { Trip } from '@/types'
import { formatBusinessTime, OPERATIONAL_STATUS_LABELS } from '@divoc/shared-types'
import { api } from '@/lib/api'

const STATUS_LABEL: Record<Trip['status'], string> = {
  merged: 'Fusionado',
  pending: 'Pendiente',
  confirmed: 'Confirmado',
  assigned: 'Asignado',
  in_progress: 'En curso',
  completed: 'Completado',
  cancelled: 'Cancelado',
  no_show: 'No se presentó',
}

const STATUS_CLASS: Record<Trip['status'], string> = {
  merged:      'text-slate-400 bg-slate-400/10',
  pending:     'text-amber-400 bg-amber-400/10',
  confirmed:   'text-blue-400 bg-blue-400/10',
  assigned:    'text-violet-400 bg-violet-400/10',
  in_progress: 'text-green-400 bg-green-400/10',
  completed:   'text-slate-400 bg-slate-400/10',
  cancelled:   'text-red-400 bg-red-400/10',
  no_show:     'text-orange-400 bg-orange-400/10',
}

function formatTime(iso: string) {
  return formatBusinessTime(iso, 'es-MX', { hour: '2-digit', minute: '2-digit', hour12: true })
}

export default function TripCard({ trip, highlight = false, onConfirmed }: {
  trip: Trip
  highlight?: boolean
  onConfirmed?: (id: string) => void
}) {
  const navigate = useNavigate()
  const [confirming, setConfirming] = useState(false)
  const [confirmFailed, setConfirmFailed] = useState(false)

  // UX-237: this used to swallow the error — the spinner stopped, the "Nuevo"
  // badge stayed, and the driver had no way to tell a confirmed trip from a
  // failed request. Confirming is an acknowledgement, not a money operation, so
  // a plain retry is safe here (unlike CobroDirecto, which has no idempotency
  // key yet and therefore must never offer one).
  async function runConfirm() {
    setConfirming(true)
    setConfirmFailed(false)
    try {
      await api.confirmTrip(trip.id)
      window.dispatchEvent(new Event('divoc:trips-changed'))
      onConfirmed?.(trip.id)
    } catch {
      setConfirmFailed(true)
    } finally {
      setConfirming(false)
    }
  }

  // The card itself navigates on click, so every control inside it has to stop
  // the event from bubbling up to the card.
  function onControlClick(e: React.MouseEvent, action: () => void) {
    e.stopPropagation()
    action()
  }

  function openDetail() {
    navigate(`/viaje/${trip.id}`)
  }

  // The card is a link-like region, not a <button>: "Confirmar" lives inside it
  // and a <button> inside a <button> is invalid HTML (and made an imprecise tap
  // on "Confirmar" navigate away instead of confirming).
  return (
    <div
      role="link"
      tabIndex={0}
      onClick={openDetail}
      onKeyDown={e => {
        if (e.target !== e.currentTarget) return
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          openDetail()
        }
      }}
      className={`w-full cursor-pointer text-left rounded-2xl border p-4 transition active:scale-[0.98]
        focus:outline-none focus-visible:ring-2 focus-visible:ring-divoc-gold/60
        ${highlight
          ? 'bg-divoc-gold/5 border-divoc-gold/30'
          : 'bg-divoc-surface border-dark-driver-line hover:border-dark-driver-line-control'
        }`}
    >
      {!trip.driverConfirmedAt && (
        // UX-207: the badge and the button no longer share a line. At text-base
        // and min-h-14 they would fight for width on a 360px screen, so the row
        // was split instead of the control being shrunk back to 44px.
        <div className="mb-3 space-y-2 rounded-xl border border-divoc-gold/30 bg-divoc-gold/10 px-3 py-3">
          <span className="block text-base font-bold uppercase tracking-wide text-divoc-gold">Nuevo</span>
          <button
            type="button"
            onClick={e => onControlClick(e, () => void runConfirm())}
            disabled={confirming}
            className="flex min-h-14 w-full items-center justify-center gap-1.5 rounded-lg bg-divoc-gold px-5 text-base font-semibold text-divoc-navy disabled:opacity-50"
          >
            {confirming ? <Loader2 className="h-6 w-6 animate-spin" /> : 'Confirmar'}
          </button>
          {confirmFailed && (
            <div role="alert" className="rounded-lg border border-red-500/40 bg-red-500/15 px-3 py-3">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-red-300" />
                <p className="flex-1 text-base text-red-200">
                  No se pudo confirmar el viaje {trip.folio}. Sigue sin confirmar.
                </p>
              </div>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  disabled={confirming}
                  onClick={e => onControlClick(e, () => void runConfirm())}
                  className="min-h-14 flex-1 rounded-lg bg-red-500 text-base font-semibold text-white disabled:opacity-50"
                >
                  Reintentar
                </button>
                <button
                  type="button"
                  onClick={e => onControlClick(e, () => setConfirmFailed(false))}
                  className="min-h-14 rounded-lg border border-red-500/40 px-4 text-base font-medium text-red-200"
                >
                  Cerrar
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      <div className="flex items-center justify-between gap-3 mb-2">
        <div className="flex items-center gap-2">
          <Clock className="w-6 h-6 text-divoc-gold shrink-0" />
          <span className="text-white font-semibold text-xl tabular-nums">
            {formatTime(trip.scheduledAt)}
          </span>
        </div>
        <ChevronRight className="w-6 h-6 shrink-0 text-dark-driver-content-secondary" />
      </div>

      {/* UX-221: the status is the second thing a driver looks for. At text-base
          it no longer fits beside the time, so it gets its own line. */}
      <p className="mb-3">
        <span className={`inline-block text-base font-medium px-2.5 py-1 rounded-lg ${STATUS_CLASS[trip.status]}`}>
          {trip.operationalStatus
            ? OPERATIONAL_STATUS_LABELS[trip.operationalStatus]
            : STATUS_LABEL[trip.status]}
        </span>
      </p>

      <p className="text-white font-medium text-lg mb-3">{trip.passengerName}</p>

      <div className="space-y-1.5">
        <div className="flex items-start gap-2">
          <div className="w-2 h-2 rounded-full bg-divoc-gold mt-2 shrink-0" />
          <p className="text-dark-driver-content-secondary text-base leading-snug">{trip.pickup}</p>
        </div>
        <div className="flex items-start gap-2">
          <div className="w-2 h-2 rounded-full bg-dark-driver-content-secondary mt-2 shrink-0" />
          <p className="text-dark-driver-content-secondary text-base leading-snug">{trip.dropoff}</p>
        </div>
      </div>

      {/* Wraps instead of truncating: three 16px chips do not fit one 296px line. */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-3 pt-3 border-t border-dark-driver-line">
        <div className="flex items-center gap-1.5 text-dark-driver-content-secondary text-base">
          <Users className="w-5 h-5" />
          <span>{trip.passengers} pax</span>
        </div>
        {trip.vehicle && (
          <div className="flex items-center gap-1.5 text-dark-driver-content-secondary text-base">
            <MapPin className="w-5 h-5" />
            <span>{trip.vehicle.plate}</span>
          </div>
        )}
        <span className="ml-auto text-dark-driver-content-secondary text-base font-mono">{trip.folio}</span>
      </div>
    </div>
  )
}
