import { useEffect, useRef, useState } from 'react'
import {
  NavLink,
  Link,
  Outlet,
  useLocation,
  useNavigate,
} from 'react-router-dom'
import {
  CalendarDays,
  FileText,
  Plus,
  Users,
  Building2,
  LogOut,
  Menu,
  X,
  ArrowRight,
  LayoutDashboard,
} from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { useClientConnectionState } from '@/contexts/RealtimeContext'

const NAV = [
  { to: '/', label: 'Inicio', Icon: LayoutDashboard, end: true },
  { to: '/servicios', label: 'Mis servicios', Icon: CalendarDays },
  { to: '/cuenta', label: 'Estado de cuenta', Icon: FileText },
  { to: '/pasajeros', label: 'Pasajeros', Icon: Users },
  { to: '/empresa', label: 'Mi empresa', Icon: Building2 },
]
export default function AppShell() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const connection = useClientConnectionState()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [logoutError, setLogoutError] = useState(false)
  const drawer = useRef<HTMLElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    setMobileOpen(false)
  }, [location.pathname])
  useEffect(() => {
    if (!mobileOpen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const focusable = () =>
      Array.from(
        drawer.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled])',
        ) ?? [],
      )
    focusable()[0]?.focus()
    function keydown(event: KeyboardEvent) {
      if (event.key === 'Escape') setMobileOpen(false)
      if (event.key !== 'Tab') return
      const nodes = focusable(),
        first = nodes[0],
        last = nodes.at(-1)
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last?.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first?.focus()
      }
    }
    document.addEventListener('keydown', keydown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', keydown)
      toggle.current?.focus()
    }
  }, [mobileOpen])
  async function handleLogout() {
    try {
      await logout()
      navigate('/login', { replace: true })
    } catch {
      setLogoutError(true)
    }
  }
  const links = (
    <nav aria-label="Navegación principal" className="space-y-1">
      {NAV.map(({ to, label, Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          onClick={() => setMobileOpen(false)}
          className={({ isActive }) =>
            `flex min-h-11 items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition ${isActive ? 'bg-divoc-navy text-white' : 'text-content-secondary hover:bg-surface-raised hover:text-content'}`
          }
        >
          <Icon size={18} />
          {label}
        </NavLink>
      ))}
    </nav>
  )
  const brand = (
    <Link to="/" aria-label="DIVOC · Inicio">
      <img
        src="/divoc-wordmark.svg"
        alt="DIVOC"
        width={347}
        height={88}
        className="h-auto w-28"
      />
    </Link>
  )
  return (
    <div className="min-h-screen bg-surface-raised">
      <a
        href="#portal-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-xl focus:bg-white focus:p-4"
      >
        Ir al contenido
      </a>
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-60 flex-col border-r border-line bg-white lg:flex">
        <div className="px-7 pb-8 pt-9">
          {brand}
          <p className="portal-eyebrow mt-4">PORTAL CORPORATIVO</p>
        </div>
        <div className="px-4">
          <Link to="/solicitar" className="portal-primary mb-7 w-full">
            <Plus size={17} />
            Solicitar servicio
          </Link>
          {links}
        </div>
        <div className="mx-7 mt-auto border-t border-line py-6">
          <p className="text-sm font-semibold">{user?.name}</p>
          <p className="mt-1 break-all text-xs text-content-secondary">
            {user?.email}
          </p>
          <button
            onClick={handleLogout}
            className="mt-4 flex min-h-11 items-center gap-2 text-xs text-content-secondary"
          >
            <LogOut size={15} />
            Cerrar sesión
          </button>
          {logoutError && (
            <p role="alert" className="text-xs text-red-700">
              Intente cerrar sesión nuevamente.
            </p>
          )}
        </div>
      </aside>
      <div className="lg:pl-60">
        <header className="flex min-h-20 items-center justify-between gap-4 border-b border-line bg-white px-5 sm:px-8">
          <div className="flex items-center gap-3">
            <button
              ref={toggle}
              onClick={() => setMobileOpen(true)}
              className="grid h-11 w-11 place-items-center rounded-xl lg:hidden"
              aria-label="Abrir menú"
              aria-expanded={mobileOpen}
              aria-controls="portal-menu"
            >
              <Menu size={21} />
            </button>
            <div className="lg:hidden">{brand}</div>
            <p className="hidden text-sm font-medium lg:block">
              Su movilidad, con DIVOC.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-content-secondary">
            <span
              className={`h-1.5 w-1.5 rounded-full ${connection === 'connected' ? 'bg-green-600' : 'bg-amber-600'}`}
            />
            {connection === 'connected'
              ? 'Actualización en vivo'
              : connection === 'reconnecting'
                ? 'Reconectando'
                : 'Sin conexión en vivo'}
          </div>
        </header>
        <main
          id="portal-main"
          tabIndex={-1}
          className="mx-auto max-w-6xl px-5 py-7 pb-28 sm:px-8 sm:py-9 lg:pb-10"
        >
          <Outlet />
        </main>
        <footer className="hidden border-t border-line px-8 py-5 text-xs text-content-secondary lg:flex lg:justify-between">
          <span>DIVOC · Transporte ejecutivo</span>
          <span>Portal corporativo</span>
        </footer>
      </div>
      <nav
        aria-label="Accesos móviles"
        className="fixed inset-x-0 bottom-0 z-30 flex justify-around border-t border-line bg-white px-2 pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {[
          { to: '/', label: 'Inicio', Icon: LayoutDashboard, end: true },
          { to: '/servicios', label: 'Servicios', Icon: CalendarDays },
          { to: '/solicitar', label: 'Solicitar', Icon: Plus },
          { to: '/cuenta', label: 'Cuenta', Icon: FileText },
        ].map(({ to, label, Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex min-h-16 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium ${isActive ? 'text-divoc-navy' : 'text-content-secondary'}`
            }
          >
            <Icon size={20} />
            {label}
          </NavLink>
        ))}
      </nav>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-divoc-navy/40"
            onClick={() => setMobileOpen(false)}
          />
          <aside
            ref={drawer}
            id="portal-menu"
            role="dialog"
            aria-modal="true"
            aria-label="Menú del portal"
            className="absolute inset-y-0 left-0 flex w-80 max-w-[90%] flex-col overflow-y-auto bg-white p-5"
          >
            <div className="mb-8 flex items-center justify-between">
              {brand}
              <button
                className="grid h-11 w-11 place-items-center"
                onClick={() => setMobileOpen(false)}
                aria-label="Cerrar menú"
              >
                <X size={21} />
              </button>
            </div>
            <Link to="/solicitar" className="portal-primary mb-5">
              Solicitar servicio
              <ArrowRight size={16} />
            </Link>
            {links}
            <div className="mt-auto border-t border-line pt-5">
              <p className="text-sm font-semibold">{user?.name}</p>
              <button
                className="portal-secondary mt-4 w-full"
                onClick={handleLogout}
              >
                <LogOut size={16} />
                Cerrar sesión
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  )
}
