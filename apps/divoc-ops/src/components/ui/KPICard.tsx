import type { ReactNode } from 'react'
import { TrendingUp } from 'lucide-react'

interface Props {
  icon: ReactNode
  label: string
  value: string | number
  sublabel?: string
  trend?: string
  accent?: 'navy' | 'gold' | 'light'
}

export default function KPICard({ icon, label, value, sublabel, trend, accent = 'light' }: Props) {
  const wrapperClass =
    accent === 'navy' ? 'bg-divoc-navy text-white shadow-lux'
    : accent === 'gold' ? 'bg-gradient-to-br from-divoc-gold to-divoc-gold-2 text-white shadow-gold'
    : 'bg-white text-divoc-ink shadow-lux'

  const labelClass = accent === 'light' ? 'text-slate-500' : 'text-white/70'
  const sublabelClass = accent === 'light' ? 'text-slate-400' : 'text-white/60'
  const iconClass =
    accent === 'navy' ? 'bg-white/10 text-divoc-gold'
    : accent === 'gold' ? 'bg-white/20 text-white'
    : 'bg-divoc-sand text-divoc-navy'

  return (
    <div className={`rounded-2xl p-6 ${wrapperClass}`}>
      <div className="flex items-start justify-between gap-4">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${iconClass}`}>
          {icon}
        </div>
        {trend && (
          <span className={`flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-full ${accent === 'light' ? 'bg-emerald-50 text-emerald-700' : 'bg-white/20 text-white'}`}>
            <TrendingUp className="w-3 h-3" />
            {trend}
          </span>
        )}
      </div>
      <div className="mt-4">
        <p className={`text-xs font-medium uppercase tracking-wide ${labelClass}`}>{label}</p>
        <p className="mt-1 text-2xl font-bold font-display">{value}</p>
        {sublabel && <p className={`mt-1 text-xs ${sublabelClass}`}>{sublabel}</p>}
      </div>
    </div>
  )
}
