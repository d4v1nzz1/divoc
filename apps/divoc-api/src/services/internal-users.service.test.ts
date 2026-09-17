import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('argon2', () => ({ hash: vi.fn(async () => 'secure-hash') }))

vi.mock('@divoc/db', () => {
  class KnownRequestError extends Error {
    code: string
    meta?: { target?: string[] }
    constructor(message: string, options: { code: string; meta?: { target?: string[] } }) {
      super(message)
      this.code = options.code
      this.meta = options.meta
    }
  }
  const prisma = {
    user: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), count: vi.fn(), findMany: vi.fn() },
    driver: { findUnique: vi.fn() },
    refreshToken: { updateMany: vi.fn() },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(),
  }
  return {
    prisma,
    Prisma: { PrismaClientKnownRequestError: KnownRequestError },
  }
})

import { prisma } from '@divoc/db'
import { createInternalUser, listInternalUsers, updateInternalUser } from './internal-users.service'

const account = {
  id: 'user-2',
  name: 'Operaciones Turno B',
  email: 'turnob@divoc.mx',
  role: 'ops',
  active: true,
  lastLogin: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  driverId: null,
  driver: null,
}

describe('internal-users.service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.$transaction).mockImplementation((async (input: ((tx: typeof prisma) => unknown) | Promise<unknown>[]) => {
      if (typeof input === 'function') return input(prisma)
      return Promise.all(input)
    }) as never)
    vi.mocked(prisma.user.create).mockResolvedValue(account as never)
    vi.mocked(prisma.user.update).mockResolvedValue(account as never)
    vi.mocked(prisma.auditLog.create).mockResolvedValue({} as never)
    vi.mocked(prisma.refreshToken.updateMany).mockResolvedValue({ count: 1 } as never)
  })

  it('includes coordinadores in the internal user directory', async () => {
    vi.mocked(prisma.user.count).mockResolvedValue(1)
    vi.mocked(prisma.user.findMany).mockResolvedValue([{ ...account, role: 'coordinador' }] as never)
    const result = await listInternalUsers({ page: 1, limit: 50 }, 'admin-1', null)
    expect(prisma.user.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ role: { in: expect.arrayContaining(['coordinador']) } }),
    }))
    expect(result.data[0]?.role).toBe('coordinador')
  })

  it('changes an internal account to coordinador and revokes refresh sessions', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(account as never)
    await updateInternalUser(account.id, { role: 'coordinador' }, 'admin-1', null)
    expect(prisma.user.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ role: 'coordinador', driverId: null }),
    }))
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: account.id, revoked: false },
    }))
  })

  it('hashes the password and audits account creation without storing the secret in the audit payload', async () => {
    await createInternalUser({
      name: account.name,
      email: 'TurnoB@DIVOC.mx',
      password: 'temporal-2026',
      role: 'ops',
      driverId: null,
    }, 'admin-1', null)

    expect(prisma.user.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ email: 'turnob@divoc.mx', passwordHash: 'secure-hash' }),
    }))
    const auditPayload = vi.mocked(prisma.auditLog.create).mock.calls[0]?.[0].data.payload
    expect(JSON.stringify(auditPayload)).not.toContain('temporal-2026')
    expect(JSON.stringify(auditPayload)).not.toContain('secure-hash')
  })

  it('prevents an administrator from deactivating their own account', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      id: 'admin-1', name: 'Admin', email: 'admin@divoc.mx', role: 'admin', active: true, driverId: null,
    } as never)

    await expect(updateInternalUser('admin-1', { active: false }, 'admin-1', null))
      .rejects.toMatchObject({ statusCode: 409 })
    expect(prisma.user.update).not.toHaveBeenCalled()
  })

  it('revokes open sessions when access is deactivated', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      id: account.id, name: account.name, email: account.email, role: 'ops', active: true, driverId: null,
    } as never)
    vi.mocked(prisma.user.update).mockResolvedValue({ ...account, active: false } as never)

    await updateInternalUser(account.id, { active: false }, 'admin-1', null)

    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: account.id, revoked: false },
    }))
  })

  it('uses the driver record as the source of the account name', async () => {
    vi.mocked(prisma.driver.findUnique).mockResolvedValue({
      id: 'driver-1', name: 'Nombre del expediente', status: 'available',
    } as never)
    vi.mocked(prisma.user.create).mockResolvedValue({
      ...account,
      role: 'driver',
      driverId: 'driver-1',
      name: 'Nombre del expediente',
    } as never)

    await createInternalUser({
      name: 'Nombre capturado por separado',
      email: 'chofer@divoc.mx',
      password: 'temporal-2026',
      role: 'driver',
      driverId: 'driver-1',
    }, 'admin-1', null)

    expect(prisma.user.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ name: 'Nombre del expediente' }),
    }))
  })

  it('restores the driver record name when a linked account is updated', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      id: 'user-driver',
      name: 'Nombre anterior',
      email: 'chofer@divoc.mx',
      role: 'driver',
      active: true,
      driverId: 'driver-1',
    } as never)
    vi.mocked(prisma.driver.findUnique).mockResolvedValue({
      id: 'driver-1', name: 'Nombre del expediente', status: 'available',
    } as never)
    vi.mocked(prisma.user.update).mockResolvedValue({
      ...account,
      id: 'user-driver',
      role: 'driver',
      driverId: 'driver-1',
      name: 'Nombre del expediente',
    } as never)

    await updateInternalUser('user-driver', { email: 'nuevo@divoc.mx' }, 'admin-1', null)

    expect(prisma.user.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ name: 'Nombre del expediente' }),
    }))
  })
})
