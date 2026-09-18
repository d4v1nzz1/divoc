import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: {
    driver: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
      findMany: vi.fn(),
    },
    user: { updateMany: vi.fn() },
    reservation: { findMany: vi.fn() },
    patrimonialRecord: { findMany: vi.fn() },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(),
  },
  Prisma: {
    PrismaClientKnownRequestError: class extends Error {
      code: string
      meta?: { target?: string[] }
      constructor(message: string, options: { code: string; meta?: { target?: string[] } }) {
        super(message)
        this.code = options.code
        this.meta = options.meta
      }
    },
    Decimal: class Decimal {
      constructor(public value: number) {}
      toString() { return String(this.value) }
    },
    JsonNull: null,
  },
}))

vi.mock('../realtime/socket', () => ({
  emitToOps: vi.fn(),
  emitDashboardUpdate: vi.fn(),
  emitToDriver: vi.fn(),
  emitToPassenger: vi.fn(),
}))

import { prisma } from '@divoc/db'
import { emitToOps } from '../realtime/socket'
import { createDriver, getDriver, getDriverAvailability, updateDriver } from './drivers.service'
import { updateDriverSchema } from '@divoc/shared-types'

const driver = {
  id: 'driver-1',
  name: 'Fernando Cano',
  phone: '6571015301',
  email: null,
  license: '12100000383',
  licenseExpiry: null,
  status: 'available',
  modality: 'mixed',
  commissionPct: null,
  baseSalary: null,
  rating: null,
  documents: null,
  notes: null,
  createdAt: new Date(),
  updatedAt: new Date(),
}

describe('drivers.service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.$transaction).mockImplementation((async (callback: (tx: typeof prisma) => unknown) => callback(prisma)) as never)
    vi.mocked(prisma.auditLog.create).mockResolvedValue({} as never)
    vi.mocked(prisma.patrimonialRecord.findMany).mockResolvedValue([])
  })

  it('creates a driver and writes an audit log', async () => {
    vi.mocked(prisma.driver.create).mockResolvedValue(driver as never)

    const result = await createDriver(
      { name: 'Fernando Cano', license: '12100000383', modality: 'mixed' } as never,
      'user-1',
      null,
    )

    expect(result.license).toBe('12100000383')
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ resource: 'driver', resourceId: driver.id }),
      }),
    )
  })

  it('turns a P2002 unique violation into a 409 on create', async () => {
    const { Prisma } = await import('@divoc/db')
    vi.mocked(prisma.driver.create).mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('duplicate', { code: 'P2002', meta: { target: ['license'] } } as never),
    )

    await expect(
      createDriver({ name: 'Dup', license: '12100000383', modality: 'mixed' } as never, 'user-1', null),
    ).rejects.toMatchObject({ statusCode: 409 })
  })

  it('throws 404 when the driver does not exist', async () => {
    vi.mocked(prisma.driver.findUnique).mockResolvedValue(null)

    await expect(getDriver('missing')).rejects.toMatchObject({ statusCode: 404 })
  })

  it('saves and removes profile photos without putting their contents in the audit log', async () => {
    vi.mocked(prisma.driver.findUnique).mockResolvedValue(driver as never)
    vi.mocked(prisma.driver.update).mockResolvedValue(driver as never)
    const photo = 'data:image/jpeg;base64,/9j/2Q=='
    await updateDriver(driver.id, { profilePhoto: photo }, 'user-1', null)
    expect(prisma.driver.update).toHaveBeenLastCalledWith(expect.objectContaining({ data: { profilePhoto: photo } }))
    expect(JSON.stringify(vi.mocked(prisma.auditLog.create).mock.calls)).not.toContain(photo)
    await updateDriver(driver.id, { profilePhoto: null }, 'user-1', null)
    expect(prisma.driver.update).toHaveBeenLastCalledWith(expect.objectContaining({ data: { profilePhoto: null } }))
  })

  it('accepts raster profile photos and rejects external URLs, SVG, and oversized payloads', () => {
    expect(updateDriverSchema.safeParse({ profilePhoto: 'data:image/jpeg;base64,/9j/2Q==' }).success).toBe(true)
    expect(updateDriverSchema.safeParse({ profilePhoto: null }).success).toBe(true)
    for (const profilePhoto of ['https://example.com/image.jpg', 'data:image/svg+xml;base64,PHN2Zz4=', `data:image/jpeg;base64,${'A'.repeat(700_000)}`]) {
      expect(updateDriverSchema.safeParse({ profilePhoto }).success).toBe(false)
    }
  })

  it('emits a status-changed event when updateDriver changes status', async () => {
    vi.mocked(prisma.driver.findUnique).mockResolvedValue({
      id: driver.id, status: 'available', name: driver.name,
    } as never)
    vi.mocked(prisma.driver.update).mockResolvedValue({ ...driver, status: 'busy' } as never)

    await updateDriver(driver.id, { status: 'busy' } as never, 'user-1', null)

    expect(emitToOps).toHaveBeenCalledWith('driver:status_changed', expect.objectContaining({
      id: driver.id, from: 'available', to: 'busy',
    }))
  })

  it('keeps the linked account name aligned with the driver record', async () => {
    vi.mocked(prisma.driver.findUnique).mockResolvedValue({
      id: driver.id, status: 'available', name: driver.name,
    } as never)
    vi.mocked(prisma.driver.update).mockResolvedValue({ ...driver, name: 'Fernando Cano Gutiérrez' } as never)
    vi.mocked(prisma.user.updateMany).mockResolvedValue({ count: 1 } as never)

    await updateDriver(driver.id, { name: 'Fernando Cano Gutiérrez' } as never, 'user-1', null)

    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      where: { driverId: driver.id },
      data: { name: 'Fernando Cano Gutiérrez' },
    })
  })

  it('flags an expired license as unavailable in getDriverAvailability', async () => {
    vi.mocked(prisma.driver.findUnique).mockResolvedValue({
      id: driver.id, name: driver.name, status: 'available',
      licenseExpiry: new Date('2020-01-01'),
    } as never)
    vi.mocked(prisma.reservation.findMany).mockResolvedValue([])

    const result = await getDriverAvailability(driver.id)

    expect(result.licenseExpired).toBe(true)
    expect(result.available).toBe(false)
  })
})
