import { FileText } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, CalendarCheck, Radio, Car, Users, Building2, Receipt,
  LogOut, Plus, BarChart2, Wrench, UserRound, ShieldCheck, Gauge, Calculator,
  PanelLeftClose, PanelLeftOpen,
  UserRoundCog,
  ClipboardList,
  BookOpen,
  ChevronDown,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { canAccessOpsModule } from '@divoc/shared-types'
import { fmt } from '@/lib/format'
import TalentModal from '@/components/talent/TalentModal'
import { api } from '@/lib/api'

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

type NavGroup = 'operations' | 'resources' | 'administration'
type NavItem = { to: string; label: string; icon: LucideIcon; group?: NavGroup; live?: boolean }

const NAV: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/centro-control', label: 'Centro de Control', icon: Gauge },
  { to: '/solicitudes', label: 'Solicitudes', icon: ClipboardList, group: 'operations' },
  { to: '/cotizaciones', label: 'Cotizaciones', icon: FileText, group: 'operations' },
  { to: '/reservaciones', label: 'Reservaciones', icon: CalendarCheck, group: 'operations' },
  { to: '/operaciones', label: 'Operaciones', icon: Radio, group: 'operations', live: true },
  { to: '/pasajeros', label: 'Pasajeros', icon: UserRound, group: 'operations' },
  { to: '/flotilla', label: 'Flotilla', icon: Car, group: 'resources' },
  { to: '/divoc-patrimonial', label: 'Patrimonial', icon: Wrench, group: 'resources' },
  { to: '/choferes', label: 'Choferes', icon: Users, group: 'resources' },
  { to: '/clientes', label: 'Clientes', icon: Building2, group: 'resources' },
  { to: '/invoice', label: 'Invoice', icon: Receipt, group: 'administration' },
  { to: '/facturacion', label: 'Facturación', icon: Receipt, group: 'administration' },
  { to: '/contabilidad', label: 'Contabilidad', icon: Calculator, group: 'administration' },
  { to: '/reportes', label: 'Reportes', icon: BarChart2, group: 'administration' },
  { to: '/auditoria', label: 'Auditoría', icon: ShieldCheck, group: 'administration' },
]

const NAV_GROUPS: { id: NavGroup; label: string; icon: LucideIcon }[] = [
  { id: 'operations', label: 'Operación', icon: Radio },
  { id: 'resources', label: 'Recursos', icon: Car },
  { id: 'administration', label: 'Administración', icon: Receipt },
]

function groupForPath(pathname: string): NavGroup | undefined {
  return NAV.find(item => item.group && (pathname === item.to || pathname.startsWith(`${item.to}/`)))?.group
}

export default function Sidebar() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [collapsed, setCollapsed] = useState<boolean>(loadCollapsed)
  const [openGroup, setOpenGroup] = useState<NavGroup | null>(() => groupForPath(location.pathname) ?? 'operations')
  const [talentOpen, setTalentOpen] = useState(false)
  const [talentInitialRole, setTalentInitialRole] = useState<'ops' | 'driver'>('ops')
  useEffect(() => {
    const openDriverTalent = () => {
      if (user?.role === 'admin') { setTalentInitialRole('driver'); setTalentOpen(true) }
    }
    window.addEventListener('talent:create-driver', openDriverTalent)
    return () => window.removeEventListener('talent:create-driver', openDriverTalent)
  }, [user?.role])
  const closeTalent = useCallback(() => setTalentOpen(false), [])
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null)
  const { data: profile, refetch: refreshProfile } = useQuery({
    queryKey: ['session-profile', user?.id],
    queryFn: () => api.auth.me(),
    enabled: Boolean(user),
    refetchOnWindowFocus: 'always',
    refetchOnReconnect: 'always',
    refetchInterval: 60_000,
  })
  const photo = profile?.user?.id === user?.id ? profile?.user?.profilePhoto : null
  const photoKey = `${user?.id}:${photo}`

  useEffect(() => {
    const refresh = () => { void refreshProfile() }
    window.addEventListener('talent:updated', refresh)
    return () => window.removeEventListener('talent:updated', refresh)
  }, [refreshProfile])

  useEffect(() => {
    const group = groupForPath(location.pathname)
    if (group) setOpenGroup(group)
  }, [location.pathname])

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

  function renderNavLink(item: NavItem, grouped = false) {
    const Icon = item.icon
    return (
      <NavLink
        key={item.to}
        to={item.to}
        end={item.to === '/'}
        title={collapsed ? item.label : undefined}
        className={({ isActive }) =>
          `relative flex items-center gap-3 rounded-lg border-l-2 py-2 text-ops-nav transition-colors
           ${collapsed ? 'justify-center px-3' : grouped ? 'pl-6 pr-2' : 'px-3'}
           ${isActive
             ? 'border-ops-blue bg-blue-50 font-bold text-divoc-navy'
             : 'border-transparent text-slate-600 hover:bg-slate-50 hover:text-divoc-navy'}`
        }
      >
        {({ isActive }) => (
          <>
            <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-ops-blue' : 'text-content-secondary'}`} />
            {!collapsed && <span className="min-w-0 flex-1 truncate">{item.label}</span>}
            {item.live && <span className={`h-2 w-2 shrink-0 rounded-full bg-emerald-400 ${collapsed ? 'absolute right-1.5 top-1.5 h-1.5 w-1.5' : ''}`} />}
          </>
        )}
      </NavLink>
    )
  }

  return (
    <aside className={`ops-sidebar ${collapsed ? 'w-[68px]' : 'w-[244px]'} sticky top-0 flex h-screen shrink-0 flex-col overflow-hidden border-r border-slate-200 bg-white transition-[width] duration-200 ease-in-out`}>

      {/* Logo + toggle */}
      <div className={`flex min-h-[70px] items-center border-b border-slate-100 ${collapsed ? 'flex-col gap-1 px-2 py-3' : 'px-4'}`}>
        {collapsed && <img src="/divoc-icon.svg" alt="DIVOC" width={88} height={88} className="h-9 w-9 shrink-0" />}
        <button
          onClick={toggleCollapsed}
          title={collapsed ? 'Expandir menú' : 'Colapsar menú'}
          className={`shrink-0 flex h-9 w-9 items-center justify-center rounded-lg text-content-secondary transition hover:bg-slate-50 hover:text-divoc-navy ${collapsed ? '' : 'order-2 ml-auto'}`}
        >
          {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>
        {!collapsed && (
          <div className="order-1 min-w-0">
            <img src="/divoc-wordmark.svg" alt="DIVOC" width={347} height={88} className="h-auto w-28" />
            <p className="mt-0.5 truncate text-ops-caption font-normal text-content-secondary">Panel Operativo</p>
          </div>
        )}
      </div>

      {/* Nueva reservación */}
      <div className={`mt-4 ${collapsed ? 'px-2' : 'px-3'}`}>
        <button
          onClick={() => navigate('/cotizaciones/nueva')}
          title="Nueva cotización"
          className={`flex w-full items-center justify-center gap-2 rounded-xl py-2.5
                     bg-ops-blue text-white
                     text-ops-control hover:opacity-90 transition shadow-sm
                     ${collapsed ? 'px-0' : 'px-4'}`}
        >
          <Plus className="w-4 h-4 shrink-0" />
          {!collapsed && 'Nueva cotización'}
        </button>
      </div>

      {/* Nav */}
      <nav aria-label="Módulos de DIVOC OPS" className="mt-3 min-h-0 flex-1 space-y-0.5 px-2.5">
        {NAV.filter(item => !item.group && canAccessOpsModule(user, item.to)).map(item => renderNavLink(item))}
        {NAV_GROUPS.map(group => {
          const items = NAV.filter(item => item.group === group.id && canAccessOpsModule(user, item.to))
          const hasTalent = group.id === 'administration' && user?.role === 'admin'
          if (items.length === 0 && !hasTalent) return null
          const expanded = !collapsed && openGroup === group.id
          const containsCurrentPage = groupForPath(location.pathname) === group.id
          const GroupIcon = group.icon
          return (
            <div key={group.id}>
              <button
                type="button"
                onClick={() => {
                  if (collapsed) {
                    setCollapsed(false)
                    try { localStorage.setItem(STORAGE_KEY, '0') } catch { /* preference is optional */ }
                  }
                  setOpenGroup(current => current === group.id && !collapsed ? null : group.id)
                }}
                aria-expanded={expanded}
                aria-controls={`ops-nav-${group.id}`}
                title={collapsed ? group.label : undefined}
                className={`flex w-full items-center gap-3 rounded-lg py-2 text-ops-nav font-semibold transition-colors hover:bg-slate-50 hover:text-divoc-navy ${collapsed ? 'justify-center px-3' : 'px-3'} ${expanded || containsCurrentPage ? 'text-divoc-navy' : 'text-slate-600'}`}
              >
                <GroupIcon className="h-4 w-4 shrink-0 text-content-secondary" />
                {!collapsed && <><span className="flex-1 text-left">{group.label}</span><ChevronDown className={`h-3.5 w-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`} /></>}
              </button>
              <div id={`ops-nav-${group.id}`} hidden={!expanded} className="space-y-0.5">
                {items.map(item => renderNavLink(item, true))}
                {hasTalent && (
                  <button
                    type="button"
                    onClick={() => { setTalentInitialRole('ops'); setTalentOpen(true) }}
                    aria-haspopup="dialog"
                    className="flex w-full items-center gap-3 rounded-lg border-l-2 border-transparent py-2 pl-6 pr-2 text-ops-nav text-slate-600 transition-colors hover:bg-slate-50 hover:text-divoc-navy"
                  >
                    <UserRoundCog className="h-4 w-4 shrink-0 text-content-secondary" />
                    <span>Talento</span>
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </nav>

      <div className="shrink-0 px-2 py-2">
        <NavLink
          to="/centro-de-aprendizaje"
          aria-label="Centro de Aprendizaje"
          title="Centro de Aprendizaje"
          className={({ isActive }) => `flex w-full items-center gap-2 rounded-lg border-l-2 px-3 py-3 text-sm font-bold text-divoc-navy hover:bg-slate-100 ${isActive ? 'border-divoc-gold bg-slate-100' : 'border-transparent bg-slate-50'} ${collapsed ? 'justify-center' : 'text-left'}`}
        >
          <BookOpen aria-hidden="true" className="h-4 w-4 shrink-0" />
          {!collapsed && <span>Centro de Aprendizaje</span>}
        </NavLink>
      </div>

      {/* User */}
      {user && (
        <div className={`pb-5 pt-4 border-t border-slate-100 ${collapsed ? 'px-2' : 'px-4'}`}>
          <div className={`flex items-center gap-3 ${collapsed ? 'flex-col gap-2' : ''}`}>
            <div
              title={collapsed ? `${user.name} (${user.role})` : undefined}
              className="w-8 h-8 overflow-hidden rounded-full bg-divoc-gold flex items-center justify-center text-divoc-navy text-xs font-bold shrink-0"
            >
              {photo && failedPhoto !== photoKey ? (
                <img
                  src={photo}
                  alt={`Foto de perfil de ${user.name}`}
                  width={32}
                  height={32}
                  className="h-full w-full object-cover object-top"
                  onError={() => setFailedPhoto(photoKey)}
                />
              ) : fmt.initials(user.name)}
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
              className="text-slate-600 hover:text-divoc-navy transition"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
      {user?.role === 'admin' && talentOpen && (
        <TalentModal open={talentOpen} currentUserId={user.id} onClose={closeTalent} initialRole={talentInitialRole} />
      )}
    </aside>
  )
}
