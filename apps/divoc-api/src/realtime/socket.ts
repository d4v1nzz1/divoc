import { Server as SocketServer } from 'socket.io'
import type { Server as HttpServer } from 'http'
import type { FastifyBaseLogger } from 'fastify'
import { verifyAccessToken } from '../lib/jwt-verify'
import { prisma } from '@divoc/db'
import { configureRealtimePublisher } from './publisher'
import { hasCurrentAccountAccess } from '../lib/account-access'

let io: SocketServer | null = null

export function initSocketServer(httpServer: HttpServer, logger?: FastifyBaseLogger): SocketServer {
  io = new SocketServer(httpServer, {
    cors: {
      origin: (process.env.CORS_ORIGINS ?? '').split(',').filter(Boolean),
      credentials: true,
    },
  })

  // ---- /ops namespace — admin + ops + coordinador ----
  const ops = io.of('/ops')

  ops.use(async (socket, next) => {
    const token = socket.handshake.auth?.token as string | undefined
    if (!token) return next(new Error('Unauthorized'))
    try {
      const payload = verifyAccessToken(token, process.env.JWT_SECRET!)
      if (payload.role !== 'admin' && payload.role !== 'ops' && payload.role !== 'coordinador') return next(new Error('Forbidden'))
      if (!await hasCurrentAccountAccess(payload)) return next(new Error('Unauthorized'))
      socket.data.user = payload
      next()
    } catch {
      next(new Error('Unauthorized'))
    }
  })

  ops.on('connection', (socket) => {
    const { sub, role, email } = socket.data.user as { sub: string; role: string; email: string }
    socket.join(`role:${role}`)
    socket.join(`user:${sub}`)
    socket.join(`email:${email.toLowerCase()}`)
    socket.emit('connected', { userId: sub, role })
    logger?.info({ namespace: '/ops', userId: sub, role }, 'realtime client connected')
    socket.on('disconnect', reason => logger?.info({ namespace: '/ops', userId: sub, reason }, 'realtime client disconnected'))
  })

  // ---- /client namespace - authenticated, tenant-scoped client users ----
  const client = io.of('/client')

  client.use(async (socket, next) => {
    const token = socket.handshake.auth?.token as string | undefined
    if (!token) return next(new Error('Unauthorized'))
    try {
      const payload = verifyAccessToken(token, process.env.JWT_SECRET!)
      if (payload.role !== 'client') return next(new Error('Forbidden'))
      const user = await prisma.user.findUnique({
        where: { id: payload.sub },
        select: { clientId: true, active: true },
      })
      if (!user?.active || !user.clientId) return next(new Error('Forbidden'))
      socket.data.user = payload
      socket.data.clientId = user.clientId
      next()
    } catch {
      next(new Error('Unauthorized'))
    }
  })

  client.on('connection', (socket) => {
    socket.join(`client:${socket.data.clientId as string}`)
    socket.emit('connected', { clientId: socket.data.clientId })
    logger?.info({ namespace: '/client', clientId: socket.data.clientId }, 'realtime client connected')
    socket.on('disconnect', reason => logger?.info({ namespace: '/client', clientId: socket.data.clientId, reason }, 'realtime client disconnected'))
  })

  // ---- /driver namespace — driver role only ----
  const driver = io.of('/driver')

  driver.use(async (socket, next) => {
    const token = socket.handshake.auth?.token as string | undefined
    if (!token) return next(new Error('Unauthorized'))
    try {
      const payload = verifyAccessToken(token, process.env.JWT_SECRET!)
      if (payload.role !== 'driver') return next(new Error('Forbidden'))
      if (!await hasCurrentAccountAccess(payload)) return next(new Error('Unauthorized'))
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
    logger?.info({ namespace: '/driver', userId: sub }, 'realtime client connected')
    socket.on('disconnect', reason => logger?.info({ namespace: '/driver', userId: sub, reason }, 'realtime client disconnected'))
  })

  // ---- /passenger namespace — token-based, no JWT ----
  const passenger = io.of('/passenger')

  passenger.use(async (socket, next) => {
    const token = socket.handshake.auth?.token as string | undefined
    if (!token) return next(new Error('Unauthorized'))
    try {
      const reservation = await prisma.reservation.findUnique({
        where: { passengerToken: token },
        select: { id: true, mergedIntoId: true, passengerTokenExpiresAt: true, consolidation: { select: { operationReservationId: true } } },
      })
      if (!reservation) return next(new Error('Unauthorized'))
      if (reservation.passengerTokenExpiresAt && reservation.passengerTokenExpiresAt < new Date()) {
        return next(new Error('Token expired'))
      }
      socket.data.reservationId = reservation.mergedIntoId ?? reservation.id
      socket.data.operationId = reservation.consolidation?.operationReservationId
      next()
    } catch {
      next(new Error('Unauthorized'))
    }
  })

  passenger.on('connection', (socket) => {
    socket.join(`passenger:${socket.data.reservationId as string}`)
    if (socket.data.operationId) socket.join(`passenger:${socket.data.operationId as string}`)
    socket.emit('connected', { reservationId: socket.data.reservationId })
    logger?.info({ namespace: '/passenger', reservationId: socket.data.reservationId }, 'realtime client connected')
    socket.on('disconnect', reason => logger?.info({ namespace: '/passenger', reservationId: socket.data.reservationId, reason }, 'realtime client disconnected'))
  })

  configureRealtimePublisher({
    publish(event, audience) {
      if (audience.ops) io?.of('/ops').emit('entity:changed', event)
      for (const clientId of new Set(audience.clientIds ?? [])) {
        io?.of('/client').to(`client:${clientId}`).emit('entity:changed', event)
      }
      for (const userId of new Set(audience.driverUserIds ?? [])) {
        io?.of('/driver').to(`driver:${userId}`).emit('entity:changed', event)
      }
      for (const reservationId of new Set(audience.reservationIds ?? [])) {
        io?.of('/passenger').to(`passenger:${reservationId}`).emit('entity:changed', event)
      }
      logger?.debug({
        eventId: event.eventId,
        entity: event.entity,
        operation: event.operation,
        topics: event.topics,
        ops: Boolean(audience.ops),
        clients: new Set(audience.clientIds ?? []).size,
        drivers: new Set(audience.driverUserIds ?? []).size,
        passengers: new Set(audience.reservationIds ?? []).size,
      }, 'realtime change published')
    },
  })

  return io
}

// Fire-and-forget — safe to call even before initSocketServer
export function disconnectInternalUser(userId: string): void {
  io?.of('/ops').in(`user:${userId}`).disconnectSockets(true)
  io?.of('/driver').in(`driver:${userId}`).disconnectSockets(true)
}

export function emitToOps(event: string, data: unknown): void {
  io?.of('/ops').emit(event, data)
}

// Reservation requests contain public PII and are intentionally restricted to
// the reservations mailbox account plus administrators.
export function emitToReservationsTeam(email: string, event: string, data: unknown): void {
  io?.of('/ops')
    .to(`email:${email.toLowerCase()}`)
    .to('role:admin')
    .emit(event, data)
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

export function emitToClient(clientId: string, event: string, data: unknown): void {
  io?.of('/client').to(`client:${clientId}`).emit(event, data)
}
