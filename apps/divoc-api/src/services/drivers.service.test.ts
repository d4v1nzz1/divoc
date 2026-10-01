import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: {
    driver: {
      findUnique: vi.fn(),
      findUniqueOrThrow: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
      findMany: vi.fn(),
    },
    user: { updateMany: vi.fn(), findUnique: vi.fn(), count: vi.fn(), findMany: vi.fn() },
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
import { completeDriver, createDriver, getDriver, getDriverAvailability, listPendingDrivers, updateDriver } from './drivers.service'
import { completeDriverSchema, createDriverSchema, updateDriverSchema } from '@divoc/shared-types'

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
    vi.resetAllMocks()
    vi.mocked(prisma.$transaction).mockImplementation((async (input: ((tx: typeof prisma) => unknown) | Promise<unknown>[]) => typeof input === 'function' ? input(prisma) : Promise.all(input)) as never)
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

  it('rejects photo writes through Choferes, including removal', () => {
    for (const profilePhoto of ['data:image/jpeg;base64,/9j/2Q==', null]) {
      expect(updateDriverSchema.safeParse({ profilePhoto }).success).toBe(false)
      expect(createDriverSchema.safeParse({ name: driver.name, license: driver.license, modality: 'mixed', profilePhoto }).success).toBe(false)
    }
  })

  it.each([
    [{ profilePhoto: 'talent-photo' }, 'talent-photo'],
    [{ profilePhoto: null }, null],
    [null, 'legacy-photo'],
  ])('reads the authoritative photo and hides the access account (%j)', async (userAccount, expected) => {
    vi.mocked(prisma.driver.findUnique).mockResolvedValue({ ...driver, profilePhoto: 'legacy-photo', userAccount } as never)
    const result = await getDriver(driver.id)
    expect(result.profilePhoto).toBe(expected)
    expect(result).not.toHaveProperty('userAccount')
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

  it('blocks identity edits in Choferes for a linked account', async () => {
    vi.mocked(prisma.driver.findUnique).mockResolvedValue({
      id: driver.id, status: 'available', name: driver.name,
    } as never)
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ name: driver.name, email: 'driver@example.test' } as never)
    await expect(updateDriver(driver.id, { name: 'Fernando Cano Gutiérrez' }, 'user-1', null)).rejects.toMatchObject({ statusCode: 409 })
    expect(prisma.driver.update).not.toHaveBeenCalled()
    expect(prisma.user.updateMany).not.toHaveBeenCalled()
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

  it('lists pending identities without exposing credentials or requiring admin account access', async () => {
    vi.mocked(prisma.user.count).mockResolvedValue(1)
    vi.mocked(prisma.user.findMany).mockResolvedValue([{ id: 'pending', name: 'Conductor' }] as never)
    const result = await listPendingDrivers({ page: 1, limit: 20 })
    expect(result.meta.total).toBe(1)
    expect(prisma.user.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { role: 'driver', driverId: null },
      select: { id: true, name: true, email: true, profilePhoto: true, active: true } }))
  })

  it('atomically completes a file using the original account identity', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ id: 'pending', role: 'driver', driverId: null, name: 'Nombre Talento', email: 'talento@example.test' } as never)
    vi.mocked(prisma.driver.create).mockResolvedValue(driver as never)
    vi.mocked(prisma.user.updateMany).mockResolvedValue({ count: 1 })
    vi.mocked(prisma.driver.findUniqueOrThrow).mockResolvedValue({ ...driver, userAccount: { profilePhoto: 'foto' } } as never)
    const result = await completeDriver('pending', { license: 'lic-12345', modality: 'salary' }, 'admin', null)
    expect(result.profilePhoto).toBe('foto')
    expect(prisma.driver.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ name: 'Nombre Talento', email: 'talento@example.test', license: 'LIC-12345' }) }))
    expect(prisma.user.updateMany).toHaveBeenCalledWith({ where: { id: 'pending', role: 'driver', driverId: null }, data: { driverId: driver.id } })
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: 'Serializable' })
    expect(prisma.auditLog.create).toHaveBeenCalledTimes(2)
  })

  it.each([null, { role: 'ops', driverId: null }, { role: 'driver', driverId: 'existing' }])('rejects missing, changed or already completed accounts (%j)', async account => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(account as never)
    await expect(completeDriver('pending', { license: 'LIC-12345', modality: 'salary' }, 'admin', null)).rejects.toMatchObject({ statusCode: account?.driverId ? 409 : 404 })
    expect(prisma.driver.create).not.toHaveBeenCalled()
  })

  it('aborts completion when the conditional account claim loses a race', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ role: 'driver', driverId: null, name: driver.name } as never)
    vi.mocked(prisma.driver.create).mockResolvedValue(driver as never)
    vi.mocked(prisma.user.updateMany).mockResolvedValue({ count: 0 })
    await expect(completeDriver('pending', { license: 'LIC-12345', modality: 'salary' }, 'admin', null)).rejects.toMatchObject({ statusCode: 409 })
    expect(prisma.auditLog.create).not.toHaveBeenCalled()
  })

  it('rejects identity, account access and credential writes during completion', () => {
    const operational = { license: 'LIC-12345', modality: 'salary' }
    expect(completeDriverSchema.safeParse(operational).success).toBe(true)
    for (const extra of [{ name: 'Otro' }, { email: 'other@example.test' }, { password: 'new-password' }, { role: 'admin' }, { active: true }, { driverId: driver.id }, { profilePhoto: null }]) {
      expect(completeDriverSchema.safeParse({ ...operational, ...extra }).success).toBe(false)
    }
  })
})
