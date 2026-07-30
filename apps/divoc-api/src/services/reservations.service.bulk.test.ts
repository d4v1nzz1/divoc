import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: {
    reservation: {
      create: vi.fn(),
      findMany: vi.fn(),
    },
    itinerary: { create: vi.fn() },
    itineraryPassenger: { create: vi.fn() },
    reservationPassenger: { createMany: vi.fn() },
    reservationStop: { create: vi.fn() },
    passenger: { findMany: vi.fn() },
    reservationEvent: { create: vi.fn() },
    auditLog: { create: vi.fn() },
    user: { findUnique: vi.fn() },
    $transaction: vi.fn(),
  },
  Prisma: {
    PrismaClientKnownRequestError: class extends Error {
      code: string
      constructor(msg: string, opts: { code: string; clientVersion: string }) {
        super(msg)
        this.code = opts.code
      }
    },
    InputJsonObject: {},
  },
}))

vi.mock('../realtime/socket', () => ({
  emitToOps: vi.fn(),
  emitDashboardUpdate: vi.fn(),
  emitToDriver: vi.fn(),
  emitToPassenger: vi.fn(),
}))

import { prisma } from '@divoc/db'
import { emitToOps, emitDashboardUpdate } from '../realtime/socket'
import { createReservationsBulk } from './reservations.service'

function segment(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    passengerName: 'Tony Stark',
    pickup: 'Hotel Camino Real',
    dropoff: 'Puente Cordova',
    scheduledAt: new Date().toISOString(),
    passengers: 1,
    luggage: 0,
    channel: 'phone',
    passengerKeys: ['p1'],
    ...overrides,
  }
}

function payload(items: ReturnType<typeof segment>[], passengers: Array<{
  key: string
  name: string
  passengerId?: string
}> = [
  { key: 'p1', name: 'Tony Stark' },
]) {
  return { passengers, reservations: items }
}

describe('reservations.service — createReservationsBulk', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.$transaction).mockImplementation(async (value: unknown) => {
      if (typeof value === 'function') return value(prisma as never)
      return Promise.all(value as never)
    })
    vi.mocked(prisma.reservationEvent.create).mockResolvedValue({} as never)
    vi.mocked(prisma.auditLog.create).mockResolvedValue({} as never)
    vi.mocked(prisma.user.findUnique).mockResolvedValue(null)
    vi.mocked(prisma.passenger.findMany).mockResolvedValue([])
    // No existing folios collide by default
    vi.mocked(prisma.reservation.findMany).mockResolvedValue([])
    vi.mocked(prisma.itinerary.create).mockResolvedValue({ id: 'itin-mock', folio: 'ITN-MOCK' } as never)
    vi.mocked(prisma.itineraryPassenger.create).mockImplementation((async (args: { data: Record<string, unknown> }) => ({
      id: `ip-${args.data.sequence}`,
      passengerId: args.data.passengerId ?? null,
      name: args.data.name,
      phone: args.data.phone ?? null,
      email: args.data.email ?? null,
    })) as never)
    vi.mocked(prisma.reservationPassenger.createMany).mockResolvedValue({ count: 1 } as never)
    let stopCounter = 0
    vi.mocked(prisma.reservationStop.create).mockImplementation((async () => ({
      id: `stop-${++stopCounter}`,
    })) as never)
    let counter = 0
    vi.mocked(prisma.reservation.create).mockImplementation((async (args: { data: Record<string, unknown> }) => {
      counter += 1
      return {
        id: `res-${counter}`,
        ...args.data,
        itinerary: { id: args.data.itineraryId, folio: 'ITN-MOCK', _count: { reservations: 1 } },
      }
    }) as never)
  })

  it('creates one reservation per tramo inside a single transaction', async () => {
    const items = [segment({ pickup: 'A' }), segment({ pickup: 'B' }), segment({ pickup: 'C' })]

    const result = await createReservationsBulk(payload(items) as never, 'user-admin', null)

    expect(result).toHaveLength(3)
    expect(prisma.reservation.create).toHaveBeenCalledTimes(3)
    expect(prisma.$transaction).toHaveBeenCalledTimes(1)
    expect(emitToOps).toHaveBeenCalledTimes(3)
    expect(emitDashboardUpdate).toHaveBeenCalledTimes(1)
    expect(prisma.auditLog.create).toHaveBeenCalledTimes(3)
  })

  it('assigns a distinct folio to every tramo', async () => {
    const items = [segment(), segment(), segment()]

    await createReservationsBulk(payload(items) as never, 'user-admin', null)

    const folios = vi.mocked(prisma.reservation.create).mock.calls.map(
      ([arg]) => (arg as { data: { folio: string } }).data.folio,
    )
    expect(new Set(folios).size).toBe(3)
  })

  it('regenerates a folio that collides with an existing reservation', async () => {
    vi.mocked(prisma.reservation.findMany).mockResolvedValueOnce([{ folio: 'DIV-COLLIDE' }] as never)
    const items = [segment()]

    await createReservationsBulk(payload(items) as never, 'user-admin', null)

    // Second call to findMany (recursive regeneration check) must have run
    expect(prisma.reservation.findMany).toHaveBeenCalledTimes(2)
    expect(prisma.reservation.create).toHaveBeenCalledTimes(1)
  })

  it('rejects the whole batch when a passengerId does not exist, without creating anything', async () => {
    vi.mocked(prisma.passenger.findMany).mockResolvedValue([{ id: 'passenger-1' }] as never)
    const items = [segment(), segment()]

    await expect(createReservationsBulk(payload(items, [
      { key: 'p1', name: 'Tony Stark', passengerId: 'passenger-1' },
      { key: 'p2', name: 'Missing', passengerId: 'missing-passenger' },
    ]) as never, 'user-admin', null))
      .rejects.toMatchObject({ statusCode: 404 })

    expect(prisma.reservation.create).not.toHaveBeenCalled()
    expect(prisma.$transaction).not.toHaveBeenCalled()
  })

  it('rolls back the entire batch if one insert fails mid-transaction', async () => {
    vi.mocked(prisma.reservation.create)
      .mockResolvedValueOnce({
        id: 'res-1', folio: 'F1', status: 'pending',
        itinerary: { id: 'itin-mock', folio: 'ITN-MOCK', _count: { reservations: 1 } },
      } as never)
      .mockRejectedValueOnce(new Error('db exploded'))

    const items = [segment(), segment()]

    await expect(createReservationsBulk(payload(items) as never, 'user-admin', null)).rejects.toThrow('db exploded')
    // Audit logs / socket emits only happen after the transaction resolves successfully
    expect(prisma.auditLog.create).not.toHaveBeenCalled()
    expect(emitToOps).not.toHaveBeenCalled()
  })
})
