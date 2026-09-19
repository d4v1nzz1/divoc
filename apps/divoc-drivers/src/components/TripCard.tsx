import { useState } from 'react'
import { AlertTriangle, ArrowRight, CarFront, Clock, FileText, Navigation, UserRound, ChevronRight, Loader2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Trip } from '@/types'
import { formatBusinessTime, OPERATIONAL_STATUS_LABELS } from '@divoc/shared-types'
import { api } from '@/lib/api'

const STATUS_LABEL: Record<Trip['status'], string> = {
  merged: 'Fusionado', pending: 'Pendiente', confirmed: 'Confirmado', assigned: 'Asignado',
  in_progress: 'En curso', completed: 'Completado', cancelled: 'Cancelado', no_show: 'No se presentó',
}

export default function TripCard({ trip, highlight = false, onConfirmed }: { trip: Trip; highlight?: boolean; onConfirmed?: (id: string) => void }) {
  const [confirming, setConfirming] = useState(false)
  const [confirmFailed, setConfirmFailed] = useState(false)
  const terminal = ['completed', 'cancelled', 'no_show', 'merged'].includes(trip.status)
  const underway = trip.operationalStatus && !['assigned', 'completed', 'cancelled'].includes(trip.operationalStatus)
  const nextAddress = trip.stops.length > 2
    ? trip.stops.find(stop => stop.status !== 'completed')?.address ?? trip.dropoff
    : ['passenger_on_board', 'in_transit', 'waiting', 'finishing', 'completed'].includes(trip.operationalStatus ?? '') ? trip.dropoff : trip.pickup

  async function runConfirm() {
    setConfirming(true)
    setConfirmFailed(false)
    try {
      await api.confirmTrip(trip.id)
      window.dispatchEvent(new Event('divoc:trips-changed'))
      onConfirmed?.(trip.id)
    } catch { setConfirmFailed(true) }
    finally { setConfirming(false) }
  }

  return (
    <article className={`driver-panel trip-card ${highlight ? 'trip-featured' : ''}`}>
      <div className="trip-card-heading">
        <p className="driver-eyebrow">{terminal ? 'Servicio cerrado' : underway ? 'Servicio en curso' : highlight ? 'Próximo servicio' : 'Servicio programado'}</p>
        <span className={`driver-status ${terminal ? 'is-terminal' : ''}`}>{trip.operationalStatus ? OPERATIONAL_STATUS_LABELS[trip.operationalStatus] : STATUS_LABEL[trip.status]}</span>
      </div>
      <div className="trip-card-time"><span className="driver-icon"><Clock aria-hidden="true" /></span><time dateTime={trip.scheduledAt}>{formatBusinessTime(trip.scheduledAt, 'es-MX', { hour: '2-digit', minute: '2-digit', hour12: true })}</time></div>
      <Link to={`/viaje/${trip.id}`} className="trip-passenger-link" aria-label={`Ver viaje de ${trip.passengerName}, ${trip.folio}`}>
        <span className="driver-icon"><UserRound aria-hidden="true" /></span>
        <div className="min-w-0 flex-1"><h2>{trip.passengerName}</h2><p>{trip.passengers} pasajero{trip.passengers !== 1 ? 's' : ''}</p></div>
        <ChevronRight className="h-6 w-6 shrink-0 text-blue-300" aria-hidden="true" />
      </Link>
      <div className="driver-route-list">
        <div className="driver-route-point pickup"><span className="route-dot" aria-hidden="true" /><div><p className="route-label">Origen</p><p className="route-address">{trip.pickup}</p></div></div>
        <div className="driver-route-point dropoff"><span className="route-dot" aria-hidden="true" /><div><p className="route-label">Destino</p><p className="route-address">{trip.dropoff}</p></div></div>
      </div>
      <div className="trip-card-meta">
        {trip.vehicle && <span><CarFront aria-hidden="true" /><strong>{trip.vehicle.plate}</strong></span>}
        <span><FileText aria-hidden="true" /><span>{trip.folio}</span></span>
      </div>
      <div className="trip-card-actions">
        <Link to={`/viaje/${trip.id}`} className="driver-button driver-button-gold">Ver servicio<ArrowRight className="h-5 w-5 shrink-0" aria-hidden="true" /></Link>
        {!terminal && <a href={`https://maps.google.com/?q=${encodeURIComponent(nextAddress)}`} target="_blank" rel="noopener noreferrer" className="driver-button driver-button-outline"><Navigation className="h-5 w-5 shrink-0" aria-hidden="true" />Abrir navegación</a>}
      </div>
      {!trip.driverConfirmedAt && (
        <div className="mt-4 space-y-3 border-t border-white/15 pt-4">
          <p className="text-sm font-semibold text-blue-200">Nuevo viaje · pendiente de confirmar</p>
          <button type="button" onClick={() => void runConfirm()} disabled={confirming} className="driver-button driver-button-outline">
            {confirming ? <><Loader2 className="h-5 w-5 animate-spin" />Confirmando…</> : 'Confirmar'}
          </button>
          {confirmFailed && <div role="alert" className="driver-error">
            <p className="flex gap-2"><AlertTriangle className="h-5 w-5 shrink-0" />No se pudo confirmar el viaje {trip.folio}. Sigue sin confirmar.</p>
            <div className="mt-3 flex gap-2"><button type="button" disabled={confirming} onClick={() => void runConfirm()} className="driver-button driver-button-outline">Reintentar</button><button type="button" onClick={() => setConfirmFailed(false)} className="driver-button driver-button-outline">Cerrar</button></div>
          </div>}
        </div>
      )}
    </article>
  )
}
