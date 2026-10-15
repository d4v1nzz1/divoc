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
    <header className={`sticky top-0 z-20 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-white/70 bg-[#d9e9f2]/95 backdrop-blur-md ${compact ? 'min-h-[76px] px-4 py-3 sm:px-6' : 'px-4 py-5 sm:px-8'}`}>
      <div className="min-w-0">
        <h1 className={`${compact ? 'text-ops-section' : 'text-ops-page'} text-divoc-ink`}>{title}</h1>
        {subtitle && <p className="text-ops-caption text-content-secondary mt-0.5">{subtitle}</p>}
      </div>
      <div className="flex shrink-0 items-center justify-end gap-3 sm:flex-1">
        <div className="hidden w-full max-w-sm sm:block">
          <GlobalSearch />
        </div>
        {children}
        <NotificationBell />
      </div>
    </header>
  )
}
