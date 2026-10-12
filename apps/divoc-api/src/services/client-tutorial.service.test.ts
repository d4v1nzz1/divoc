import { beforeEach, describe, expect, it, vi } from 'vitest'
vi.mock('@divoc/db', () => ({ prisma: { clientTutorialProgress: { findUnique: vi.fn(), createMany: vi.fn(), updateMany: vi.fn() } } }))
import { prisma } from '@divoc/db'
import { claimClientTutorial, getClientTutorial, updateClientTutorial } from './client-tutorial.service'
const row = { userId: 'user-1', version: 1, status: 'in_progress', step: 3, revision: 4, presentedAt: new Date(), completedAt: null, updatedAt: new Date() }
describe('client tutorial persistence', () => {
  beforeEach(() => { vi.resetAllMocks(); vi.mocked(prisma.clientTutorialProgress.findUnique).mockResolvedValue(row as never); vi.mocked(prisma.clientTutorialProgress.updateMany).mockResolvedValue({ count: 1 }) })
  it('reports a new user as pending without writing from a read', async () => {
    vi.mocked(prisma.clientTutorialProgress.findUnique).mockResolvedValue(null)
    expect(await getClientTutorial('new-user')).toMatchObject({ status: 'pending', step: 0 })
    expect(prisma.clientTutorialProgress.createMany).not.toHaveBeenCalled()
  })
  it('claims the first presentation atomically, then preserves the existing record', async () => {
    vi.mocked(prisma.clientTutorialProgress.createMany).mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 })
    expect((await claimClientTutorial('user-1')).claimed).toBe(true)
    expect((await claimClientTutorial('user-1')).claimed).toBe(false)
    expect(prisma.clientTutorialProgress.createMany).toHaveBeenCalledWith({ data: [{ userId: 'user-1', version: 1 }], skipDuplicates: true })
    expect(prisma.clientTutorialProgress.updateMany).not.toHaveBeenCalled()
  })
  it('scopes progress to the authenticated user and advances only one step', async () => {
    await updateClientTutorial('user-1', { action: 'advance', step: 4, revision: 4 })
    expect(prisma.clientTutorialProgress.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'user-1', revision: 4 }, data: expect.objectContaining({ status: 'in_progress', step: 4, revision: { increment: 1 } }) }))
  })
  it.each([
    { action: 'complete', step: 6, revision: 4 },
    { action: 'advance', step: 6, revision: 4 },
    { action: 'start', step: 2, revision: 4 },
    { action: 'resume', step: 2, revision: 4 },
  ] as const)('rejects invalid transition $action to $step', async command => {
    await expect(updateClientTutorial('user-1', command)).rejects.toMatchObject({ statusCode: 400 })
    expect(prisma.clientTutorialProgress.updateMany).not.toHaveBeenCalled()
  })
  it('rejects stale revisions before writing and conflicts at the compare-and-update boundary', async () => {
    await expect(updateClientTutorial('user-1', { action: 'advance', step: 4, revision: 3 })).rejects.toMatchObject({ statusCode: 409 })
    vi.mocked(prisma.clientTutorialProgress.updateMany).mockResolvedValue({ count: 0 })
    await expect(updateClientTutorial('user-1', { action: 'advance', step: 4, revision: 4 })).rejects.toMatchObject({ statusCode: 409 })
  })
  it('records completion only at the final step', async () => {
    vi.mocked(prisma.clientTutorialProgress.findUnique).mockResolvedValue({ ...row, step: 6 } as never)
    await updateClientTutorial('user-1', { action: 'complete', step: 6, revision: 4 })
    expect(prisma.clientTutorialProgress.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'completed', completedAt: expect.any(Date) }) }))
  })
  it('restarts a completed tutorial without deleting the first presentation or completion history', async () => {
    vi.mocked(prisma.clientTutorialProgress.findUnique).mockResolvedValue({ ...row, step: 6, status: 'completed', completedAt: new Date() } as never)
    await updateClientTutorial('user-1', { action: 'start', step: 1, revision: 4 })
    const change = vi.mocked(prisma.clientTutorialProgress.updateMany).mock.calls[0]![0]!.data!
    expect(change).toMatchObject({ status: 'in_progress', step: 1 })
    expect(change).not.toHaveProperty('presentedAt')
    expect(change).not.toHaveProperty('completedAt')
  })
})
