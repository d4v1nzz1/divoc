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
    <div className="relative flex flex-col gap-3 px-6 py-5 bg-white border-0 overflow-hidden">
      {/* Accent top line */}
      <span className={`absolute top-0 left-0 right-0 h-[3px] ${accentColor}`} />

      {/* Label row */}
      <div className="flex items-center gap-2 mt-1">
        <span className="text-slate-400 shrink-0">{icon}</span>
        <p className="text-xs font-semibold uppercase tracking-widest text-slate-400 leading-none">
          {label}
        </p>
      </div>

      {/* Value */}
      <p className="text-3xl font-bold text-divoc-navy tabular-nums leading-none">{value}</p>

      {/* Sublabel */}
      {sublabel && (
        <p className="text-xs text-slate-400 leading-snug">{sublabel}</p>
      )}
    </div>
  )
}
