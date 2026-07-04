import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: {
    passenger: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    reservation: { findMany: vi.fn() },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(),
  },
  Prisma: {},
}))

import { prisma } from '@divoc/db'
import { createPassenger, getPassengerTrips, updatePassenger } from './passengers.service'

const passenger = {
  id: 'passenger-1',
  name: 'Tony Stark',
  phone: '6560000000',
  email: 'tony@stark.mx',
  clientId: null,
  client: null,
  frequent: true,
  notes: null,
  createdAt: new Date(),
  updatedAt: new Date(),
}

describe('passengers.service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.$transaction).mockImplementation(async value => {
      if (typeof value === 'function') return value(prisma as never)
      return Promise.all(value as never)
    })
    vi.mocked(prisma.auditLog.create).mockResolvedValue({} as never)
  })

  it('creates a passenger and writes an audit log', async () => {
    vi.mocked(prisma.passenger.create).mockResolvedValue(passenger as never)

    const result = await createPassenger(
      { name: 'Tony Stark', phone: '6560000000', frequent: true },
      'user-1',
      null,
    )

    expect(result).toEqual(passenger)
    expect(prisma.passenger.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ name: 'Tony Stark', frequent: true }) }),
    )
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ resource: 'passenger' }) }),
    )
  })

  it('rejects updating a passenger that does not exist', async () => {
    vi.mocked(prisma.passenger.findUnique).mockResolvedValue(null)

    await expect(updatePassenger('missing', { name: 'X' }, 'user-1', null))
      .rejects.toMatchObject({ statusCode: 404 })
  })

  it('rejects fetching trips for a passenger that does not exist', async () => {
    vi.mocked(prisma.passenger.findUnique).mockResolvedValue(null)

    await expect(getPassengerTrips('missing')).rejects.toMatchObject({ statusCode: 404 })
  })

  it('lists trips ordered by most recent scheduledAt', async () => {
    vi.mocked(prisma.passenger.findUnique).mockResolvedValue({ id: passenger.id } as never)
    vi.mocked(prisma.reservation.findMany).mockResolvedValue([] as never)

    await getPassengerTrips(passenger.id)

    expect(prisma.reservation.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { passengerId: passenger.id },
        orderBy: { scheduledAt: 'desc' },
      }),
    )
  })
})
