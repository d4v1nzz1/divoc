import { createContext, useContext, useState, useCallback, useEffect, type ReactNode } from 'react'
import type { AuthUser } from '@/types'
import { api } from '@/lib/api'
import { announceAuthTokenChanged, clearServerQueryCache } from '@divoc/realtime-client'

interface AuthContextValue {
  user: AuthUser | null
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

function loadStoredUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem('divoc_user')
    return raw ? (JSON.parse(raw) as AuthUser) : null
  } catch {
    return null
  }
}

// Refresh access token silently — 13 min interval (token expires at 15m)
const REFRESH_INTERVAL_MS = 13 * 60 * 1000

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(loadStoredUser)

  const login = useCallback(async (email: string, password: string) => {
    const { accessToken, user: u } = await api.auth.login(email, password)
    localStorage.setItem('divoc_token', accessToken)
    announceAuthTokenChanged()
    localStorage.setItem('divoc_user', JSON.stringify(u))
    setUser(u)
  }, [])

  const logout = useCallback(async () => {
    try { await api.auth.logout() } catch { /* ignore */ }
    localStorage.removeItem('divoc_token')
    localStorage.removeItem('divoc_user')
    clearServerQueryCache()
    setUser(null)
  }, [])

  // Background token refresh
  useEffect(() => {
    if (!user) return

    const refresh = async () => {
      try {
        const { accessToken } = await api.auth.refresh()
        localStorage.setItem('divoc_token', accessToken)
        announceAuthTokenChanged()
      } catch {
        // Refresh failed — log out silently
        localStorage.removeItem('divoc_token')
        localStorage.removeItem('divoc_user')
        clearServerQueryCache()
        setUser(null)
      }
    }

    const id = setInterval(refresh, REFRESH_INTERVAL_MS)
    return () => clearInterval(id)
  }, [user])

  return (
    <AuthContext.Provider value={{ user, login, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
