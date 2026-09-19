import type { OperationalStatus } from '@/types'

const STAGES = ['Asignado', 'En camino', 'En sitio', 'A bordo', 'Finalizado']
const STAGE: Record<OperationalStatus, number> = {
  assigned: 0, en_route_pickup: 1, at_point: 2, passenger_on_board: 3,
  in_transit: 3, waiting: 3, finishing: 3, completed: 4, cancelled: -1,
}

export default function TripProgress({ status }: { status: OperationalStatus | null }) {
  if (!status || status === 'cancelled') return null
  const current = STAGE[status]
  return (
    <ol className="trip-progress" aria-label="Etapas del servicio">
      {STAGES.map((label, index) => <li key={label} className={`${index <= current ? 'is-reached' : ''} ${index === current ? 'is-current' : ''}`} aria-current={index === current ? 'step' : undefined}><span aria-hidden="true" />{label}</li>)}
    </ol>
  )
}
