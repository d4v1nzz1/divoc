import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { LayoutDashboard, Car, FileText, PlusCircle, Users, Building2, LogOut, Menu, X, Radio, WifiOff } from 'lucide-react'
import { useState } from 'react'
import { useClientConnectionState } from '@/contexts/RealtimeContext'

const NAV = [
  { to: '/',           label: 'Inicio',            Icon: LayoutDashboard, end: true },
  { to: '/servicios',  label: 'Mis servicios',      Icon: Car },
  { to: '/cuenta',     label: 'Estado de cuenta',   Icon: FileText },
  { to: '/solicitar',  label: 'Solicitar servicio', Icon: PlusCircle },
  { to: '/pasajeros',  label: 'Pasajeros',          Icon: Users },
  { to: '/empresa',    label: 'Mi empresa',         Icon: Building2 },
]

export default function AppShell() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)
  const connection = useClientConnectionState()
  const ConnectionIcon = connection === 'connected' ? Radio : WifiOff

  async function handleLogout() { await logout(); navigate('/login', { replace: true }) }

  const NavItems = () => (
    <>
      {NAV.map(({ to, label, Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          onClick={() => setMobileOpen(false)}
          className={({ isActive }) =>
            `flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition
             ${isActive
               ? 'bg-divoc-navy text-white'
               : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
             }`
          }
        >
          <Icon className="w-4 h-4 shrink-0" />
          {label}
        </NavLink>
      ))}
    </>
  )

  return (
    <div className="min-h-screen bg-gray-50 flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex w-64 bg-white border-r border-gray-100 flex-col">
        <div className="px-6 py-6 border-b border-gray-100">
          <h1><img src="/divoc-wordmark.svg" alt="DIVOC" width={347} height={88} className="mb-2 h-auto w-32" /></h1>
          <p className="text-content-secondary text-xs mt-0.5">Portal Corporativo</p>
          <div className="mt-2 flex items-center gap-1.5 text-xs text-content-secondary">
            <ConnectionIcon className="h-3.5 w-3.5" />
            {connection === 'connected' ? 'En vivo' : connection === 'reconnecting' ? 'Reconectando' : 'Sin conexión'}
          </div>
        </div>
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          <NavItems />
        </nav>
        <div className="px-3 py-4 border-t border-gray-100">
          <div className="px-4 py-2 mb-2">
            <p className="text-sm font-medium text-gray-900 truncate">{user?.name}</p>
            <p className="text-xs text-content-secondary truncate">{user?.email}</p>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm text-gray-500 hover:bg-red-50 hover:text-red-600 transition"
          >
            <LogOut className="w-4 h-4" />
            Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMobileOpen(false)} />
          <aside id="divoc-mobile-nav" className="absolute left-0 top-0 bottom-0 w-72 max-w-[85%] bg-white flex flex-col">
            <div className="px-6 py-6 flex items-center justify-between border-b border-gray-100">
              <h1><img src="/divoc-wordmark.svg" alt="DIVOC" width={347} height={88} className="h-auto w-32" /></h1>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Cerrar el menú de navegación"
                className="-mr-2.5 grid h-11 w-11 place-items-center rounded-xl text-gray-500 transition hover:bg-gray-100 hover:text-divoc-navy"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto"><NavItems /></nav>
            <div className="px-3 py-4 border-t border-gray-100">
              <button onClick={handleLogout} className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm text-gray-500 hover:bg-red-50 hover:text-red-600 transition">
                <LogOut className="w-4 h-4" />Cerrar sesión
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile topbar */}
        <header className="lg:hidden flex items-center justify-between px-4 py-4 bg-white border-b border-gray-100">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Abrir el menú de navegación"
            aria-expanded={mobileOpen}
            aria-controls="divoc-mobile-nav"
            className="-ml-2.5 grid h-11 w-11 place-items-center rounded-xl text-gray-600 transition hover:bg-gray-100 hover:text-divoc-navy"
          >
            <Menu className="w-5 h-5" />
          </button>
          <h1><img src="/divoc-wordmark.svg" alt="DIVOC" width={347} height={88} className="h-auto w-28" /></h1>
          <div className="w-11" />
        </header>
        <main className="flex-1 overflow-y-auto p-6 max-w-5xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
