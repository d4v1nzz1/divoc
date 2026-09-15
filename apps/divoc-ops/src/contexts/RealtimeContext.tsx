import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { io, type Socket } from 'socket.io-client'
import { useQueryClient } from '@tanstack/react-query'
import {
  AUTH_TOKEN_CHANGED_EVENT,
  createRealtimeInvalidator,
  type RealtimeConnectionState,
} from '@divoc/realtime-client'
import type { RealtimeChangeEvent } from '@divoc/shared-types'
import { useAuth } from './AuthContext'

const RealtimeContext = createContext<Socket | null>(null)
const ConnectionContext = createContext<RealtimeConnectionState>('offline')

const LEGACY_RESERVATION_EVENTS = [
  'reservation:created',
  'reservation:updated',
  'reservation:status_changed',
  'reservation:operational_status_changed',
  'reservation:stop_updated',
  'reservation:first_passenger_contact',
  'reservation:driver_confirmed',
  'reservation:waiting_time_registered',
  'reservation:authorized_amount_set',
  'reservation:direct_payment_method_set',
  'reservation:financial_closed',
  'reservation:payment_collected',
] as const

type LegacyReservationPayload = {
  id?: string
  reservationId?: string
  timestamp?: string
}

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const [socket, setSocket] = useState<Socket | null>(null)
  const [connectionState, setConnectionState] = useState<RealtimeConnectionState>('offline')
  const invalidator = useMemo(() => createRealtimeInvalidator(queryClient), [queryClient])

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
    setConnectionState('reconnecting')
    let offlineTimer: ReturnType<typeof setTimeout> | undefined
    let outageOffline = false
    const markReconnecting = () => {
      if (outageOffline) return
      setConnectionState('reconnecting')
      if (offlineTimer) return
      offlineTimer = setTimeout(() => {
        offlineTimer = undefined
        if (!next.connected) {
          outageOffline = true
          setConnectionState('offline')
        }
      }, 10_000)
    }
    const onConnect = () => {
      if (offlineTimer) clearTimeout(offlineTimer)
      outageOffline = false
      setConnectionState('connected')
      invalidator.reconcile()
    }
    const onDisconnect = () => next.active ? markReconnecting() : setConnectionState('offline')
    const onConnectError = markReconnecting
    const onChanged = (event: RealtimeChangeEvent) => invalidator.enqueue(event)
    const legacyListeners = new Map<string, (payload: LegacyReservationPayload) => void>()
    for (const eventName of LEGACY_RESERVATION_EVENTS) {
      const listener = (payload: LegacyReservationPayload) => {
        const entityId = payload?.id ?? payload?.reservationId ?? 'collection'
        const occurredAt = payload?.timestamp ?? new Date().toISOString()
        invalidator.enqueue({
          eventId: `legacy:${eventName}:${entityId}:${occurredAt}`,
          entity: 'reservation',
          entityId,
          operation: eventName === 'reservation:created' ? 'created' : 'updated',
          topics: eventName.includes('financial') || eventName.includes('payment')
            ? ['reservations', 'payments', 'accounting', 'dashboard']
            : ['reservations', 'itineraries', 'dashboard'],
          occurredAt,
        })
      }
      legacyListeners.set(eventName, listener)
      next.on(eventName, listener)
    }
    const onTokenChanged = () => {
      const freshToken = localStorage.getItem('divoc_token')
      if (!freshToken) return
      next.auth = { token: freshToken }
      if (next.connected) next.disconnect().connect()
    }
    next.on('connect', onConnect)
    next.on('disconnect', onDisconnect)
    next.on('connect_error', onConnectError)
    next.on('entity:changed', onChanged)
    window.addEventListener(AUTH_TOKEN_CHANGED_EVENT, onTokenChanged)
    setSocket(next)
    return () => {
      window.removeEventListener(AUTH_TOKEN_CHANGED_EVENT, onTokenChanged)
      for (const [eventName, listener] of legacyListeners) next.off(eventName, listener)
      if (offlineTimer) clearTimeout(offlineTimer)
      next.disconnect()
      setSocket(null)
      setConnectionState('offline')
    }
  }, [invalidator, user])

  useEffect(() => () => invalidator.dispose(), [invalidator])

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') invalidator.reconcile()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [invalidator])

  return (
    <RealtimeContext.Provider value={socket}>
      <ConnectionContext.Provider value={connectionState}>{children}</ConnectionContext.Provider>
    </RealtimeContext.Provider>
  )
}

export function useOpsConnectionState(): RealtimeConnectionState {
  return useContext(ConnectionContext)
}

export function useOpsSocket(): Socket | null {
  return useContext(RealtimeContext)
}
