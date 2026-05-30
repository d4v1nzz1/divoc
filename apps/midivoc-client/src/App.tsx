import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from '@/contexts/AuthContext'
import ProtectedRoute from '@/components/ProtectedRoute'
import AppShell from '@/components/AppShell'
import Login from '@/pages/Login'
import Dashboard from '@/pages/Dashboard'
import MisServicios from '@/pages/MisServicios'
import EstadoCuenta from '@/pages/EstadoCuenta'
import SolicitarServicio from '@/pages/SolicitarServicio'
import MiEmpresa from '@/pages/MiEmpresa'

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route element={<ProtectedRoute><AppShell /></ProtectedRoute>}>
            <Route index element={<Dashboard />} />
            <Route path="servicios" element={<MisServicios />} />
            <Route path="cuenta" element={<EstadoCuenta />} />
            <Route path="solicitar" element={<SolicitarServicio />} />
            <Route path="empresa" element={<MiEmpresa />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
