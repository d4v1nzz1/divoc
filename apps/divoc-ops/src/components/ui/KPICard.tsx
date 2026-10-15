import type { ReactNode } from 'react'

interface Props {
  icon: ReactNode
  label: string
  value: string | number
  sublabel?: string
  accentColor?: string
}

export default function KPICard({ icon, label, value, sublabel, accentColor = 'bg-divoc-gold' }: Props) {
  return (
    <div className="relative flex h-full min-w-0 flex-col gap-3 px-5 py-5 bg-white border-0 overflow-hidden">
      {/* Accent top line */}
      <span className={`absolute top-0 left-0 right-0 h-[3px] ${accentColor}`} />

      {/* Label row */}
      <div className="flex items-center gap-2 mt-1">
        {/* Decorative: the icon restates the adjacent label, so no contrast minimum applies. */}
        <span className="text-slate-600 shrink-0">{icon}</span>
        <p className="text-ops-label text-content-secondary">
          {label}
        </p>
      </div>

      {/* Value */}
      <p className="text-ops-metric break-words text-ops-blue tabular-nums">{value}</p>

      {/* Sublabel */}
      {sublabel && (
        <p className="text-ops-caption text-content-secondary">{sublabel}</p>
      )}
    </div>
  )
}
