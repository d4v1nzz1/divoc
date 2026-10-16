import { describe, expect, it, vi } from 'vitest'
import type { Prisma } from '@divoc/db'
import { canRegularizeServices } from '@divoc/shared-types'
import { requireRegularizationAccess } from './regularization.service'

describe('regularization current account access', () => {
  it.each(['admin', 'ops', 'coordinador'])('allows active %s accounts in the service layer', async role => {
    const user = { id: 'actor', name: 'Actor', role, active: true }
    const findUnique = vi.fn().mockResolvedValue(user)
    const db = { user: { findUnique } } as unknown as Prisma.TransactionClient
    await expect(requireRegularizationAccess(user.id, db)).resolves.toEqual(user)
    expect(findUnique).toHaveBeenCalledWith({ where: { id: user.id }, select: { id: true, name: true, role: true, active: true } })
    expect(canRegularizeServices(user)).toBe(true)
  })

  it.each([
    { role: 'driver', active: true },
    { role: 'client', active: true },
    { role: 'unknown', active: true },
    { role: 'admin', active: false },
    { role: 'ops', active: false },
    { role: 'coordinador', active: false },
    null,
  ])('rejects revoked, inactive and missing accounts: %j', async user => {
    const db = { user: { findUnique: vi.fn().mockResolvedValue(user) } } as unknown as Prisma.TransactionClient
    await expect(requireRegularizationAccess('actor', db)).rejects.toMatchObject({ statusCode: 403 })
  })

  it.each([null, undefined, { role: 'driver' }, { role: 'client' }, { role: 'unknown' }])('hides UI access for %j', actor => {
    expect(canRegularizeServices(actor)).toBe(false)
  })
})
