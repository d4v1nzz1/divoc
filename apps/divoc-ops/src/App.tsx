import LearningCenter from '@/components/learning/LearningCenter'
import ManualPage from '@/components/learning/ManualPage'
import Cotizaciones from '@/pages/Cotizaciones'
import InvoiceAccounts from '@/pages/InvoiceAccounts'
import RegularizarServicio from '@/pages/RegularizarServicio'
import Comisiones from '@/pages/Comisiones'
import Consolidaciones from '@/pages/Consolidaciones'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { canAccessOpsModule } from '@divoc/shared-types'
import { AuthProvider, useAuth } from '@/contexts/AuthContext'
import AppLayout from '@/components/layout/AppLayout'
import Login from '@/pages/Login'
import Dashboard from '@/pages/Dashboard'
import CentroControl from '@/pages/CentroControl'
import Reservaciones from '@/pages/Reservaciones'
import Solicitudes from '@/pages/Solicitudes'
import NuevaCotizacion from '@/pages/NuevaCotizacion'
import ServicioExtemporaneo from '@/pages/ServicioExtemporaneo'
import Operaciones from '@/pages/Operaciones'
import Flotilla from '@/pages/Flotilla'
import FleetPerformance from '@/pages/FleetPerformance'
import Choferes from '@/pages/Choferes'
import Clientes from '@/pages/Clientes'
import Pasajeros from '@/pages/Pasajeros'
import Facturacion from '@/pages/Facturacion'
import Contabilidad from '@/pages/Contabilidad'
import Reportes from '@/pages/Reportes'
import Patrimonial from '@/pages/Patrimonial'
import Auditoria from '@/pages/Auditoria'

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  const { pathname } = useLocation()
  if (!user) return <Navigate to="/login" replace />
  if (!canAccessOpsModule(user, pathname)) {
    return <Navigate to={canAccessOpsModule(user, '/') ? '/' : '/login'} replace />
  }
  return <>{children}</>
}

function LegacyDesignerRedirect() {
  const { search } = useLocation()
  return <Navigate to={`/cotizaciones/nueva${search}`} replace />
}

function AppRoutes() {
  const { user } = useAuth()
  return (
    <Routes>
      <Route path="/login" element={canAccessOpsModule(user, '/') ? <Navigate to="/" replace /> : <Login />} />
      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/" element={<Dashboard />} />
        <Route path="/centro-de-aprendizaje" element={<LearningCenter />} />
        <Route path="/centro-de-aprendizaje/:slug" element={<ManualPage />} />
        <Route path="/centro-control" element={<CentroControl />} />
        <Route path="/cotizaciones" element={<Cotizaciones />} />
        <Route path="/reservaciones" element={<Reservaciones />} />
        <Route path="/invoice" element={<InvoiceAccounts />} />
        <Route path="/solicitudes" element={<Solicitudes />} />
        <Route path="/reservaciones/consolidaciones" element={<Consolidaciones />} />
        <Route path="/reservaciones/nueva" element={<LegacyDesignerRedirect />} />
        <Route path="/cotizaciones/nueva" element={<NuevaCotizacion />} />
        <Route path="/reservaciones/:id/regularizar" element={<RegularizarServicio />} />
        <Route path="/reportes/comisiones" element={<Comisiones />} />
        <Route path="/reservaciones/extemporaneo" element={<ServicioExtemporaneo />} />
        <Route path="/operaciones" element={<Operaciones />} />
        <Route path="/flotilla" element={<Flotilla />} />
        <Route path="/flotilla/:vehicleId/rendimiento" element={<FleetPerformance />} />
        <Route path="/divoc-patrimonial" element={<Patrimonial />} />
        <Route path="/choferes" element={<Choferes />} />
        <Route path="/clientes" element={<Clientes />} />
        <Route path="/pasajeros" element={<Pasajeros />} />
        <Route path="/facturacion" element={<Facturacion />} />
        <Route path="/contabilidad" element={<Contabilidad />} />
        <Route path="/reportes" element={<Reportes />} />
        <Route path="/auditoria" element={<Auditoria />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  )
}
