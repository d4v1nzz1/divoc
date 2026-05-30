import { NavLink } from 'react-router-dom'
import { CalendarDays, Clock, User } from 'lucide-react'

const TABS = [
  { to: '/',         label: 'Hoy',      Icon: Clock },
  { to: '/proximos', label: 'Próximos', Icon: CalendarDays },
  { to: '/perfil',   label: 'Perfil',   Icon: User },
]

export default function BottomNav() {
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 bg-divoc-surface border-t border-white/8 pb-safe">
      <div className="max-w-md mx-auto flex">
        {TABS.map(({ to, label, Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex-1 flex flex-col items-center gap-1 py-3 text-xs font-medium transition
               ${isActive ? 'text-divoc-gold' : 'text-white/30 hover:text-white/60'}`
            }
          >
            {({ isActive }) => (
              <>
                <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.5]' : ''}`} />
                <span>{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
