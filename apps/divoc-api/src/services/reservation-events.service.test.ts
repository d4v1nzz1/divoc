import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: {
    reservation: { findUnique: vi.fn() },
    reservationEvent: { findMany: vi.fn() },
  },
  Prisma: {},
}))

import { prisma } from '@divoc/db'
import {
  createReservationEvent,
  getOpenWaitingDurationSeconds,
  getOpenWaitingSession,
  listReservationEvents,
} from './reservation-events.service'

function makeTx(overrides: Record<string, unknown> = {}) {
  return {
    user: { findUnique: vi.fn().mockResolvedValue({ name: 'Ops User' }) },
    reservationEvent: {
      create: vi.fn().mockResolvedValue({ id: 'event-1', createdAt: new Date() }),
      findFirst: vi.fn().mockResolvedValue(null),
    },
    ...overrides,
  } as never
}

describe('reservation-events.service', () => {
  beforeEach(() => vi.clearAllMocks())

  it('looks up the actor name when only actorUserId is given', async () => {
    const tx = makeTx()

    await createReservationEvent(tx, {
      reservationId: 'res-1',
      type: 'driver_assigned',
      source: 'ops',
      actorUserId: 'user-1',
    })

    expect((tx as { user: { findUnique: unknown } }).user.findUnique).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      select: { name: true },
    })
    expect((tx as { reservationEvent: { create: unknown } }).reservationEvent.create)
      .toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ actorName: 'Ops User' }),
      }))
  })

  it('returns null waiting duration when no waiting entry exists', async () => {
    const tx = makeTx()

    const result = await getOpenWaitingDurationSeconds(tx, 'res-1', new Date())

    expect(result).toBeNull()
  })

  it('computes waiting duration from the most recent waiting entry', async () => {
    const enteredAt = new Date('2026-07-01T10:00:00.000Z')
    const tx = makeTx({
      reservationEvent: {
        findFirst: vi.fn().mockResolvedValue({ createdAt: enteredAt }),
      },
    })

    const result = await getOpenWaitingDurationSeconds(
      tx, 'res-1', new Date('2026-07-01T10:05:00.000Z'),
    )

    expect(result).toBe(300)
  })

  it('returns the timestamp and concept of the latest waiting session', async () => {
    const enteredAt = new Date('2026-07-01T10:00:00.000Z')
    const tx = makeTx({
      reservationEvent: {
        findFirst: vi.fn().mockResolvedValue({ createdAt: enteredAt, reason: 'Parada en OXXO' }),
      },
    })

    await expect(getOpenWaitingSession(tx, 'res-1')).resolves.toEqual({
      startedAt: enteredAt,
      reason: 'Parada en OXXO',
    })
  })

  it('throws 404 when listing events for a reservation that does not exist', async () => {
    vi.mocked(prisma.reservation.findUnique).mockResolvedValue(null)

    await expect(listReservationEvents('missing')).rejects.toMatchObject({ statusCode: 404 })
  })
})
