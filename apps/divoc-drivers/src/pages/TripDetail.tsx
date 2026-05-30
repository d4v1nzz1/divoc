import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { api } from '@/lib/api'
import type { Trip } from '@/types'
import { ArrowLeft, MapPin, Phone, Users, Car, FileText, Loader2, CheckCircle2, Navigation } from 'lucide-react'

const STATUS_LABEL: Record<Trip['status'], string> = {
  pending: 'Pendiente', confirmed: 'Confirmado', assigned: 'Asignado',
  in_progress: 'En curso', completed: 'Completado', cancelled: 'Cancelado', no_show: 'No se presentó',
}

const STATUS_CLASS: Record<Trip['status'], string> = {
  pending: 'text-amber-400 bg-amber-400/10',
  confirmed: 'text-blue-400 bg-blue-400/10',
  assigned: 'text-violet-400 bg-violet-400/10',
  in_progress: 'text-green-400 bg-green-400/10',
  completed: 'text-slate-400 bg-slate-400/10',
  cancelled: 'text-red-400 bg-red-400/10',
  no_show: 'text-orange-400 bg-orange-400/10',
}

function InfoRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-start gap-3">
      <div className="w-9 h-9 rounded-xl bg-divoc-surface flex items-center justify-center shrink-0">
        {icon}
      </div>
      <div>
        <p className="text-white/40 text-xs">{label}</p>
        <p className="text-white text-sm font-medium leading-snug">{value}</p>
      </div>
    </div>
  )
}

export default function TripDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [trip, setTrip] = useState<Trip | null>(null)
  const [loading, setLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState(false)
  const [done, setDone] = useState(false)

  useEffect(() => {
    if (!id) return
    api.getMyTrip(id)
      .then(({ trip: t }) => setTrip(t))
      .catch(() => navigate('/', { replace: true }))
      .finally(() => setLoading(false))
  }, [id, navigate])

  async function handleAction(newStatus: 'in_progress' | 'completed') {
    if (!trip) return
    setActionLoading(true)
    try {
      const { trip: updated } = await api.updateTripStatus(trip.id, newStatus)
      setTrip(updated)
      if (newStatus === 'completed') setDone(true)
    } finally {
      setActionLoading(false)
    }
  }

  function openMaps(address: string) {
    const encoded = encodeURIComponent(address)
    window.open(`https://maps.google.com/?q=${encoded}`, '_blank')
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-divoc-gold border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (!trip) return null

  const scheduledAt = new Date(trip.scheduledAt)
  const timeStr = scheduledAt.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: true })
  const dateStr = scheduledAt.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <div className="px-4 py-6 pb-28 space-y-5">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button
          onClick={() => navigate(-1)}
          className="w-9 h-9 flex items-center justify-center rounded-xl bg-divoc-surface border border-white/8"
        >
          <ArrowLeft className="w-5 h-5 text-white/60" />
        </button>
        <div className="flex-1 min-w-0">
          <p className="text-white/40 text-xs font-mono">{trip.folio}</p>
          <h1 className="text-white font-bold text-lg leading-tight truncate">{trip.passengerName}</h1>
        </div>
        <span className={`text-xs font-medium px-2.5 py-1 rounded-lg shrink-0 ${STATUS_CLASS[trip.status]}`}>
          {STATUS_LABEL[trip.status]}
        </span>
      </div>

      {/* Hora */}
      <div className="bg-divoc-surface rounded-2xl border border-white/8 px-4 py-4">
        <p className="text-divoc-gold font-bold text-3xl tabular-nums">{timeStr}</p>
        <p className="text-white/40 text-sm capitalize">{dateStr}</p>
      </div>

      {/* Ruta */}
      <div className="bg-divoc-surface rounded-2xl border border-white/8 px-4 py-4 space-y-4">
        <p className="text-xs font-semibold uppercase tracking-widest text-white/30">Ruta</p>

        <button onClick={() => openMaps(trip.pickup)} className="w-full flex items-start gap-3 text-left group">
          <div className="mt-1 flex flex-col items-center gap-1">
            <div className="w-3 h-3 rounded-full bg-divoc-gold" />
            <div className="w-0.5 h-6 bg-white/10" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-white/40 text-xs">Recogida</p>
            <p className="text-white text-sm font-medium leading-snug group-hover:text-divoc-gold transition">{trip.pickup}</p>
          </div>
          <Navigation className="w-4 h-4 text-white/20 group-hover:text-divoc-gold transition shrink-0 mt-1" />
        </button>

        <button onClick={() => openMaps(trip.dropoff)} className="w-full flex items-start gap-3 text-left group">
          <div className="mt-1">
            <div className="w-3 h-3 rounded-full bg-white/30" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-white/40 text-xs">Destino</p>
            <p className="text-white text-sm font-medium leading-snug group-hover:text-divoc-gold transition">{trip.dropoff}</p>
          </div>
          <Navigation className="w-4 h-4 text-white/20 group-hover:text-divoc-gold transition shrink-0 mt-1" />
        </button>
      </div>

      {/* Info del pasajero */}
      <div className="bg-divoc-surface rounded-2xl border border-white/8 px-4 py-4 space-y-4">
        <p className="text-xs font-semibold uppercase tracking-widest text-white/30">Pasajero</p>
        <InfoRow icon={<Users className="w-4 h-4 text-white/50" />} label="Nombre" value={trip.passengerName} />
        {trip.passengerPhone && (
          <a href={`tel:${trip.passengerPhone}`} className="flex items-start gap-3 group">
            <div className="w-9 h-9 rounded-xl bg-divoc-surface border border-white/8 flex items-center justify-center shrink-0">
              <Phone className="w-4 h-4 text-divoc-gold" />
            </div>
            <div>
              <p className="text-white/40 text-xs">Teléfono</p>
              <p className="text-divoc-gold text-sm font-medium">{trip.passengerPhone}</p>
            </div>
          </a>
        )}
        <InfoRow icon={<Users className="w-4 h-4 text-white/50" />} label="Pasajeros" value={`${trip.passengers} persona${trip.passengers !== 1 ? 's' : ''}`} />
        {trip.luggage > 0 && (
          <InfoRow icon={<MapPin className="w-4 h-4 text-white/50" />} label="Equipaje" value={`${trip.luggage} bulto${trip.luggage !== 1 ? 's' : ''}`} />
        )}
      </div>

      {/* Vehículo asignado */}
      {trip.vehicle && (
        <div className="bg-divoc-surface rounded-2xl border border-white/8 px-4 py-4 space-y-4">
          <p className="text-xs font-semibold uppercase tracking-widest text-white/30">Vehículo asignado</p>
          <InfoRow
            icon={<Car className="w-4 h-4 text-white/50" />}
            label="Unidad"
            value={`${trip.vehicle.brand} ${trip.vehicle.model} ${trip.vehicle.year}${trip.vehicle.color ? ` · ${trip.vehicle.color}` : ''}`}
          />
          <InfoRow icon={<MapPin className="w-4 h-4 text-white/50" />} label="Placas" value={trip.vehicle.plate} />
        </div>
      )}

      {/* Notas */}
      {trip.notes && (
        <div className="bg-divoc-surface rounded-2xl border border-white/8 px-4 py-4 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-widest text-white/30">Notas</p>
          <div className="flex items-start gap-2">
            <FileText className="w-4 h-4 text-white/30 mt-0.5 shrink-0" />
            <p className="text-white/70 text-sm leading-relaxed">{trip.notes}</p>
          </div>
        </div>
      )}

      {/* Completion banner */}
      {done && (
        <div className="flex items-center gap-3 bg-green-500/10 border border-green-500/30 rounded-2xl px-4 py-4">
          <CheckCircle2 className="w-6 h-6 text-green-400 shrink-0" />
          <div>
            <p className="text-green-300 font-semibold">Viaje completado</p>
            <p className="text-green-300/60 text-sm">¡Buen trabajo!</p>
          </div>
        </div>
      )}

      {/* Action buttons */}
      {!done && (
        <div className="fixed bottom-20 left-0 right-0 px-4 pb-2">
          <div className="max-w-md mx-auto">
            {trip.status === 'assigned' && (
              <button
                onClick={() => handleAction('in_progress')}
                disabled={actionLoading}
                className="w-full min-h-14 rounded-xl bg-divoc-gold text-divoc-navy font-semibold text-base
                           flex items-center justify-center gap-2 disabled:opacity-50 transition active:scale-[0.98] shadow-gold"
              >
                {actionLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : '🚗 Iniciar viaje'}
              </button>
            )}
            {trip.status === 'in_progress' && (
              <button
                onClick={() => handleAction('completed')}
                disabled={actionLoading}
                className="w-full min-h-14 rounded-xl bg-green-500 text-white font-semibold text-base
                           flex items-center justify-center gap-2 disabled:opacity-50 transition active:scale-[0.98]"
              >
                {actionLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : '✓ Completar viaje'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
