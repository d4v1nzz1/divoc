import { X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'

export interface DrawerTab {
  key: string
  label: string
}

interface DrawerProps {
  title: string
  subtitle?: string
  onClose: () => void
  tabs?: DrawerTab[]
  activeTab?: string
  onTabChange?: (key: string) => void
  width?: 'md' | 'lg' | 'xl'
  children: ReactNode
  suspended?: boolean
}

export default function Drawer({
  title, subtitle, onClose, tabs, activeTab, onTabChange, width = 'lg', children, suspended = false,
}: DrawerProps) {
  const widths = { md: 'max-w-md', lg: 'max-w-xl', xl: 'max-w-3xl' }
  // Mounts translated off-screen, then slides in on the next frame — same
  // "slide-in" intent the documented modal pattern already calls for, just
  // applied to a side panel instead of a centered popup.
  const [entered, setEntered] = useState(false)
  useEffect(() => {
    const raf = requestAnimationFrame(() => setEntered(true))
    return () => cancelAnimationFrame(raf)
  }, [])

  useEffect(() => {
    if (suspended) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !document.querySelector('[role="dialog"][aria-modal="true"]')) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, suspended])

  return (
    <div style={suspended ? { display: 'none' } : undefined} aria-hidden={suspended || undefined} className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div
        className={`absolute inset-y-0 right-0 w-full ${widths[width]} bg-white shadow-2xl flex flex-col transition-transform duration-300 ease-out ${
          entered ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 shrink-0">
          <div className="min-w-0">
            <h2 className="text-ops-panel text-divoc-ink truncate">{title}</h2>
            {subtitle && <p className="text-ops-caption text-content-secondary mt-0.5">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="text-content-secondary hover:text-divoc-ink transition p-1 rounded-lg hover:bg-slate-100 shrink-0 ml-3">
            <X className="w-5 h-5" />
          </button>
        </div>

        {tabs && tabs.length > 0 && (
          <div className="flex border-b border-slate-200 bg-white shrink-0 overflow-x-auto">
            {tabs.map(tab => (
              <button
                key={tab.key}
                onClick={() => onTabChange?.(tab.key)}
                className={`px-4 py-2.5 text-xs font-semibold whitespace-nowrap transition border-b-2 -mb-px ${
                  activeTab === tab.key
                    /* Gold stays as the underline (non-text accent); the label uses the
                       gold-flavoured text token — 5.60:1 on white vs 2.25:1 for raw gold. */
                    ? 'border-divoc-gold text-content-accent'
                    : 'border-transparent text-content-secondary hover:text-slate-600'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}

        <div className="overflow-y-auto p-6 flex-1">{children}</div>
      </div>
    </div>
  )
}
