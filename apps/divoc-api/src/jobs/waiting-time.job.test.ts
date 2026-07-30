import { beforeEach, describe, expect, it, vi } from 'vitest'

const tx = vi.hoisted(() => ({
  reservationEvent: { create: vi.fn() },
  auditLog: { create: vi.fn() },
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
  emitDashboardUpdate: vi.fn(),
}))

import { Prisma, prisma } from '@divoc/db'
import { emitToDriver, emitToOps } from '../realtime/socket'
import { runWaitingTimeTick } from './waiting-time.job'

function reservation(overrides: Partial<{ id: string; folio: string; driverId: string | null; scheduledAt: Date }> = {}) {
  return {
    id: 'res-1',
    folio: 'DIV-1',
    driverId: null,
    scheduledAt: new Date('2026-07-23T15:00:00.000Z'),
    ...overrides,
  }
}

describe('waiting-time.job — runWaitingTimeTick', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.reservation.findMany).mockResolvedValue([] as never)
    vi.mocked(prisma.reservationEvent.count).mockResolvedValue(0 as never)
    vi.mocked(prisma.reservationEvent.findFirst).mockResolvedValue(null as never)
    tx.reservationEvent.create.mockResolvedValue({} as never)
    tx.auditLog.create.mockResolvedValue({} as never)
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

  it('catches up on all missing marks in a single tick after downtime', async () => {
    vi.useFakeTimers()
    // 250 min elapsed -> 4 marks due (16, 76, 136, 196)
    vi.setSystemTime(new Date('2026-07-23T19:10:00.000Z'))
    vi.mocked(prisma.reservation.findMany)
      .mockResolvedValueOnce([reservation()] as never)
      .mockResolvedValueOnce([] as never)
    vi.mocked(prisma.reservationEvent.count).mockResolvedValue(0 as never) // none registered yet

    await runWaitingTimeTick()

    expect(tx.reservationEvent.create).toHaveBeenCalledTimes(4)
    const markNumbers = tx.reservationEvent.create.mock.calls.map(
      call => (call[0] as { data: { waitingMarkNumber: number } }).data.waitingMarkNumber,
    )
    expect(markNumbers).toEqual([1, 2, 3, 4])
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
