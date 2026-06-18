import type { ReservationStatus } from '@divoc/shared-types'

const CONFIG: Record<ReservationStatus, { label: string; bg: string; text: string; pulse?: boolean }> = {
  pending:     { label: 'Pendiente de confirmación', bg: 'bg-slate-100',      text: 'text-slate-600' },
  confirmed:   { label: 'Confirmado',                bg: 'bg-blue-100',       text: 'text-blue-700' },
  assigned:    { label: 'Chofer asignado',           bg: 'bg-amber-100',      text: 'text-amber-700' },
  in_progress: { label: 'En camino',                 bg: 'bg-emerald-100',    text: 'text-emerald-700', pulse: true },
  completed:   { label: 'Servicio completado',       bg: 'bg-emerald-100',    text: 'text-emerald-700' },
  cancelled:   { label: 'Servicio cancelado',        bg: 'bg-red-100',        text: 'text-red-700' },
  no_show:     { label: 'No se presentó',            bg: 'bg-orange-100',     text: 'text-orange-700' },
}

interface Props {
  status: ReservationStatus
}

export default function TripStatus({ status }: Props) {
  const cfg = CONFIG[status]
  return (
    <div className={`inline-flex items-center gap-2 px-4 py-2 rounded-full ${cfg.bg}`}>
      {cfg.pulse && (
        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse-slow" />
      )}
      <span className={`text-sm font-semibold ${cfg.text}`}>{cfg.label}</span>
    </div>
  )
}
