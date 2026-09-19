import { io, type Socket } from 'socket.io-client'
import { api } from './api'
import { AUTH_TOKEN_CHANGED_EVENT } from '@divoc/realtime-client'

export const DRIVER_OPERATIONAL_STATUS_CHANGED_EVENT = 'divoc:driver-operational-status-changed'

let socket: Socket | null = null
let tokenListener: (() => void) | null = null
let offlineTimer: ReturnType<typeof setTimeout> | null = null
let outageOffline = false
let connectionState: 'connected' | 'reconnecting' | 'offline' = 'reconnecting'

export function getDriverConnectionState() { return connectionState }

function announceConnection(state: 'connected' | 'reconnecting' | 'offline') {
  connectionState = state
  window.dispatchEvent(new CustomEvent('divoc:connection-state', { detail: state }))
}

function markDriverReconnecting() {
  if (outageOffline) return
  announceConnection('reconnecting')
  if (offlineTimer) return
  offlineTimer = setTimeout(() => {
    offlineTimer = null
    if (!socket?.connected) {
      outageOffline = true
      announceConnection('offline')
    }
  }, 10_000)
}

/**
 * Lazily creates (or reuses) the single `/driver` namespace connection for
 * the session. Connection lifecycle is owned by `TripAssignedBanner`, which
 * lives for the whole authenticated session (mounted via `AppLayout`, which
 * wraps every protected route) — other consumers such as `TripDetail` should
 * only attach/detach their own listeners with `socket.on`/`socket.off`, never
 * call `disconnectDriverSocket()` themselves.
 */
export function getDriverSocket(): Socket | null {
  const token = api.getToken()
  if (!token) return null
  if (!socket) {
    socket = io('/driver', { auth: { token }, transports: ['websocket'] })
    socket.on('connect', () => {
      if (offlineTimer) clearTimeout(offlineTimer)
      offlineTimer = null
      outageOffline = false
      announceConnection('connected')
    })
    socket.on('disconnect', () => socket?.active ? markDriverReconnecting() : announceConnection('offline'))
    socket.on('connect_error', markDriverReconnecting)
    tokenListener = () => {
      const freshToken = api.getToken()
      if (!freshToken || !socket) return
      socket.auth = { token: freshToken }
      if (socket.connected) socket.disconnect().connect()
    }
    window.addEventListener(AUTH_TOKEN_CHANGED_EVENT, tokenListener)
  }
  return socket
}

export function disconnectDriverSocket(): void {
  if (offlineTimer) clearTimeout(offlineTimer)
  offlineTimer = null
  outageOffline = false
  if (tokenListener) window.removeEventListener(AUTH_TOKEN_CHANGED_EVENT, tokenListener)
  tokenListener = null
  socket?.disconnect()
  socket = null
  announceConnection('offline')
}
