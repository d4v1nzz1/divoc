import { useCallback, useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, CalendarCheck, Radio, Car, Users, Building2, Receipt,
  LogOut, Plus, BarChart2, Wrench, UserRound, ShieldCheck, Gauge, Calculator,
  PanelLeftClose, PanelLeftOpen,
  UserRoundCog,
  ClipboardList,
  Hexagon,
} from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { canAccessOpsModule } from '@divoc/shared-types'
import { fmt } from '@/lib/format'
import TalentModal from '@/components/talent/TalentModal'

const STORAGE_KEY = 'divoc_sidebar_collapsed'

function loadCollapsed(): boolean {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored != null) return stored === '1'
    return window.matchMedia('(max-width: 1023px)').matches
  } catch {
    return false
  }
}

const NAV = [
  { to: '/',              label: 'Dashboard',      icon: LayoutDashboard },
  { to: '/centro-control', label: 'Centro de Control', icon: Gauge },
  { to: '/solicitudes',   label: 'Solicitudes',     icon: ClipboardList },
  { to: '/reservaciones', label: 'Reservaciones',  icon: CalendarCheck },
  { to: '/operaciones',   label: 'Operaciones',    icon: Radio, live: true },
  { to: '/flotilla',      label: 'Flotilla',       icon: Car },
  { to: '/divoc-patrimonial', label: 'Patrimonial', icon: Wrench },
  { to: '/choferes',      label: 'Choferes',       icon: Users },
  { to: '/clientes',      label: 'Clientes',       icon: Building2 },
  { to: '/pasajeros',     label: 'Pasajeros',      icon: UserRound },
  { to: '/facturacion',   label: 'Facturación',    icon: Receipt },
  { to: '/contabilidad',  label: 'Contabilidad',   icon: Calculator },
  { to: '/reportes',      label: 'Reportes',       icon: BarChart2 },
  { to: '/auditoria',     label: 'Auditoría',      icon: ShieldCheck, adminOnly: true },
]

export default function Sidebar() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [collapsed, setCollapsed] = useState<boolean>(loadCollapsed)
  const [talentOpen, setTalentOpen] = useState(false)
  const closeTalent = useCallback(() => setTalentOpen(false), [])

  async function handleLogout() {
    await logout()
    navigate('/login')
  }

  function toggleCollapsed() {
    setCollapsed(prev => {
      const next = !prev
      try {
        localStorage.setItem(STORAGE_KEY, next ? '1' : '0')
      } catch {
        // preferencia de UI no crítica
      }
      return next
    })
  }

  return (
    <aside className={`${collapsed ? 'w-[68px]' : 'w-[220px]'} sticky top-0 flex h-screen shrink-0 flex-col overflow-hidden border-r border-slate-200 bg-white transition-[width] duration-200 ease-in-out`}>

      {/* Logo + toggle */}
      <div className={`flex min-h-[70px] items-center border-b border-slate-100 ${collapsed ? 'justify-center px-2' : 'px-4'}`}>
        <button
          onClick={toggleCollapsed}
          title={collapsed ? 'Expandir menú' : 'Colapsar menú'}
          className={`shrink-0 flex h-9 w-9 items-center justify-center rounded-lg text-content-secondary transition hover:bg-slate-50 hover:text-divoc-navy ${collapsed ? '' : 'order-2 ml-auto'}`}
        >
          {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>
        {!collapsed && (
          <div className="order-1 flex min-w-0 items-center gap-2.5">
            <span className="relative flex h-9 w-9 shrink-0 items-center justify-center text-divoc-gold" aria-hidden="true">
              <Hexagon className="h-8 w-8 fill-divoc-gold/15 stroke-[2.5]" />
              <span className="absolute h-2.5 w-2.5 rotate-45 rounded-[2px] border-2 border-divoc-gold" />
            </span>
            <div className="min-w-0">
              <p className="font-display truncate text-xl font-bold tracking-wide text-divoc-navy">DIVOC</p>
              <p className="mt-0.5 truncate text-[11px] font-normal text-content-secondary">Panel Operativo</p>
            </div>
          </div>
        )}
      </div>

      {/* Nueva reservación */}
      <div className={`mt-4 ${collapsed ? 'px-2' : 'px-3'}`}>
        <button
          onClick={() => navigate('/reservaciones/nueva')}
          title="Nueva Reservación"
          className={`flex w-full items-center justify-center gap-2 rounded-xl py-2.5
                     bg-gradient-to-r from-divoc-gold to-divoc-gold-2 text-divoc-navy font-semibold
                     text-sm hover:opacity-90 transition shadow-gold
                     ${collapsed ? 'px-0' : 'px-4'}`}
        >
          <Plus className="w-4 h-4 shrink-0" />
          {!collapsed && 'Nueva Reservación'}
        </button>
      </div>

      {/* Nav */}
      <nav className="mt-3 flex-1 space-y-0.5 overflow-y-auto px-2.5">
        {NAV.filter(item => canAccessOpsModule(user, item.to)).map(({ to, label, icon: Icon, live }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            title={collapsed ? label : undefined}
            className={({ isActive }) =>
              `relative flex items-center gap-3 rounded-lg py-2 text-[13px] font-medium transition-all
               ${collapsed ? 'px-3 justify-center' : 'px-3'}
               ${isActive
                ? 'border-l-2 border-divoc-gold bg-slate-50 text-divoc-navy pl-[10px]'
                : 'text-slate-500 hover:text-divoc-navy hover:bg-slate-50 border-l-2 border-transparent'}`
            }
          >
            {({ isActive }) => (
              <>
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-divoc-gold' : 'text-content-secondary'}`} />
                {!collapsed && <span className="flex-1">{label}</span>}
                {live && !collapsed && (
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                )}
                {live && collapsed && (
                  <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                )}
              </>
            )}
          </NavLink>
        ))}
        {user?.role === 'admin' && (
          <button
            type="button"
            onClick={() => setTalentOpen(true)}
            title={collapsed ? 'Talento' : undefined}
            aria-haspopup="dialog"
            className={`relative flex w-full items-center gap-3 rounded-lg border-l-2 border-transparent py-2.5 text-sm font-medium text-slate-500 transition-all hover:bg-slate-50 hover:text-divoc-navy ${collapsed ? 'justify-center px-3' : 'px-3'}`}
          >
            <UserRoundCog className="h-4 w-4 shrink-0 text-content-secondary" />
            {!collapsed && <span className="flex-1 text-left">Talento</span>}
          </button>
        )}
      </nav>

      {/* User */}
      {user && (
        <div className={`pb-5 pt-4 border-t border-slate-100 ${collapsed ? 'px-2' : 'px-4'}`}>
          <div className={`flex items-center gap-3 ${collapsed ? 'flex-col gap-2' : ''}`}>
            <div
              title={collapsed ? `${user.name} (${user.role})` : undefined}
              className="w-8 h-8 rounded-full bg-divoc-gold flex items-center justify-center text-divoc-navy text-xs font-bold shrink-0"
            >
              {fmt.initials(user.name)}
            </div>
            {!collapsed && (
              <div className="flex-1 min-w-0">
                <p className="text-divoc-navy text-sm font-semibold truncate">{user.name}</p>
                <p className="text-content-secondary text-xs capitalize">{user.role}</p>
              </div>
            )}
            <button
              onClick={handleLogout}
              title="Cerrar sesión"
              className="text-slate-500 hover:text-divoc-navy transition"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
      {user?.role === 'admin' && (
        <TalentModal open={talentOpen} currentUserId={user.id} onClose={closeTalent} />
      )}
    </aside>
  )
}
