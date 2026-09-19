import { NavLink, useLocation } from 'react-router-dom'
import { CalendarDays, Clock, User } from 'lucide-react'

const TABS = [
  { to: '/',         label: 'Hoy',      Icon: Clock },
  { to: '/proximos', label: 'Próximos', Icon: CalendarDays },
  { to: '/perfil',   label: 'Perfil',   Icon: User },
]

export default function BottomNav({ pendingCount = 0 }: { pendingCount?: number }) {
  const { pathname } = useLocation()
  return (
    <nav className="driver-bottom-nav" aria-label="Navegación principal">
      <div className="mx-auto flex max-w-xl">
        {TABS.map(({ to, label, Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) => `driver-tab ${isActive || (to === '/' && pathname.startsWith('/viaje/')) ? 'is-active' : ''}`}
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
