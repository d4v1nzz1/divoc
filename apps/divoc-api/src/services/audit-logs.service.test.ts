import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: {
    auditLog: { count: vi.fn(), findMany: vi.fn() },
    $transaction: vi.fn(),
  },
  Prisma: {},
}))

import { prisma } from '@divoc/db'
import { listAuditLogs } from './audit-logs.service'

describe('audit-logs.service', () => {
  beforeEach(() => vi.clearAllMocks())

  it('builds a date-range where clause and paginates the result', async () => {
    vi.mocked(prisma.$transaction).mockResolvedValue([2, [{ id: 'log-1' }, { id: 'log-2' }]] as never)

    const result = await listAuditLogs({
      page: 1, limit: 20, action: 'LOGIN', from: '2026-07-01T00:00:00.000Z',
    } as never)

    expect(prisma.$transaction).toHaveBeenCalledTimes(1)
    expect(result.meta.total).toBe(2)
    expect(result.data).toHaveLength(2)
  })

  it('filters by action, resource, resourceId and userId when given', async () => {
    vi.mocked(prisma.$transaction).mockImplementation(
      ((ops: Promise<unknown>[]) => Promise.all(ops)) as never,
    )
    vi.mocked(prisma.auditLog.count).mockResolvedValue(0)
    vi.mocked(prisma.auditLog.findMany).mockResolvedValue([])

    await listAuditLogs({
      page: 1, limit: 20, action: 'DELETE', resource: 'vehicle',
      resourceId: 'veh-1', userId: 'user-1',
    } as never)

    expect(prisma.auditLog.count).toHaveBeenCalledWith({
      where: { action: 'DELETE', resource: 'vehicle', resourceId: 'veh-1', userId: 'user-1' },
    })
  })
})
