import { io, type Socket } from 'socket.io-client'
import { api } from './api'

let socket: Socket | null = null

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
  }
  return socket
}

export function disconnectDriverSocket(): void {
  socket?.disconnect()
  socket = null
}
