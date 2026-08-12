import { Navigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'

export default function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth()
  if (loading) return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50" role="status">
      {/* Sole indicator that the session is being restored, so it is a meaningful
          non-text graphic under SC 1.4.11: `divoc-gold` rendered 2.15:1 on this
          `gray-50` page, `content-accent` renders 5.36:1 there. */}
      <div className="w-8 h-8 border-2 border-content-accent border-t-transparent rounded-full animate-spin" />
      <span className="sr-only">Verificando su sesión…</span>
    </div>
  )
  if (!user) return <Navigate to="/login" replace />
  return <>{children}</>
}
