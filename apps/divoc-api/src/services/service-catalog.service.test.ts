import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: {
    serviceCatalog: { findMany: vi.fn() },
  },
}))

import { prisma } from '@divoc/db'
import { listPublicServices } from './service-catalog.service'

describe('service-catalog.service', () => {
  beforeEach(() => vi.clearAllMocks())

  it('only queries active catalog items, ordered by their display order', async () => {
    vi.mocked(prisma.serviceCatalog.findMany).mockResolvedValue([
      { id: '1', slug: 'local', name: 'Local', description: null, baseFare: null, imageUrl: null, order: 1 },
    ] as never)

    const result = await listPublicServices()

    expect(prisma.serviceCatalog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { active: true }, orderBy: { order: 'asc' } }),
    )
    expect(result).toHaveLength(1)
  })

  it('returns an empty array when there are no active services', async () => {
    vi.mocked(prisma.serviceCatalog.findMany).mockResolvedValue([])

    expect(await listPublicServices()).toEqual([])
  })
})
