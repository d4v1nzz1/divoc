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
    user: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn(), count: vi.fn(), findMany: vi.fn() },
    driver: { findUnique: vi.fn(), update: vi.fn() },
    refreshToken: { updateMany: vi.fn() },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(),
  }
  return {
    prisma,
    Prisma: { PrismaClientKnownRequestError: KnownRequestError },
  }
})

import { prisma, Prisma } from '@divoc/db'
import { hash } from 'argon2'
import { createInternalUser, deleteInternalUser, listInternalUsers, updateInternalUser } from './internal-users.service'
import { createInternalUserSchema, updateInternalUserSchema } from '@divoc/shared-types'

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
  profilePhoto: null,
}

describe('internal-users.service', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(hash).mockResolvedValue('secure-hash' as never)
    vi.mocked(prisma.$transaction).mockImplementation((async (input: ((tx: typeof prisma) => unknown) | Promise<unknown>[]) => {
      if (typeof input === 'function') return input(prisma)
      return Promise.all(input)
    }) as never)
    vi.mocked(prisma.user.create).mockResolvedValue(account as never)
    vi.mocked(prisma.user.update).mockResolvedValue(account as never)
    vi.mocked(prisma.auditLog.create).mockResolvedValue({} as never)
    vi.mocked(prisma.refreshToken.updateMany).mockResolvedValue({ count: 1 } as never)
    vi.mocked(prisma.user.delete).mockResolvedValue(account as never)
  })

  it('deletes a duplicate account and audits its identity without credentials or photo', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(account as never)
    await deleteInternalUser(account.id, account.email.toUpperCase(), 'admin-1', null)
    expect(prisma.user.delete).toHaveBeenCalledWith({ where: { id: account.id } })
    expect(prisma.auditLog.create).toHaveBeenCalledWith({ data: {
      action: 'DELETE', resource: 'user_account', resourceId: account.id, userId: 'admin-1', ip: undefined,
      payload: { name: account.name, email: account.email, role: account.role, driverId: null },
    } })
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: 'Serializable' })
  })

  it('preserves the driver photo before deleting their access', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ ...account, role: 'driver', driverId: 'driver-1', profilePhoto: 'photo' } as never)
    await deleteInternalUser(account.id, account.email, 'admin-1', null)
    expect(prisma.driver.update).toHaveBeenCalledWith({ where: { id: 'driver-1' }, data: { profilePhoto: 'photo' } })
    expect(prisma.user.delete).toHaveBeenCalled()
  })

  it.each([
    ['self', account, account.id, account.email, 409],
    ['missing', null, 'admin-1', account.email, 404],
    ['client', { ...account, role: 'client' }, 'admin-1', account.email, 404],
    ['wrong confirmation', account, 'admin-1', 'wrong@example.test', 409],
  ])('rejects deletion: %s', async (_label, user, actor, email, statusCode) => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(user as never)
    await expect(deleteInternalUser(account.id, email, actor, null)).rejects.toMatchObject({ statusCode })
    expect(prisma.user.delete).not.toHaveBeenCalled()
    expect(prisma.auditLog.create).not.toHaveBeenCalled()
  })

  it.each(['P2003', 'P2034'])('reports a safe conflict on %s without a successful deletion audit', async code => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(account as never)
    vi.mocked(prisma.user.delete).mockRejectedValue(new Prisma.PrismaClientKnownRequestError('conflict', { code, clientVersion: 'test' }))
    await expect(deleteInternalUser(account.id, account.email, 'admin-1', null)).rejects.toMatchObject({ statusCode: 409 })
    expect(prisma.auditLog.create).not.toHaveBeenCalled()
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

  it('uses Talento as the source of identity when linking a legacy file', async () => {
    vi.mocked(prisma.driver.findUnique).mockResolvedValue({
      id: 'driver-1', name: 'Nombre del expediente', status: 'available',
    } as never)
    vi.mocked(prisma.user.create).mockResolvedValue({
      ...account,
      role: 'driver',
      driverId: 'driver-1',
      name: 'Nombre capturado por separado', email: 'chofer@divoc.mx',
    } as never)

    await createInternalUser({
      name: 'Nombre capturado por separado',
      email: 'chofer@divoc.mx',
      password: 'temporal-2026',
      role: 'driver',
      driverId: 'driver-1',
    }, 'admin-1', null)

    expect(prisma.user.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ name: 'Nombre capturado por separado' }),
    }))
    expect(prisma.driver.update).toHaveBeenCalledWith({ where: { id: 'driver-1' }, data: {
      name: 'Nombre capturado por separado', email: 'chofer@divoc.mx', profilePhoto: null,
    } })
  })

  it('synchronizes the account email to the linked file without changing its account name', async () => {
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
      name: 'Nombre anterior', email: 'nuevo@divoc.mx',
    } as never)

    await updateInternalUser('user-driver', { email: 'nuevo@divoc.mx' }, 'admin-1', null)

    expect(prisma.user.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ email: 'nuevo@divoc.mx' }),
    }))
    expect(vi.mocked(prisma.user.update).mock.calls[0]![0].data).not.toHaveProperty('name')
    expect(prisma.driver.update).toHaveBeenCalledWith({ where: { id: 'driver-1' }, data: { name: 'Nombre anterior', email: 'nuevo@divoc.mx' } })
  })

  it.each(['admin', 'ops', 'coordinador', 'driver'] as const)('saves and removes the %s photo in Talento without auditing image contents', async role => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ ...account, role, driverId: role === 'driver' ? 'driver-1' : null } as never)
    vi.mocked(prisma.driver.findUnique).mockResolvedValue({ id: 'driver-1', name: 'Chofer', status: 'available', profilePhoto: null } as never)
    const photo = 'data:image/jpeg;base64,/9j/2Q=='
    for (const profilePhoto of [photo, null]) {
      await updateInternalUser(account.id, { profilePhoto }, 'admin-1', null)
      expect(prisma.user.update).toHaveBeenLastCalledWith(expect.objectContaining({ data: expect.objectContaining({ profilePhoto }) }))
    }
    expect(JSON.stringify(vi.mocked(prisma.auditLog.create).mock.calls)).not.toContain(photo)
    expect(prisma.refreshToken.updateMany).not.toHaveBeenCalled()
    expect(prisma.driver.update).not.toHaveBeenCalled()
  })

  it('accepts raster images or removal and rejects URLs, SVG and oversized photos', () => {
    for (const profilePhoto of ['data:image/jpeg;base64,/9j/2Q==', null]) {
      expect(updateInternalUserSchema.safeParse({ profilePhoto }).success).toBe(true)
    }
    for (const profilePhoto of ['https://example.com/image.jpg', 'data:image/svg+xml;base64,PHN2Zz4=', `data:image/jpeg;base64,${'A'.repeat(700_000)}`]) {
      expect(updateInternalUserSchema.safeParse({ profilePhoto }).success).toBe(false)
    }
  })

  it('adopts an unlinked driver photo when creating their access account', async () => {
    const photo = 'data:image/jpeg;base64,/9j/2Q=='
    vi.mocked(prisma.driver.findUnique).mockResolvedValue({ id: 'driver-1', name: 'Chofer', status: 'available', profilePhoto: photo } as never)
    await createInternalUser({ name: 'Chofer', email: 'chofer@divoc.mx', password: 'temporal-2026', role: 'driver', driverId: 'driver-1' }, 'admin-1', null)
    expect(prisma.user.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ profilePhoto: photo }) }))
    expect(prisma.driver.update).toHaveBeenCalledWith({ where: { id: 'driver-1' }, data: expect.objectContaining({ profilePhoto: null }) })
  })

  it.each(['target-photo', null])('preserves the former driver photo and adopts the destination photo (%s) on reassignment', async profilePhoto => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ ...account, role: 'driver', driverId: 'old-driver', profilePhoto: 'old-photo' } as never)
    vi.mocked(prisma.driver.findUnique).mockResolvedValue({ id: 'new-driver', name: 'Otro chofer', status: 'available', profilePhoto } as never)
    await updateInternalUser(account.id, { driverId: 'new-driver' }, 'admin-1', null)
    expect(prisma.driver.update).toHaveBeenCalledWith({ where: { id: 'old-driver' }, data: { profilePhoto: 'old-photo' } })
    expect(prisma.user.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ driverId: 'new-driver', profilePhoto }) }))
    expect(prisma.driver.update).toHaveBeenCalledWith({ where: { id: 'new-driver' }, data: expect.objectContaining({ profilePhoto: null }) })
    expect(prisma.refreshToken.updateMany).toHaveBeenCalled()
  })

  it('keeps the photo with both the person and the unlinked driver record on a role change', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ ...account, role: 'driver', driverId: 'old-driver', profilePhoto: 'photo' } as never)
    await updateInternalUser(account.id, { role: 'ops' }, 'admin-1', null)
    expect(prisma.driver.update).toHaveBeenCalledWith({ where: { id: 'old-driver' }, data: { profilePhoto: 'photo' } })
    const data = vi.mocked(prisma.user.update).mock.calls[0]![0].data
    expect(data.driverId).toBeNull()
    expect(data).not.toHaveProperty('profilePhoto')
  })

  it.each([undefined, null])('creates a pending driver without a file (%s)', async driverId => {
    const data = { name: 'Conductor pendiente', email: 'pending@example.test', role: 'driver' as const, password: 'temporal-2026', driverId }
    expect(createInternalUserSchema.safeParse(data).success).toBe(true)
    await createInternalUser(data, 'admin-1', null)
    expect(prisma.user.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ driverId: null, name: data.name, role: 'driver' }) }))
    expect(prisma.driver.findUnique).not.toHaveBeenCalled()
    expect(prisma.driver.update).not.toHaveBeenCalled()
  })

  it.each([{ active: false }, { active: true }, { password: 'replacement-2026' }, { name: 'Nombre actualizado' }, { role: 'ops' as const }])('updates a pending driver (%j)', async data => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ ...account, role: 'driver' } as never)
    await updateInternalUser(account.id, data, 'admin-1', null)
    expect(prisma.user.update).toHaveBeenCalled()
    expect(prisma.driver.findUnique).not.toHaveBeenCalled()
    expect(prisma.driver.update).not.toHaveBeenCalled()
  })

  it('changes another role to driver without requiring a file', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(account as never)
    await updateInternalUser(account.id, { role: 'driver' }, 'admin-1', null)
    expect(prisma.user.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ role: 'driver', driverId: null }) }))
  })

  it('deletes a pending account without touching operational files', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ ...account, role: 'driver' } as never)
    await deleteInternalUser(account.id, account.email, 'admin-1', null)
    expect(prisma.user.delete).toHaveBeenCalled()
    expect(prisma.driver.update).not.toHaveBeenCalled()
  })

  it.each([['email', 'correo'], ['driver_id', 'cuenta asignada']])('reports a clear duplicate %s conflict', async (field, message) => {
    vi.mocked(prisma.user.create).mockRejectedValue(new Prisma.PrismaClientKnownRequestError('duplicate', { code: 'P2002', clientVersion: 'test', meta: { target: [field] } }))
    await expect(createInternalUser({ name: 'Conductor', email: 'pending@example.test', role: 'driver', password: 'temporal-2026' }, 'admin-1', null)).rejects.toThrow(message)
  })
})
