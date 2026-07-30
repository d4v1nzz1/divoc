const RESERVATION_CONFIG: Record<string, { label: string; className: string }> = {
  pending:     { label: 'Pendiente',   className: 'bg-amber-100 text-amber-800' },
  confirmed:   { label: 'Confirmada',  className: 'bg-blue-100 text-blue-800' },
  assigned:    { label: 'Asignada',    className: 'bg-indigo-100 text-indigo-800' },
  in_progress: { label: 'En curso',    className: 'bg-emerald-100 text-emerald-800' },
  completed:   { label: 'Completada',  className: 'bg-slate-100 text-slate-600' },
  cancelled:   { label: 'Cancelada',   className: 'bg-red-100 text-red-700' },
  no_show:     { label: 'No se presentó', className: 'bg-orange-100 text-orange-700' },
  merged:      { label: 'Fusionado', className: 'bg-violet-100 text-violet-700' },
}

const VEHICLE_CONFIG: Record<string, { label: string; className: string }> = {
  available:   { label: 'Disponible',  className: 'bg-emerald-100 text-emerald-800' },
  in_service:  { label: 'En servicio', className: 'bg-blue-100 text-blue-800' },
  maintenance: { label: 'Mantenimiento', className: 'bg-amber-100 text-amber-800' },
  cleaning:    { label: 'Limpieza',    className: 'bg-cyan-100 text-cyan-800' },
  incident:    { label: 'Incidencia',  className: 'bg-red-100 text-red-700' },
  inactive:    { label: 'Inactivo',    className: 'bg-slate-100 text-slate-500' },
}

const DRIVER_CONFIG: Record<string, { label: string; className: string }> = {
  available: { label: 'Disponible', className: 'bg-emerald-100 text-emerald-800' },
  busy:      { label: 'En servicio', className: 'bg-blue-100 text-blue-800' },
  off_duty:  { label: 'Fuera de turno', className: 'bg-slate-100 text-slate-600' },
  vacation:  { label: 'Vacaciones',  className: 'bg-purple-100 text-purple-700' },
  inactive:  { label: 'Inactivo',    className: 'bg-slate-100 text-slate-400' },
}

const MODALITY_CONFIG: Record<string, { label: string; className: string }> = {
  commission: { label: 'Comisión', className: 'bg-divoc-sand text-divoc-navy-3 border border-divoc-gold/30' },
  salary:     { label: 'Sueldo fijo', className: 'bg-blue-50 text-blue-800' },
  mixed:      { label: 'Mixto', className: 'bg-purple-50 text-purple-700' },
}

const INVOICE_CONFIG: Record<string, { label: string; className: string }> = {
  draft:     { label: 'Borrador', className: 'bg-slate-100 text-slate-600' },
  emitted:   { label: 'Emitida', className: 'bg-blue-100 text-blue-800' },
  paid:      { label: 'Pagada', className: 'bg-emerald-100 text-emerald-800' },
  overdue:   { label: 'Vencida', className: 'bg-red-100 text-red-700' },
  cancelled: { label: 'Cancelada', className: 'bg-slate-100 text-slate-400' },
}

type Variant = 'reservation' | 'vehicle' | 'driver' | 'modality' | 'invoice'

interface Props { status: string; variant?: Variant }

export default function StatusBadge({ status, variant = 'reservation' }: Props) {
  const map = variant === 'vehicle' ? VEHICLE_CONFIG
    : variant === 'driver' ? DRIVER_CONFIG
    : variant === 'modality' ? MODALITY_CONFIG
    : variant === 'invoice' ? INVOICE_CONFIG
    : RESERVATION_CONFIG

  const cfg = map[status] ?? { label: status, className: 'bg-gray-100 text-gray-600' }

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${cfg.className}`}>
      {cfg.label}
    </span>
  )
}
