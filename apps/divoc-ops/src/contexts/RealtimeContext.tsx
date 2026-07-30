import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { io, type Socket } from 'socket.io-client'
import { useAuth } from './AuthContext'

const RealtimeContext = createContext<Socket | null>(null)

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [socket, setSocket] = useState<Socket | null>(null)

  useEffect(() => {
    if (!user) {
      setSocket(null)
      return
    }
    const token = localStorage.getItem('divoc_token')
    if (!token) return
    const next = io('/ops', {
      auth: { token },
      transports: ['websocket', 'polling'],
    })
    setSocket(next)
    return () => {
      next.disconnect()
      setSocket(null)
    }
  }, [user])

  return <RealtimeContext.Provider value={socket}>{children}</RealtimeContext.Provider>
}

export function useOpsSocket(): Socket | null {
  return useContext(RealtimeContext)
}
