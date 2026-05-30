import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { api } from '@/lib/api'
import type { AuthUser } from '@/types'

interface AuthContextValue {
  user: AuthUser | null
  loading: boolean
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!api.getToken()) { setLoading(false); return }
    api.me()
      .then(({ user: u }) => {
        if (u.role === 'driver') setUser(u as AuthUser)
        else { api.clearToken(); setUser(null) }
      })
      .catch(() => { api.clearToken(); setUser(null) })
      .finally(() => setLoading(false))
  }, [])

  // Silent token refresh every 13 minutes
  useEffect(() => {
    if (!user) return
    const id = setInterval(async () => {
      const res = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' })
      if (res.ok) {
        const data = await res.json() as { accessToken: string }
        api.setToken(data.accessToken)
      }
    }, 13 * 60 * 1000)
    return () => clearInterval(id)
  }, [user])

  async function login(email: string, password: string) {
    const data = await api.login(email, password)
    if (data.user.role !== 'driver') {
      api.clearToken()
      throw new Error('Acceso no autorizado para este rol')
    }
    setUser(data.user as AuthUser)
  }

  async function logout() {
    await api.logout()
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
