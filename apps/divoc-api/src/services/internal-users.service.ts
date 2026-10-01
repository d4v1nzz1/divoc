import * as argon2 from 'argon2'
import { prisma, Prisma } from '@divoc/db'
import type {
  CreateInternalUserPayload,
  InternalUserFilters,
  InternalUserRole,
  UpdateInternalUserPayload,
} from '@divoc/shared-types'

const internalUserSelect = {
  id: true,
  name: true,
  profilePhoto: true,
  email: true,
  role: true,
  active: true,
  lastLogin: true,
  createdAt: true,
  updatedAt: true,
  driverId: true,
  driver: { select: { id: true, name: true, license: true, status: true } },
} as const

function statusError(message: string, statusCode: number): Error & { statusCode: number } {
  return Object.assign(new Error(message), { statusCode })
}

function handleKnownPrismaError(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
    throw statusError('La cuenta cambió mientras se guardaba. Actualice Talento e intente nuevamente.', 409)
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    const target = Array.isArray(error.meta?.target) ? error.meta.target.join(',') : String(error.meta?.target ?? '')
    if (target.includes('driver')) {
      throw statusError('El chofer seleccionado ya tiene una cuenta asignada', 409)
    }
    throw statusError('Ya existe una cuenta con ese correo electrónico', 409)
  }
  throw error
}

async function getDriverIdentity(
  driverId: string,
  options: { requireActive: boolean },
  tx: Prisma.TransactionClient,
): Promise<{ id: string; name: string; profilePhoto: string | null }> {
  const driver = await tx.driver.findUnique({
    where: { id: driverId },
    select: { id: true, name: true, status: true, profilePhoto: true },
  })
  if (!driver) throw statusError('El expediente del chofer no existe', 400)
  if (options.requireActive && driver.status === 'inactive') {
    throw statusError('No se puede asignar una cuenta a un chofer inactivo', 409)
  }
  return driver
}

export async function listInternalUsers(
  filters: InternalUserFilters,
  actorId: string,
  ip: string | null,
) {
  const where: Prisma.UserWhereInput = {
    role: filters.role ? filters.role : { in: ['admin', 'ops', 'coordinador', 'driver'] },
    ...(filters.active !== undefined && { active: filters.active }),
    ...(filters.search && {
      OR: [
        { name: { contains: filters.search, mode: 'insensitive' } },
        { email: { contains: filters.search, mode: 'insensitive' } },
        { driver: { is: { name: { contains: filters.search, mode: 'insensitive' } } } },
      ],
    }),
  }

  const [total, data] = await prisma.$transaction([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      select: internalUserSelect,
      orderBy: [{ active: 'desc' }, { name: 'asc' }],
      skip: (filters.page - 1) * filters.limit,
      take: filters.limit,
    }),
  ])

  await prisma.auditLog.create({
    data: {
      action: 'ACCESS',
      resource: 'user_account',
      userId: actorId,
      ip: ip ?? undefined,
      payload: { filters: { role: filters.role ?? null, active: filters.active ?? null } },
    },
  })

  return {
    data,
    meta: {
      page: filters.page,
      limit: filters.limit,
      total,
      totalPages: Math.ceil(total / filters.limit),
    },
  }
}

export async function createInternalUser(
  data: CreateInternalUserPayload,
  actorId: string,
  ip: string | null,
) {
  const passwordHash = await argon2.hash(data.password)

  try {
    return await prisma.$transaction(async tx => {
      const driver = data.role === 'driver' && data.driverId
        ? await getDriverIdentity(data.driverId, { requireActive: true }, tx)
        : null
      const user = await tx.user.create({
        data: {
          name: data.name.trim(),
          email: data.email.trim().toLowerCase(),
          passwordHash,
          role: data.role,
          driverId: driver?.id ?? null,
          profilePhoto: data.profilePhoto !== undefined ? data.profilePhoto : driver?.profilePhoto ?? null,
        },
        select: internalUserSelect,
      })

      if (driver) {
        await tx.driver.update({ where: { id: driver.id }, data: {
          name: user.name, email: user.email, profilePhoto: null,
        } })
      }

      await tx.auditLog.create({
        data: {
          action: 'CREATE',
          resource: 'user_account',
          resourceId: user.id,
          userId: actorId,
          ip: ip ?? undefined,
          payload: {
            name: user.name,
            email: user.email,
            role: user.role,
            driverId: user.driverId,
          },
        },
      })
      return user
    }, { isolationLevel: 'Serializable' })
  } catch (error) {
    handleKnownPrismaError(error)
  }
}

export async function updateInternalUser(
  id: string,
  data: UpdateInternalUserPayload,
  actorId: string,
  ip: string | null,
) {
  const passwordHash = data.password ? await argon2.hash(data.password) : undefined

  try {
    return await prisma.$transaction(async tx => {
      const existing = await tx.user.findUnique({
        where: { id },
        select: { id: true, name: true, email: true, role: true, active: true, driverId: true, profilePhoto: true },
      })
      if (!existing || existing.role === 'client') throw statusError('La cuenta no existe', 404)

      if (id === actorId && data.active === false) {
        throw statusError('No puede desactivar su propia cuenta', 409)
      }
      if (id === actorId && data.role && data.role !== 'admin') {
        throw statusError('No puede quitarse su propio rol de administrador', 409)
      }

      const nextRole = (data.role ?? existing.role) as InternalUserRole
      const nextDriverId = nextRole === 'driver'
        ? (data.driverId !== undefined ? data.driverId : existing.driverId)
        : null
      if (nextRole !== 'driver' && data.driverId) {
        throw statusError('Solo las cuentas de conductor pueden vincularse a un chofer', 400)
      }
      const assignmentChanged = nextDriverId !== existing.driverId
      const shouldRevokeSessions = data.active === false || data.role !== undefined || passwordHash !== undefined || assignmentChanged
      const driver = nextDriverId
        ? await getDriverIdentity(nextDriverId, { requireActive: assignmentChanged }, tx)
        : null
      // Preserve the old person's photo on their now-unlinked operational record.
      if (assignmentChanged && existing.driverId) {
        await tx.driver.update({
          where: { id: existing.driverId },
          data: { profilePhoto: existing.profilePhoto },
        })
      }
      const user = await tx.user.update({
        where: { id },
        data: {
          ...(data.name !== undefined && { name: data.name.trim() }),
          ...(data.email !== undefined && { email: data.email.trim().toLowerCase() }),
          ...(data.role !== undefined && { role: data.role }),
          ...(data.active !== undefined && { active: data.active }),
          ...(passwordHash !== undefined && { passwordHash }),
          driverId: nextDriverId,
          ...(data.profilePhoto !== undefined
            ? { profilePhoto: data.profilePhoto }
            : assignmentChanged && driver
              ? { profilePhoto: existing.driverId ? driver.profilePhoto ?? null : existing.profilePhoto ?? driver.profilePhoto ?? null }
              : {}),
        },
        select: internalUserSelect,
      })

      // Once linked, Talento owns identity; Choferes keeps a synchronized copy.
      if (driver && (assignmentChanged || data.name !== undefined || data.email !== undefined)) {
        await tx.driver.update({ where: { id: driver.id }, data: {
          name: user.name, email: user.email, ...(assignmentChanged && { profilePhoto: null }),
        } })
      }

      if (shouldRevokeSessions) {
        await tx.refreshToken.updateMany({
          where: { userId: id, revoked: false },
          data: { revoked: true, revokedAt: new Date() },
        })
      }

      await tx.auditLog.create({
        data: {
          action: 'UPDATE',
          resource: 'user_account',
          resourceId: id,
          userId: actorId,
          ip: ip ?? undefined,
          payload: {
            fields: Object.keys(data).filter(field => field !== 'password'),
            passwordReset: passwordHash !== undefined,
            previousRole: existing.role,
            role: user.role,
            previousActive: existing.active,
            active: user.active,
          },
        },
      })
      return user
    }, { isolationLevel: 'Serializable' })
  } catch (error) {
    handleKnownPrismaError(error)
  }
}

export async function deleteInternalUser(id: string, confirmationEmail: string, actorId: string, ip: string | null) {
  try {
    return await prisma.$transaction(async tx => {
      if (id === actorId) throw statusError('No puede eliminar su propia cuenta', 409)
      const existing = await tx.user.findUnique({
        where: { id },
        select: { id: true, name: true, email: true, role: true, driverId: true, profilePhoto: true },
      })
      if (!existing || existing.role === 'client') throw statusError('La cuenta no existe', 404)
      if (confirmationEmail.trim().toLowerCase() !== existing.email.toLowerCase()) {
        throw statusError('El correo de confirmación no coincide con la cuenta. Actualice Talento e intente nuevamente.', 409)
      }
      // The operational driver and their photo outlive the login account.
      if (existing.driverId) {
        await tx.driver.update({ where: { id: existing.driverId }, data: { profilePhoto: existing.profilePhoto } })
      }
      // Refresh tokens cascade; operational records are never cascade-deleted.
      // Restrictive foreign keys prevent deleting required document authors.
      await tx.user.delete({ where: { id } })
      await tx.auditLog.create({
        data: {
          action: 'DELETE', resource: 'user_account', resourceId: id, userId: actorId,
          ip: ip ?? undefined,
          payload: { name: existing.name, email: existing.email, role: existing.role, driverId: existing.driverId },
        },
      })
      return { id: existing.id, driverId: existing.driverId }
    }, { isolationLevel: 'Serializable' })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
      throw statusError('Esta cuenta tiene documentos o movimientos que requieren conservar su autoría. Desactive su acceso en lugar de eliminarla.', 409)
    }
    handleKnownPrismaError(error)
  }
}
