import { useState } from 'react'
import { MapPin, Clock, Users, ChevronRight, Loader2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { Trip } from '@/types'
import { OPERATIONAL_STATUS_LABELS } from '@divoc/shared-types'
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
  return new Date(iso).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: true })
}

export default function TripCard({ trip, highlight = false, onConfirmed }: {
  trip: Trip
  highlight?: boolean
  onConfirmed?: (id: string) => void
}) {
  const navigate = useNavigate()
  const [confirming, setConfirming] = useState(false)

  async function confirm(e: React.MouseEvent) {
    e.stopPropagation()
    setConfirming(true)
    try {
      await api.confirmTrip(trip.id)
      window.dispatchEvent(new Event('divoc:trips-changed'))
      onConfirmed?.(trip.id)
    } finally {
      setConfirming(false)
    }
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
          : 'bg-divoc-surface border-white/10 hover:border-white/20'
        }`}
    >
      {!trip.driverConfirmedAt && (
        <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-divoc-gold/30 bg-divoc-gold/10 px-3 py-2">
          <span className="text-xs font-bold uppercase tracking-wide text-divoc-gold">Nuevo</span>
          <button
            type="button"
            onClick={confirm}
            disabled={confirming}
            className="flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-divoc-gold px-5 text-base font-semibold text-divoc-navy disabled:opacity-50"
          >
            {confirming ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Confirmar'}
          </button>
        </div>
      )}
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-divoc-gold shrink-0" />
          <span className="text-white font-semibold text-lg tabular-nums">
            {formatTime(trip.scheduledAt)}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className={`text-xs font-medium px-2.5 py-1 rounded-lg ${STATUS_CLASS[trip.status]}`}>
            {trip.operationalStatus
              ? OPERATIONAL_STATUS_LABELS[trip.operationalStatus]
              : STATUS_LABEL[trip.status]}
          </span>
          <ChevronRight className="w-4 h-4 text-white/60" />
        </div>
      </div>

      <p className="text-white font-medium text-base mb-3">{trip.passengerName}</p>

      <div className="space-y-1.5">
        <div className="flex items-start gap-2">
          <div className="w-2 h-2 rounded-full bg-divoc-gold mt-1.5 shrink-0" />
          <p className="text-white/60 text-sm leading-snug">{trip.pickup}</p>
        </div>
        <div className="flex items-start gap-2">
          <div className="w-2 h-2 rounded-full bg-white/30 mt-1.5 shrink-0" />
          <p className="text-white/60 text-sm leading-snug">{trip.dropoff}</p>
        </div>
      </div>

      <div className="flex items-center gap-4 mt-3 pt-3 border-t border-white/5">
        <div className="flex items-center gap-1.5 text-white/60 text-xs">
          <Users className="w-3.5 h-3.5" />
          <span>{trip.passengers} pax</span>
        </div>
        {trip.vehicle && (
          <div className="flex items-center gap-1.5 text-white/60 text-xs">
            <MapPin className="w-3.5 h-3.5" />
            <span>{trip.vehicle.plate}</span>
          </div>
        )}
        <span className="ml-auto text-white/60 text-xs font-mono">{trip.folio}</span>
      </div>
    </div>
  )
}
