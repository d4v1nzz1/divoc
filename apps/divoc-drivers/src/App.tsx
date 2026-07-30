import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from '@/contexts/AuthContext'
import ProtectedRoute from '@/components/ProtectedRoute'
import AppLayout from '@/components/AppLayout'
import Login from '@/pages/Login'
import Hoy from '@/pages/Hoy'
import Proximos from '@/pages/Proximos'
import Perfil from '@/pages/Perfil'
import TripDetail from '@/pages/TripDetail'
import CobroDirecto from '@/pages/CobroDirecto'

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
            <Route index element={<Hoy />} />
            <Route path="proximos" element={<Proximos />} />
            <Route path="perfil" element={<Perfil />} />
            <Route path="viaje/:id" element={<TripDetail />} />
            <Route path="viaje/:id/cobro" element={<CobroDirecto />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
