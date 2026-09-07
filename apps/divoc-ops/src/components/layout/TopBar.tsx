import type { ReactNode } from 'react'
import GlobalSearch from './GlobalSearch'
import { NotificationBell } from './NotificationCenter'

interface Props {
  title: string
  subtitle?: string
  children?: ReactNode
  compact?: boolean
}

export default function TopBar({ title, subtitle, children, compact = false }: Props) {
  return (
    <header className={`sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-slate-200 bg-white/95 backdrop-blur-sm ${compact ? 'min-h-[70px] px-6 py-3' : 'px-8 py-4'}`}>
      <div className="shrink-0">
        <h1 className={`${compact ? 'font-sans text-xl font-bold tracking-tight' : 'font-display text-xl font-semibold'} text-divoc-ink`}>{title}</h1>
        {subtitle && <p className="text-xs text-content-secondary mt-0.5">{subtitle}</p>}
      </div>
      <div className="flex flex-1 justify-end items-center gap-3">
        <div className="hidden w-full max-w-sm sm:block">
          <GlobalSearch />
        </div>
        {children}
        <NotificationBell />
      </div>
    </header>
  )
}
