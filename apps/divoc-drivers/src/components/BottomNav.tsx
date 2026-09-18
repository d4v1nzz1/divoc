import { NavLink } from 'react-router-dom'
import { CalendarDays, Clock, User } from 'lucide-react'

const TABS = [
  { to: '/',         label: 'Hoy',      Icon: Clock },
  { to: '/proximos', label: 'Próximos', Icon: CalendarDays },
  { to: '/perfil',   label: 'Perfil',   Icon: User },
]

export default function BottomNav({ pendingCount = 0, light = false }: { pendingCount?: number; light?: boolean }) {
  return (
    <nav className={`fixed bottom-0 left-0 right-0 z-50 border-t pb-safe ${light ? 'border-slate-200 bg-white' : 'border-dark-driver-line bg-divoc-surface'}`}>
      <div className="max-w-md mx-auto flex">
        {TABS.map(({ to, label, Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              // UX-207/UX-221: 12px top+bottom padding + 24px icon + 4px gap +
              // 24px label line-box = 76px tall. Above the 56px floor with room
              // to spare, so the row keeps its stacked icon-over-label shape.
              `relative flex-1 flex min-h-14 flex-col items-center justify-center gap-1 py-3 text-base font-medium transition
               ${light
                 ? isActive ? 'font-bold text-driver-blue' : 'text-slate-600 hover:text-driver-blue'
                 : isActive ? 'text-divoc-gold' : 'text-dark-driver-content-secondary hover:text-white'}`
            }
          >
            {({ isActive }) => (
              <>
                <span className="relative">
                  <Icon className={`w-6 h-6 ${isActive ? 'stroke-[2.5]' : ''}`} />
                  {to === '/proximos' && pendingCount > 0 && (
                    <span className="absolute -right-2 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-sm font-bold tabular-nums text-white">
                      {pendingCount}
                    </span>
                  )}
                </span>
                <span>{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
