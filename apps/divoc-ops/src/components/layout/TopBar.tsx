import { Bell } from 'lucide-react'
import type { ReactNode } from 'react'

interface Props {
  title: string
  subtitle?: string
  children?: ReactNode
}

export default function TopBar({ title, subtitle, children }: Props) {
  return (
    <header className="sticky top-0 z-20 bg-divoc-sand/90 backdrop-blur-sm border-b border-black/5 px-8 py-4 flex items-center justify-between gap-4">
      <div>
        <h1 className="font-display text-xl font-semibold text-divoc-ink">{title}</h1>
        {subtitle && <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>}
      </div>
      <div className="flex items-center gap-3">
        {children}
        <button className="relative w-9 h-9 flex items-center justify-center rounded-xl hover:bg-black/5 transition text-slate-400 hover:text-divoc-ink">
          <Bell className="w-4 h-4" />
          <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-divoc-gold" />
        </button>
      </div>
    </header>
  )
}
