import { Calendar, Users, Briefcase, Hash } from 'lucide-react'
import type { PassengerTrip } from '@divoc/shared-types'

interface Props {
  trip: PassengerTrip
}

function fmt(iso: string) {
  const d = new Date(iso)
  return d.toLocaleString('es-MX', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function TripDetails({ trip }: Props) {
  return (
    <div className="bg-white rounded-2xl shadow-lux p-5 space-y-4">
      <h2 className="font-serif text-lg text-divoc-navy">Detalles del servicio</h2>

      <div className="grid grid-cols-2 gap-3">
        <div className="flex items-start gap-2">
          <Calendar className="w-4 h-4 text-divoc-gold mt-0.5 shrink-0" />
          <div>
            <p className="text-xs text-slate-400 uppercase tracking-wide mb-0.5">Fecha y hora</p>
            <p className="text-sm font-medium text-divoc-navy capitalize">{fmt(trip.scheduledAt)}</p>
          </div>
        </div>

        <div className="flex items-start gap-2">
          <Hash className="w-4 h-4 text-divoc-gold mt-0.5 shrink-0" />
          <div>
            <p className="text-xs text-slate-400 uppercase tracking-wide mb-0.5">Folio</p>
            <p className="text-sm font-mono font-medium text-divoc-navy">{trip.folio}</p>
          </div>
        </div>

        <div className="flex items-start gap-2">
          <Users className="w-4 h-4 text-divoc-gold mt-0.5 shrink-0" />
          <div>
            <p className="text-xs text-slate-400 uppercase tracking-wide mb-0.5">Pasajeros</p>
            <p className="text-sm font-medium text-divoc-navy">{trip.passengers}</p>
          </div>
        </div>

        <div className="flex items-start gap-2">
          <Briefcase className="w-4 h-4 text-divoc-gold mt-0.5 shrink-0" />
          <div>
            <p className="text-xs text-slate-400 uppercase tracking-wide mb-0.5">Equipaje</p>
            <p className="text-sm font-medium text-divoc-navy">{trip.luggage} piezas</p>
          </div>
        </div>
      </div>

      {trip.notes && (
        <div className="pt-2 border-t border-slate-100">
          <p className="text-xs text-slate-400 uppercase tracking-wide mb-1">Notas</p>
          <p className="text-sm text-slate-600">{trip.notes}</p>
        </div>
      )}

      {trip.cancellationReason && (
        <div className="pt-2 border-t border-red-100">
          <p className="text-xs text-red-400 uppercase tracking-wide mb-1">Motivo de cancelación</p>
          <p className="text-sm text-red-600">{trip.cancellationReason}</p>
        </div>
      )}
    </div>
  )
}
