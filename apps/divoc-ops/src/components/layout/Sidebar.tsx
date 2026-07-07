import { NavLink, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, CalendarCheck, Radio, Car, Users, Building2, Receipt,
  LogOut, Plus, BarChart2, Wrench, UserRound, ShieldCheck, Gauge,
} from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { fmt } from '@/lib/format'

const NAV = [
  { to: '/',              label: 'Dashboard',      icon: LayoutDashboard },
  { to: '/centro-control', label: 'Centro de Control', icon: Gauge },
  { to: '/reservaciones', label: 'Reservaciones',  icon: CalendarCheck },
  { to: '/operaciones',   label: 'Operaciones',    icon: Radio, live: true },
  { to: '/flotilla',      label: 'Flotilla',       icon: Car },
  { to: '/divoc-patrimonial', label: 'Patrimonial', icon: Wrench },
  { to: '/choferes',      label: 'Choferes',       icon: Users },
  { to: '/clientes',      label: 'Clientes',       icon: Building2 },
  { to: '/pasajeros',     label: 'Pasajeros',      icon: UserRound },
  { to: '/facturacion',   label: 'Facturación',    icon: Receipt },
  { to: '/reportes',      label: 'Reportes',       icon: BarChart2 },
  { to: '/auditoria',     label: 'Auditoría',      icon: ShieldCheck, adminOnly: true },
]

export default function Sidebar() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  async function handleLogout() {
    await logout()
    navigate('/login')
  }

  return (
    <aside className="w-64 shrink-0 h-screen sticky top-0 bg-white border-r border-slate-200 flex flex-col overflow-hidden">

      {/* Logo */}
      <div className="px-6 py-6 border-b border-slate-100">
        <p className="font-display text-xl font-bold text-divoc-navy tracking-wide">DIVOC</p>
        <p className="text-xs text-slate-400 mt-0.5 font-normal">Panel Operativo</p>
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
      <nav className="flex-1 px-3 mt-5 space-y-0.5 overflow-y-auto">
        {NAV.filter(item => !item.adminOnly || user?.role === 'admin').map(({ to, label, icon: Icon, live }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 text-sm font-medium transition-all rounded-lg
               ${isActive
                ? 'border-l-2 border-divoc-gold bg-slate-50 text-divoc-navy pl-[10px]'
                : 'text-slate-500 hover:text-divoc-navy hover:bg-slate-50 border-l-2 border-transparent'}`
            }
          >
            {({ isActive }) => (
              <>
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-divoc-gold' : 'text-slate-400'}`} />
                <span className="flex-1">{label}</span>
                {live && (
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {/* User */}
      {user && (
        <div className="px-4 pb-5 pt-4 border-t border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-divoc-gold flex items-center justify-center text-divoc-navy text-xs font-bold shrink-0">
              {fmt.initials(user.name)}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-divoc-navy text-sm font-semibold truncate">{user.name}</p>
              <p className="text-slate-400 text-xs capitalize">{user.role}</p>
            </div>
            <button
              onClick={handleLogout}
              title="Cerrar sesión"
              className="text-slate-300 hover:text-slate-600 transition"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </aside>
  )
}
