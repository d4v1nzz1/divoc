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
import { createPassenger, getPassengerTrips, listPassengers, updatePassenger } from './passengers.service'

const passenger = {
  id: 'passenger-1',
  name: 'Tony Stark',
  phone: '6560000000',
  email: 'tony@stark.mx',
  clientId: null,
  client: null,
  frequent: true,
  active: true,
  position: null,
  department: null,
  documentType: null,
  documentNumber: null,
  nationality: null,
  costCenter: null,
  emergencyContactName: null,
  emergencyContactPhone: null,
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
      { name: 'Tony Stark', phone: '6560000000', frequent: true, active: true },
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

  it('creates a passenger with the extended profile fields', async () => {
    vi.mocked(prisma.passenger.create).mockResolvedValue(passenger as never)

    await createPassenger(
      {
        name: 'Tony Stark', frequent: true, active: true,
        position: 'Gerente', department: 'Ventas',
        documentType: 'passport', documentNumber: 'X123',
        nationality: 'Mexicana', costCenter: 'CC-1001',
        emergencyContactName: 'Pepper Potts', emergencyContactPhone: '6560001111',
      },
      'user-1',
      null,
    )

    expect(prisma.passenger.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          position: 'Gerente', department: 'Ventas', documentType: 'passport',
          documentNumber: 'X123', nationality: 'Mexicana', costCenter: 'CC-1001',
          emergencyContactName: 'Pepper Potts', emergencyContactPhone: '6560001111',
        }),
      }),
    )
  })

  it('archives a passenger by setting active to false', async () => {
    vi.mocked(prisma.passenger.findUnique).mockResolvedValue({ id: passenger.id } as never)
    vi.mocked(prisma.passenger.update).mockResolvedValue({ ...passenger, active: false } as never)

    await updatePassenger(passenger.id, { active: false }, 'user-1', null)

    expect(prisma.passenger.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ active: false }) }),
    )
  })

  it('rejects updating a passenger that does not exist', async () => {
    vi.mocked(prisma.passenger.findUnique).mockResolvedValue(null)

    await expect(updatePassenger('missing', { name: 'X' }, 'user-1', null))
      .rejects.toMatchObject({ statusCode: 404 })
  })

  it('filters the list by active state', async () => {
    vi.mocked(prisma.passenger.count).mockResolvedValue(1)
    vi.mocked(prisma.passenger.findMany).mockResolvedValue([passenger] as never)

    await listPassengers({ active: true, page: 1, limit: 20 })

    expect(prisma.passenger.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ active: true }) }),
    )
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
        where: {
          passengerId: passenger.id,
          requestDraft: false,
          archivedAt: null,
        },
        orderBy: { scheduledAt: 'desc' },
      }),
    )
  })
})
