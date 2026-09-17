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
): Promise<{ id: string; name: string }> {
  const driver = await prisma.driver.findUnique({
    where: { id: driverId },
    select: { id: true, name: true, status: true },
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
  const driver = data.role === 'driver'
    ? await getDriverIdentity(data.driverId!, { requireActive: true })
    : null
  const passwordHash = await argon2.hash(data.password)

  try {
    return await prisma.$transaction(async tx => {
      const user = await tx.user.create({
        data: {
          name: driver?.name ?? data.name.trim(),
          email: data.email.trim().toLowerCase(),
          passwordHash,
          role: data.role,
          driverId: data.role === 'driver' ? data.driverId : null,
        },
        select: internalUserSelect,
      })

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
    })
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
  const existing = await prisma.user.findUnique({
    where: { id },
    select: { id: true, name: true, email: true, role: true, active: true, driverId: true },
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
  if (nextRole === 'driver' && !nextDriverId) {
    throw statusError('Seleccione el expediente del chofer', 400)
  }
  const driver = nextDriverId
    ? await getDriverIdentity(nextDriverId, { requireActive: nextDriverId !== existing.driverId })
    : null

  const passwordHash = data.password ? await argon2.hash(data.password) : undefined
  const shouldRevokeSessions = data.active === false || data.role !== undefined || passwordHash !== undefined

  try {
    return await prisma.$transaction(async tx => {
      const user = await tx.user.update({
        where: { id },
        data: {
          ...(nextRole === 'driver'
            ? { name: driver!.name }
            : data.name !== undefined && { name: data.name.trim() }),
          ...(data.email !== undefined && { email: data.email.trim().toLowerCase() }),
          ...(data.role !== undefined && { role: data.role }),
          ...(data.active !== undefined && { active: data.active }),
          ...(passwordHash !== undefined && { passwordHash }),
          driverId: nextDriverId,
        },
        select: internalUserSelect,
      })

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
    })
  } catch (error) {
    handleKnownPrismaError(error)
  }
}
