import { Server as SocketServer } from 'socket.io'
import type { Server as HttpServer } from 'http'
import { verifyAccessToken } from '../lib/jwt-verify'
import { prisma } from '@divoc/db'

let io: SocketServer | null = null

export function initSocketServer(httpServer: HttpServer): SocketServer {
  io = new SocketServer(httpServer, {
    cors: {
      origin: (process.env.CORS_ORIGINS ?? '').split(',').filter(Boolean),
      credentials: true,
    },
  })

  // ---- /ops namespace — admin + ops only ----
  const ops = io.of('/ops')

  ops.use((socket, next) => {
    const token = socket.handshake.auth?.token as string | undefined
    if (!token) return next(new Error('Unauthorized'))
    try {
      const payload = verifyAccessToken(token, process.env.JWT_SECRET!)
      if (payload.role !== 'admin' && payload.role !== 'ops') return next(new Error('Forbidden'))
      socket.data.user = payload
      next()
    } catch {
      next(new Error('Unauthorized'))
    }
  })

  ops.on('connection', (socket) => {
    const { sub, role } = socket.data.user as { sub: string; role: string }
    socket.join(`role:${role}`)
    socket.emit('connected', { userId: sub, role })
  })

  // ---- /driver namespace — driver role only ----
  const driver = io.of('/driver')

  driver.use((socket, next) => {
    const token = socket.handshake.auth?.token as string | undefined
    if (!token) return next(new Error('Unauthorized'))
    try {
      const payload = verifyAccessToken(token, process.env.JWT_SECRET!)
      if (payload.role !== 'driver') return next(new Error('Forbidden'))
      socket.data.user = payload
      next()
    } catch {
      next(new Error('Unauthorized'))
    }
  })

  driver.on('connection', (socket) => {
    const { sub } = socket.data.user as { sub: string }
    // Each driver joins their own private room for targeted events
    socket.join(`driver:${sub}`)
    socket.emit('connected', { userId: sub })
  })

  // ---- /passenger namespace — token-based, no JWT ----
  const passenger = io.of('/passenger')

  passenger.use(async (socket, next) => {
    const token = socket.handshake.auth?.token as string | undefined
    if (!token) return next(new Error('Unauthorized'))
    try {
      const reservation = await prisma.reservation.findUnique({
        where: { passengerToken: token },
        select: { id: true, passengerTokenExpiresAt: true },
      })
      if (!reservation) return next(new Error('Unauthorized'))
      if (reservation.passengerTokenExpiresAt && reservation.passengerTokenExpiresAt < new Date()) {
        return next(new Error('Token expired'))
      }
      socket.data.reservationId = reservation.id
      next()
    } catch {
      next(new Error('Unauthorized'))
    }
  })

  passenger.on('connection', (socket) => {
    socket.join(`passenger:${socket.data.reservationId as string}`)
    socket.emit('connected', { reservationId: socket.data.reservationId })
  })

  return io
}

// Fire-and-forget — safe to call even before initSocketServer
export function emitToOps(event: string, data: unknown): void {
  io?.of('/ops').emit(event, data)
}

export function emitDashboardUpdate(trigger: string): void {
  io?.of('/ops').emit('dashboard:update', {
    trigger,
    timestamp: new Date().toISOString(),
  })
}

// Emit to a specific driver's private room
export function emitToDriver(driverUserId: string, event: string, data: unknown): void {
  io?.of('/driver').to(`driver:${driverUserId}`).emit(event, data)
}

// Emit to the passenger watching a specific reservation
export function emitToPassenger(reservationId: string, event: string, data: unknown): void {
  io?.of('/passenger').to(`passenger:${reservationId}`).emit(event, data)
}
