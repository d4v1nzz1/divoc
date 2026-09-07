import { beforeEach, describe, expect, it, vi } from 'vitest'

const tx = vi.hoisted(() => ({
  reservation: { updateMany: vi.fn() },
  reservationEvent: { create: vi.fn() },
  auditLog: { create: vi.fn() },
  driver: { update: vi.fn() },
  vehicle: { update: vi.fn() },
  patrimonialRecord: { findFirst: vi.fn() },
  user: { findUnique: vi.fn() },
}))

vi.mock('@divoc/db', () => {
  class PrismaClientKnownRequestError extends Error {
    code: string
    constructor(message: string, opts: { code: string }) {
      super(message)
      this.code = opts.code
    }
  }
  return {
    prisma: {
      reservation: { findMany: vi.fn() },
      reservationEvent: { count: vi.fn(), findFirst: vi.fn() },
      user: { findFirst: vi.fn() },
      $transaction: vi.fn(async (cb: (tx: unknown) => unknown) => cb(tx)),
    },
    Prisma: { PrismaClientKnownRequestError },
  }
})

vi.mock('../realtime/socket', () => ({
  emitToOps: vi.fn(),
  emitToDriver: vi.fn(),
  emitToPassenger: vi.fn(),
  emitDashboardUpdate: vi.fn(),
}))

import { Prisma, prisma } from '@divoc/db'
import { emitToDriver, emitToOps, emitToPassenger } from '../realtime/socket'
import { runWaitingTimeTick } from './waiting-time.job'

function reservation(overrides: Partial<{
  id: string
  folio: string
  driverId: string | null
  vehicleId: string | null
  scheduledAt: Date
  startedAt: Date | null
  status: string
  operationalStatus: string | null
}> = {}) {
  return {
    id: 'res-1',
    folio: 'DIV-1',
    driverId: null,
    vehicleId: null,
    scheduledAt: new Date('2026-07-23T15:00:00.000Z'),
    startedAt: null,
    status: 'assigned',
    operationalStatus: 'assigned',
    ...overrides,
  }
}

describe('waiting-time.job — runWaitingTimeTick', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.reservation.findMany).mockResolvedValue([] as never)
    vi.mocked(prisma.reservationEvent.count).mockResolvedValue(0 as never)
    vi.mocked(prisma.reservationEvent.findFirst).mockResolvedValue(null as never)
    tx.reservation.updateMany.mockResolvedValue({ count: 1 } as never)
    tx.reservationEvent.create.mockResolvedValue({} as never)
    tx.auditLog.create.mockResolvedValue({} as never)
    tx.driver.update.mockResolvedValue({} as never)
    tx.vehicle.update.mockResolvedValue({} as never)
    tx.patrimonialRecord.findFirst.mockResolvedValue(null as never)
  })

  it('writes no mark before 16 minutes have elapsed', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-07-23T15:10:00.000Z')) // 10 min in
    vi.mocked(prisma.reservation.findMany)
      .mockResolvedValueOnce([reservation()] as never) // pre-transit query
      .mockResolvedValueOnce([] as never) // waiting query

    await runWaitingTimeTick()

    expect(tx.reservationEvent.create).not.toHaveBeenCalled()
    vi.useRealTimers()
  })

  it('writes exactly mark 1 once 16 minutes have elapsed', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-07-23T15:20:00.000Z')) // 20 min in
    vi.mocked(prisma.reservation.findMany)
      .mockResolvedValueOnce([reservation()] as never)
      .mockResolvedValueOnce([] as never)

    await runWaitingTimeTick()

    expect(tx.reservationEvent.create).toHaveBeenCalledTimes(1)
    expect(tx.reservationEvent.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        type: 'waiting_time_registered',
        waitingMarkNumber: 1,
        newValue: 'pre_transit',
      }),
    }))
    expect(emitToOps).toHaveBeenCalledWith('reservation:waiting_time_registered', expect.objectContaining({ markNumber: 1 }))
    vi.useRealTimers()
  })

  it('catches up on missing marks below the inactivity limit after downtime', async () => {
    vi.useFakeTimers()
    // 100 min elapsed -> 2 marks due (16, 76)
    vi.setSystemTime(new Date('2026-07-23T16:40:00.000Z'))
    vi.mocked(prisma.reservation.findMany)
      .mockResolvedValueOnce([reservation()] as never)
      .mockResolvedValueOnce([] as never)
    vi.mocked(prisma.reservationEvent.count).mockResolvedValue(0 as never) // none registered yet

    await runWaitingTimeTick()

    expect(tx.reservationEvent.create).toHaveBeenCalledTimes(2)
    const markNumbers = tx.reservationEvent.create.mock.calls.map(
      call => (call[0] as { data: { waitingMarkNumber: number } }).data.waitingMarkNumber,
    )
    expect(markNumbers).toEqual([1, 2])
    vi.useRealTimers()
  })

  it('automatically cancels an assigned trip after more than two hours without activity', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-07-23T17:01:00.000Z'))
    vi.mocked(prisma.reservation.findMany)
      .mockResolvedValueOnce([reservation({ driverId: 'driver-1', vehicleId: 'vehicle-1' })] as never)
      .mockResolvedValueOnce([] as never)
    vi.mocked(prisma.user.findFirst).mockResolvedValue({ id: 'user-1' } as never)

    await runWaitingTimeTick()

    expect(tx.reservation.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        status: 'assigned',
        operationalStatus: 'assigned',
        startedAt: null,
        scheduledAt: { lt: new Date('2026-07-23T15:01:00.000Z') },
      }),
      data: expect.objectContaining({
        status: 'cancelled',
        operationalStatus: 'cancelled',
        cancellationReason: 'SIN REGISTRO DE ACTIVIDAD',
      }),
    }))
    expect(tx.reservationEvent.create).toHaveBeenCalledTimes(1)
    expect(tx.reservationEvent.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        type: 'service_cancelled',
        source: 'system',
        previousValue: 'assigned',
        newValue: 'cancelled',
        reason: 'SIN REGISTRO DE ACTIVIDAD',
      }),
    }))
    expect(tx.driver.update).toHaveBeenCalledWith({ where: { id: 'driver-1' }, data: { status: 'available' } })
    expect(tx.vehicle.update).toHaveBeenCalledWith({ where: { id: 'vehicle-1' }, data: { status: 'available' } })
    expect(emitToPassenger).toHaveBeenCalledWith('res-1', 'trip:status_changed', expect.objectContaining({
      status: 'cancelled',
      reason: 'SIN REGISTRO DE ACTIVIDAD',
    }))
    expect(emitToDriver).toHaveBeenCalledWith('user-1', 'trip:cancelled', { id: 'res-1', folio: 'DIV-1' })
    expect(tx.reservationEvent.create).not.toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ type: 'waiting_time_registered' }),
    }))
    vi.useRealTimers()
  })

  it('does not cancel at exactly two hours', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-07-23T17:00:00.000Z'))
    vi.mocked(prisma.reservation.findMany)
      .mockResolvedValueOnce([reservation()] as never)
      .mockResolvedValueOnce([] as never)

    await runWaitingTimeTick()

    expect(tx.reservation.updateMany).not.toHaveBeenCalled()
    expect(tx.reservationEvent.create).toHaveBeenCalledTimes(2)
    vi.useRealTimers()
  })

  it('does not auto-cancel a trip that already registered operational activity', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-07-23T19:10:00.000Z'))
    vi.mocked(prisma.reservation.findMany)
      .mockResolvedValueOnce([reservation({
        operationalStatus: 'en_route_pickup',
        startedAt: new Date('2026-07-23T15:05:00.000Z'),
      })] as never)
      .mockResolvedValueOnce([] as never)

    await runWaitingTimeTick()

    expect(tx.reservation.updateMany).not.toHaveBeenCalled()
    expect(tx.reservationEvent.create).toHaveBeenCalledTimes(4)
    vi.useRealTimers()
  })

  it('does not write marks already accounted for by existingCount', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-07-23T15:20:00.000Z')) // due=1
    vi.mocked(prisma.reservation.findMany)
      .mockResolvedValueOnce([reservation()] as never)
      .mockResolvedValueOnce([] as never)
    vi.mocked(prisma.reservationEvent.count).mockResolvedValue(1 as never) // mark 1 already exists

    await runWaitingTimeTick()

    expect(tx.reservationEvent.create).not.toHaveBeenCalled()
    vi.useRealTimers()
  })

  it('swallows a unique-constraint violation instead of throwing', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-07-23T15:20:00.000Z'))
    vi.mocked(prisma.reservation.findMany)
      .mockResolvedValueOnce([reservation()] as never)
      .mockResolvedValueOnce([] as never)
    tx.reservationEvent.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('duplicate', { code: 'P2002' } as never),
    )

    await expect(runWaitingTimeTick()).resolves.toBeUndefined()
    vi.useRealTimers()
  })

  it('stops scanning pre-transit once operationalStatus reaches in_transit (query excludes it)', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-07-23T19:10:00.000Z'))
    vi.mocked(prisma.reservation.findMany)
      .mockResolvedValueOnce([] as never) // pre-transit query returns nothing — in_transit rows are excluded by the where clause
      .mockResolvedValueOnce([] as never)

    await runWaitingTimeTick()

    const preTransitQuery = vi.mocked(prisma.reservation.findMany).mock.calls[0]?.[0] as {
      where: { operationalStatus: { in: string[] } }
    }
    expect(preTransitQuery.where.operationalStatus.in).not.toContain('in_transit')
    expect(tx.reservationEvent.create).not.toHaveBeenCalled()
    vi.useRealTimers()
  })

  it('treats each waiting-status entry as an independent session (own mark count)', async () => {
    vi.useFakeTimers()
    const sessionStart = new Date('2026-07-23T18:00:00.000Z')
    vi.setSystemTime(new Date('2026-07-23T18:20:00.000Z')) // 20 min into this stop
    vi.mocked(prisma.reservation.findMany)
      .mockResolvedValueOnce([] as never) // no pre-transit rows
      .mockResolvedValueOnce([reservation({ id: 'res-2', folio: 'DIV-2' })] as never) // one row waiting
    vi.mocked(prisma.reservationEvent.findFirst).mockResolvedValue({ createdAt: sessionStart } as never)
    vi.mocked(prisma.reservationEvent.count).mockResolvedValue(0 as never) // fresh session, nothing recorded yet

    await runWaitingTimeTick()

    expect(tx.reservationEvent.create).toHaveBeenCalledTimes(1)
    expect(tx.reservationEvent.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ newValue: 'waiting', waitingMarkNumber: 1 }),
    }))
    vi.useRealTimers()
  })

  it('emits to the assigned driver when driverId is set', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-07-23T15:20:00.000Z'))
    vi.mocked(prisma.reservation.findMany)
      .mockResolvedValueOnce([reservation({ driverId: 'driver-1' })] as never)
      .mockResolvedValueOnce([] as never)
    vi.mocked(prisma.user.findFirst).mockResolvedValue({ id: 'user-1' } as never)

    await runWaitingTimeTick()

    expect(emitToDriver).toHaveBeenCalledWith('user-1', 'trip:waiting_time_registered', expect.objectContaining({ markNumber: 1 }))
    vi.useRealTimers()
  })
})
