import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { io, type Socket } from 'socket.io-client'
import { useQueryClient } from '@tanstack/react-query'
import {
  AUTH_TOKEN_CHANGED_EVENT,
  createRealtimeInvalidator,
  type RealtimeConnectionState,
} from '@divoc/realtime-client'
import type { RealtimeChangeEvent } from '@divoc/shared-types'
import { api } from '@/lib/api'
import { useAuth } from './AuthContext'

const SocketContext = createContext<Socket | null>(null)
const ConnectionContext = createContext<RealtimeConnectionState>('offline')

export function ClientRealtimeProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const invalidator = useMemo(() => createRealtimeInvalidator(queryClient), [queryClient])
  const [socket, setSocket] = useState<Socket | null>(null)
  const [state, setState] = useState<RealtimeConnectionState>('offline')

  useEffect(() => {
    const token = api.getToken()
    if (!user || !token) return
    const next = io('/client', { auth: { token }, transports: ['websocket', 'polling'] })
    let offlineTimer: ReturnType<typeof setTimeout> | undefined
    let outageOffline = false
    const markReconnecting = () => {
      if (outageOffline) return
      setState('reconnecting')
      if (offlineTimer) return
      offlineTimer = setTimeout(() => {
        offlineTimer = undefined
        if (!next.connected) {
          outageOffline = true
          setState('offline')
        }
      }, 10_000)
    }
    const onConnect = () => {
      if (offlineTimer) clearTimeout(offlineTimer)
      outageOffline = false
      setState('connected')
      invalidator.reconcile()
    }
    const onDisconnect = () => next.active ? markReconnecting() : setState('offline')
    const onError = markReconnecting
    const onChanged = (event: RealtimeChangeEvent) => invalidator.enqueue(event)
    const onTokenChanged = () => {
      const freshToken = api.getToken()
      if (!freshToken) return
      next.auth = { token: freshToken }
      if (next.connected) next.disconnect().connect()
    }
    next.on('connect', onConnect)
    next.on('disconnect', onDisconnect)
    next.on('connect_error', onError)
    next.on('entity:changed', onChanged)
    window.addEventListener(AUTH_TOKEN_CHANGED_EVENT, onTokenChanged)
    setState('reconnecting')
    setSocket(next)
    return () => {
      window.removeEventListener(AUTH_TOKEN_CHANGED_EVENT, onTokenChanged)
      if (offlineTimer) clearTimeout(offlineTimer)
      next.disconnect()
      setSocket(null)
      setState('offline')
    }
  }, [invalidator, user])

  useEffect(() => () => invalidator.dispose(), [invalidator])
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') invalidator.reconcile() }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [invalidator])

  return (
    <SocketContext.Provider value={socket}>
      <ConnectionContext.Provider value={state}>{children}</ConnectionContext.Provider>
    </SocketContext.Provider>
  )
}

export function useClientSocket() { return useContext(SocketContext) }
export function useClientConnectionState() { return useContext(ConnectionContext) }
