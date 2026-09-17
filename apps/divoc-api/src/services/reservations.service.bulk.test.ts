import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: {
    reservation: {
      create: vi.fn(),
      findMany: vi.fn(),
    },
    itinerary: { create: vi.fn() },
    folioSequence: { upsert: vi.fn() },
    itineraryPassenger: { create: vi.fn() },
    reservationPassenger: { createMany: vi.fn() },
    reservationStop: { create: vi.fn() },
    passenger: { findMany: vi.fn() },
    client: { findUnique: vi.fn() },
    rateGroup: { findUnique: vi.fn() },
    reservationEvent: { create: vi.fn() },
    notification: { create: vi.fn() },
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
  it('rejects Todo al Final when any segment is not direct', async () => {
    await expect(createReservationsBulk({ ...payload([segment({ paymentType: 'cxc' })]), directCollectionMode: 'at_end' } as never, null, null))
      .rejects.toMatchObject({ statusCode: 422 })
  })

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.$transaction).mockImplementation(async (value: unknown) => {
      if (typeof value === 'function') return value(prisma as never)
      return Promise.all(value as never)
    })
    vi.mocked(prisma.reservationEvent.create).mockResolvedValue({} as never)
    vi.mocked(prisma.client.findUnique).mockResolvedValue({
      vatRate: 'standard_16', contractType: 'without_service', tipAllowed: true,
      name: 'Cliente Uno', commercialName: 'Cliente Uno Comercial',
      email: 'contacto@cliente.test', phone: '6560000000', rateGroupId: 'rate-group-1',
    } as never)
    vi.mocked(prisma.rateGroup.findUnique).mockResolvedValue({ id: 'corp-7', name: 'CORP 7' } as never)
    vi.mocked(prisma.notification.create).mockResolvedValue({
      id: 'notification-1',
      type: 'client_service_request',
      status: 'pending',
    } as never)
    vi.mocked(prisma.auditLog.create).mockResolvedValue({} as never)
    vi.mocked(prisma.user.findUnique).mockResolvedValue(null)
    vi.mocked(prisma.passenger.findMany).mockResolvedValue([])
    vi.mocked(prisma.folioSequence.upsert).mockImplementation((async (args: {
      create: { lastValue: number }
    }) => ({ lastValue: args.create.lastValue })) as never)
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

  it('freezes the client financial terms on every new tramo', async () => {
    vi.mocked(prisma.client.findUnique).mockResolvedValueOnce({
      vatRate: 'reduced_8', contractType: 'service_included', tipAllowed: false,
      name: 'Cliente Uno', commercialName: 'Cliente Uno Comercial',
      email: 'contacto@cliente.test', phone: '6560000000', rateGroupId: 'rate-group-1',
    } as never)

    await createReservationsBulk(payload([segment({ clientId: 'client-1' })]) as never, 'user-admin', null)

    expect(prisma.reservation.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        vatRateSnapshot: 'reduced_8',
        contractTypeSnapshot: 'service_included',
        tipAllowedSnapshot: false,
      }),
    }))
    expect(prisma.itinerary.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        clientId: 'client-1',
        customerName: 'Tony Stark',
        customerEmail: 'contacto@cliente.test',
        customerPhone: '6560000000',
        customerCompany: 'Cliente Uno Comercial',
        rateGroupId: 'rate-group-1',
      }),
    }))
  })

  it('snapshots the CORP selected by OPS even for an unregistered company', async () => {
    await createReservationsBulk({
      ...payload([segment()]),
      rateGroupId: 'corp-7',
      customerCompany: 'Empresa nueva',
    } as never, 'user-admin', null)

    expect(prisma.rateGroup.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'corp-7' } }))
    expect(prisma.itinerary.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        clientId: undefined,
        customerCompany: 'Empresa nueva',
        rateGroupId: 'corp-7',
      }),
    }))
    expect(prisma.reservation.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        pricingSnapshot: expect.objectContaining({ rateGroupId: 'corp-7', rateGroupName: 'CORP 7' }),
      }),
    }))
  })

  it('rejects a batch that mixes public and corporate tramos before opening a transaction', async () => {
    await expect(createReservationsBulk(payload([
      segment({ clientId: 'client-1' }),
      segment({ clientId: undefined }),
    ]) as never, 'user-admin', null)).rejects.toMatchObject({ statusCode: 422 })

    expect(prisma.$transaction).not.toHaveBeenCalled()
    expect(prisma.reservation.create).not.toHaveBeenCalled()
  })

  it('assigns a distinct folio to every tramo', async () => {
    const items = [segment(), segment(), segment()]

    await createReservationsBulk(payload(items) as never, 'user-admin', null)

    const folios = vi.mocked(prisma.reservation.create).mock.calls.map(
      ([arg]) => (arg as { data: { folio: string } }).data.folio,
    )
    expect(new Set(folios).size).toBe(3)
  })

  it('does not create a digital SOL notification from the manual bulk reservation flow', async () => {
    const items = [
      segment({ clientId: 'client-1', pickup: 'A', dropoff: 'B' }),
      segment({ clientId: 'client-1', pickup: 'B', dropoff: 'C' }),
    ]

    await createReservationsBulk(payload(items) as never, 'client-user', null, 'client')

    expect(prisma.notification.create).not.toHaveBeenCalled()
    expect(prisma.reservation.create).toHaveBeenCalledTimes(2)
    expect(emitToOps).toHaveBeenCalledWith('reservation:created', expect.objectContaining({
      folio: expect.stringMatching(/^RSV-/),
    }))
  })

  it('assigns consecutive six-digit sequence numbers to a batch', async () => {
    vi.mocked(prisma.folioSequence.upsert).mockResolvedValueOnce({ lastValue: 43 } as never)
    const items = [segment(), segment(), segment()]

    await createReservationsBulk(payload(items) as never, 'user-admin', null)

    const folios = vi.mocked(prisma.reservation.create).mock.calls.map(
      ([arg]) => (arg as { data: { folio: string } }).data.folio,
    )
    expect(folios.map(folio => folio.slice(-6))).toEqual(['000041', '000042', '000043'])
    expect(folios.every(folio => /^RSV-\d{6}-\d{6}$/.test(folio))).toBe(true)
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
