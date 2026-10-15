interface StatusConfig { label: string; className: string }

const RESERVATION_CONFIG: Record<string, StatusConfig> = {
  manual_completed: { label: 'Realizado – regularización manual', className: 'bg-emerald-100 text-emerald-800' },
  pending:     { label: 'Pendiente',   className: 'bg-amber-100 text-amber-800' },
  confirmed:   { label: 'Confirmada',  className: 'bg-blue-100 text-blue-800' },
  assigned:    { label: 'Asignada',    className: 'bg-indigo-100 text-indigo-800' },
  in_progress: { label: 'En curso',    className: 'bg-emerald-100 text-emerald-800' },
  completed:   { label: 'Completada',  className: 'bg-slate-100 text-slate-600' },
  cancelled:   { label: 'Cancelada',   className: 'bg-red-100 text-red-700' },
  no_show:     { label: 'No se presentó', className: 'bg-orange-100 text-orange-700' },
  merged:      { label: 'Fusionado', className: 'bg-violet-100 text-violet-700' },
}

const VEHICLE_CONFIG: Record<string, StatusConfig> = {
  available:   { label: 'Disponible',  className: 'bg-emerald-100 text-emerald-800' },
  in_service:  { label: 'En servicio', className: 'bg-blue-100 text-blue-800' },
  maintenance: { label: 'Mantenimiento', className: 'bg-amber-100 text-amber-800' },
  cleaning:    { label: 'Limpieza',    className: 'bg-cyan-100 text-cyan-800' },
  incident:    { label: 'Incidencia',  className: 'bg-red-100 text-red-700' },
  inactive:    { label: 'Inactivo',    className: 'bg-slate-100 text-slate-600' },
}

const DRIVER_CONFIG: Record<string, StatusConfig> = {
  available: { label: 'Disponible', className: 'bg-emerald-100 text-emerald-800' },
  busy:      { label: 'En servicio', className: 'bg-blue-100 text-blue-800' },
  off_duty:  { label: 'Fuera de turno', className: 'bg-slate-100 text-slate-600' },
  vacation:  { label: 'Vacaciones',  className: 'bg-purple-100 text-purple-700' },
  inactive:  { label: 'Inactivo',    className: 'bg-slate-100 text-slate-600' },
}

const MODALITY_CONFIG: Record<string, StatusConfig> = {
  commission: { label: 'Comisión', className: 'bg-divoc-sand text-divoc-navy-3 border border-divoc-gold/30' },
  salary:     { label: 'Sueldo fijo', className: 'bg-blue-50 text-blue-800' },
  mixed:      { label: 'Mixto', className: 'bg-purple-50 text-purple-700' },
}

const INVOICE_CONFIG: Record<string, StatusConfig> = {
  draft:     { label: 'Borrador', className: 'bg-slate-100 text-slate-600' },
  emitted:   { label: 'Emitida', className: 'bg-blue-100 text-blue-800' },
  paid:      { label: 'Pagada', className: 'bg-emerald-100 text-emerald-800' },
  overdue:   { label: 'Vencida', className: 'bg-red-100 text-red-700' },
  cancelled: { label: 'Cancelada', className: 'bg-slate-100 text-slate-600' },
}

function labelsOf(config: Record<string, StatusConfig>): Record<string, string> {
  return Object.fromEntries(Object.entries(config).map(([key, cfg]) => [key, cfg.label]))
}

function classesOf(config: Record<string, StatusConfig>): Record<string, string> {
  return Object.fromEntries(Object.entries(config).map(([key, cfg]) => [key, cfg.className]))
}

/** Reuse these in selects / filters so option labels never drift from the badges. */
export const RESERVATION_STATUS_LABELS = labelsOf(RESERVATION_CONFIG)
export const VEHICLE_STATUS_LABELS = labelsOf(VEHICLE_CONFIG)
export const DRIVER_STATUS_LABELS = labelsOf(DRIVER_CONFIG)
/** For interactive status pickers that need the badge palette on a button. */
export const DRIVER_STATUS_CLASSES = classesOf(DRIVER_CONFIG)

type Variant = 'reservation' | 'vehicle' | 'driver' | 'modality' | 'invoice'
type Size = 'md' | 'sm'

const SIZE_CLASSES: Record<Size, string> = {
  md: 'px-2.5 py-0.5 text-xs',
  sm: 'px-2 py-0.5 text-ops-caption',
}

interface Props { status: string; variant?: Variant; size?: Size }

/**
 * Single source of truth for status colours and labels across the app.
 * Pairs are 100/800 (or 100/700) on the Tailwind scale so every combination
 * clears the 4.5:1 AA threshold for small text.
 */
export default function StatusBadge({ status, variant = 'reservation', size = 'md' }: Props) {
  const map = variant === 'vehicle' ? VEHICLE_CONFIG
    : variant === 'driver' ? DRIVER_CONFIG
    : variant === 'modality' ? MODALITY_CONFIG
    : variant === 'invoice' ? INVOICE_CONFIG
    : RESERVATION_CONFIG

  const cfg = map[status] ?? { label: status, className: 'bg-slate-100 text-slate-600' }

  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full font-medium ${SIZE_CLASSES[size]} ${cfg.className}`}>
      {cfg.label}
    </span>
  )
}
