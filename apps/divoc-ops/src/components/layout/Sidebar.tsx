import { NavLink, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, CalendarCheck, Radio, Car, Users, Building2, Receipt,
  LogOut, Plus, BarChart2,
} from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { fmt } from '@/lib/format'

const NAV = [
  { to: '/',              label: 'Dashboard',      icon: LayoutDashboard },
  { to: '/reservaciones', label: 'Reservaciones',  icon: CalendarCheck },
  { to: '/operaciones',   label: 'Operaciones',    icon: Radio, live: true },
  { to: '/flotilla',      label: 'Flotilla',       icon: Car },
  { to: '/choferes',      label: 'Choferes',       icon: Users },
  { to: '/clientes',      label: 'Clientes',       icon: Building2 },
  { to: '/facturacion',   label: 'Facturación',    icon: Receipt },
  { to: '/reportes',      label: 'Reportes',       icon: BarChart2 },
]

export default function Sidebar() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  async function handleLogout() {
    await logout()
    navigate('/login')
  }

  return (
    <aside className="w-64 shrink-0 h-screen sticky top-0 bg-divoc-navy flex flex-col overflow-hidden">
      {/* Logo */}
      <div className="px-6 py-6 border-b border-white/10">
        <p className="font-display text-xl font-bold text-white tracking-wide">DIVOC</p>
        <p className="text-xs text-white/40 mt-0.5">Panel Operativo</p>
      </div>

      {/* Nueva reservación */}
      <div className="px-4 mt-5">
        <button
          onClick={() => navigate('/reservaciones')}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl
                     bg-gradient-to-r from-divoc-gold to-divoc-gold-2 text-divoc-navy font-semibold
                     text-sm hover:opacity-90 transition shadow-gold"
        >
          <Plus className="w-4 h-4" />
          Nueva Reservación
        </button>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-4 mt-5 space-y-1 overflow-y-auto">
        {NAV.map(({ to, label, icon: Icon, live }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition
               ${isActive
                ? 'bg-white/10 text-divoc-gold'
                : 'text-white/60 hover:bg-white/5 hover:text-white'}`
            }
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span className="flex-1">{label}</span>
            {live && (
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            )}
          </NavLink>
        ))}
      </nav>

      {/* User */}
      {user && (
        <div className="px-4 pb-5 pt-4 border-t border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-divoc-gold flex items-center justify-center text-divoc-navy text-xs font-bold shrink-0">
              {fmt.initials(user.name)}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-white text-sm font-medium truncate">{user.name}</p>
              <p className="text-white/40 text-xs capitalize">{user.role}</p>
            </div>
            <button
              onClick={handleLogout}
              title="Cerrar sesión"
              className="text-white/30 hover:text-white/70 transition"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </aside>
  )
}
