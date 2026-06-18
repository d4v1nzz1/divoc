import { prisma, Prisma } from '@divoc/db'
import type { AuditLogFilters } from '@divoc/shared-types'

export async function listAuditLogs(filters: AuditLogFilters) {
  const where: Prisma.AuditLogWhereInput = {
    ...(filters.action && { action: filters.action as never }),
    ...(filters.resource && { resource: filters.resource }),
    ...(filters.resourceId && { resourceId: filters.resourceId }),
    ...(filters.userId && { userId: filters.userId }),
    ...((filters.from || filters.to) && {
      timestamp: {
        ...(filters.from && { gte: new Date(filters.from) }),
        ...(filters.to && { lte: new Date(filters.to) }),
      },
    }),
  }

  const [total, data] = await prisma.$transaction([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      select: {
        id: true,
        action: true,
        resource: true,
        resourceId: true,
        payload: true,
        ip: true,
        userAgent: true,
        timestamp: true,
        userId: true,
        userEmail: true,
        user: {
          select: { name: true, email: true, role: true },
        },
      },
      orderBy: { timestamp: 'desc' },
      skip: (filters.page - 1) * filters.limit,
      take: filters.limit,
    }),
  ])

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
