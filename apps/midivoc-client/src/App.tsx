import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from '@/contexts/AuthContext'
import ProtectedRoute from '@/components/ProtectedRoute'
import AppShell from '@/components/AppShell'
import { ClientRealtimeProvider } from '@/contexts/RealtimeContext'
import Login from '@/pages/Login'
import Dashboard from '@/pages/Dashboard'
import MisServicios from '@/pages/MisServicios'
import EstadoCuenta from '@/pages/EstadoCuenta'
import SolicitarServicio from '@/pages/SolicitarServicio'
import Pasajeros from '@/pages/Pasajeros'
import MiEmpresa from '@/pages/MiEmpresa'
import DetalleServicio from '@/pages/DetalleServicio'
import AceptarCotizacion from '@/pages/AceptarCotizacion'
import DetalleSolicitud from '@/pages/DetalleSolicitud'
import { TutorialProvider } from '@/contexts/TutorialContext'

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/aceptar-cotizacion/:token" element={<AceptarCotizacion />} />
          <Route element={<ProtectedRoute><ClientRealtimeProvider><TutorialProvider><AppShell /></TutorialProvider></ClientRealtimeProvider></ProtectedRoute>}>
            <Route index element={<Dashboard />} />
            <Route path="servicios" element={<MisServicios />} />
            <Route path="servicios/:id" element={<DetalleServicio />} />
            <Route path="solicitudes/:id" element={<DetalleSolicitud />} />
            <Route path="cuenta" element={<EstadoCuenta />} />
            <Route path="solicitar" element={<SolicitarServicio />} />
            <Route path="pasajeros" element={<Pasajeros />} />
            <Route path="empresa" element={<MiEmpresa />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
