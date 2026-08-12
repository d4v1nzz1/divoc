import type { ReactNode } from 'react'
import GlobalSearch from './GlobalSearch'
import { NotificationBell } from './NotificationCenter'

interface Props {
  title: string
  subtitle?: string
  children?: ReactNode
}

export default function TopBar({ title, subtitle, children }: Props) {
  return (
    <header className="sticky top-0 z-20 bg-white/90 backdrop-blur-sm border-b border-slate-200 px-8 py-4 flex items-center justify-between gap-4">
      <div className="shrink-0">
        <h1 className="font-display text-xl font-semibold text-divoc-ink">{title}</h1>
        {subtitle && <p className="text-xs text-content-secondary mt-0.5">{subtitle}</p>}
      </div>
      <div className="flex flex-1 justify-end items-center gap-3">
        <GlobalSearch />
        {children}
        <NotificationBell />
      </div>
    </header>
  )
}
