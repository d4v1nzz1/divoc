import { useState } from 'react'
import { AlertTriangle, CarFront, Clock, UserRound, ChevronRight, Loader2 } from 'lucide-react'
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
      aria-label={`Ver viaje de ${trip.passengerName}, ${formatTime(trip.scheduledAt)}, ${trip.folio}`}
      className={`w-full cursor-pointer rounded-[2rem] bg-driver-blue p-5 text-left text-white transition active:scale-[0.98]
        focus:outline-none focus-visible:ring-2 focus-visible:ring-driver-blue focus-visible:ring-offset-4
        ${highlight ? 'ring-2 ring-driver-blue ring-offset-4' : ''}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex items-center gap-2.5">
          <Clock aria-hidden="true" className="h-6 w-6 shrink-0" />
          <span className="text-xl font-bold tabular-nums min-[400px]:text-2xl">
            {formatTime(trip.scheduledAt)}
          </span>
        </div>
        <span className="max-w-full rounded-full bg-white px-4 py-2 text-base font-bold text-driver-blue">
          {trip.operationalStatus
            ? OPERATIONAL_STATUS_LABELS[trip.operationalStatus]
            : STATUS_LABEL[trip.status]}
        </span>
      </div>

      <p className="mb-4 mt-5 break-words text-2xl font-bold leading-tight min-[400px]:text-[1.75rem]">
        {trip.passengerName}
      </p>

      <div className="flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <div className="relative pb-3 pl-9 before:absolute before:bottom-0 before:left-[7px] before:top-3 before:w-0.5 before:bg-white">
            <span aria-hidden="true" className="absolute left-0 top-1.5 h-4 w-4 rounded-full bg-white" />
            <p className="break-words text-lg leading-snug">{trip.pickup}</p>
          </div>
          <div className="relative pl-9 before:absolute before:left-[7px] before:top-0 before:h-3 before:w-0.5 before:bg-white">
            <span aria-hidden="true" className="absolute left-0 top-1.5 h-4 w-4 rounded-full bg-white" />
            <p className="break-words text-lg leading-snug">{trip.dropoff}</p>
          </div>
        </div>
        <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-driver-blue">
          <ChevronRight className="h-7 w-7" />
        </span>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-y-3 border-t border-white/30 pt-4 text-sm">
        <div className="flex items-center gap-1.5 pr-2 font-bold">
          <UserRound aria-hidden="true" className="h-5 w-5 shrink-0" />
          <span>{trip.passengers} pax</span>
        </div>
        {trip.vehicle && (
          <div className="flex min-w-0 items-center gap-1.5 border-l border-white/30 px-2 font-bold">
            <CarFront aria-hidden="true" className="h-5 w-5 shrink-0" />
            <span className="break-words">{trip.vehicle.plate}</span>
          </div>
        )}
        <span className="w-full break-words border-t border-white/30 pt-3 min-[375px]:ml-auto min-[375px]:w-auto min-[375px]:border-l min-[375px]:border-t-0 min-[375px]:pl-2 min-[375px]:pt-0 min-[375px]:text-xs">
          {trip.folio}
        </span>
      </div>

      {!trip.driverConfirmedAt && (
        // UX-207: the badge and the button no longer share a line. At text-base
        // and min-h-14 they would fight for width on a 360px screen, so the row
        // was split instead of the control being shrunk back to 44px.
        <div className="mt-4 space-y-2 border-t border-white/30 pt-4">
          <span className="block text-base font-bold">Nuevo viaje</span>
          <button
            type="button"
            onClick={e => onControlClick(e, () => void runConfirm())}
            disabled={confirming}
            className="flex min-h-14 w-full items-center justify-center gap-1.5 rounded-2xl bg-white px-5 text-base font-bold text-driver-blue focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-50"
          >
            {confirming ? <Loader2 className="h-6 w-6 animate-spin" /> : 'Confirmar'}
          </button>
          {confirmFailed && (
            <div role="alert" className="rounded-xl bg-white px-3 py-3 text-red-800">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0" />
                <p className="flex-1 text-base">
                  No se pudo confirmar el viaje {trip.folio}. Sigue sin confirmar.
                </p>
              </div>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  disabled={confirming}
                  onClick={e => onControlClick(e, () => void runConfirm())}
                  className="min-h-14 flex-1 rounded-lg bg-red-700 text-base font-bold text-white disabled:opacity-50"
                >
                  Reintentar
                </button>
                <button
                  type="button"
                  onClick={e => onControlClick(e, () => setConfirmFailed(false))}
                  className="min-h-14 rounded-lg border border-red-800 px-4 text-base font-bold"
                >
                  Cerrar
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
