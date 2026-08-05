import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', async importOriginal => {
  const actual = await importOriginal<typeof import('@divoc/db')>()
  return {
    ...actual,
    prisma: {
      $transaction: vi.fn(),
      notification: {
        updateMany: vi.fn(),
        findUnique: vi.fn(),
        findUniqueOrThrow: vi.fn(),
        update: vi.fn(),
      },
      passengerChangeRequest: { update: vi.fn() },
      auditLog: { create: vi.fn() },
    },
  }
})

vi.mock('../realtime/socket', () => ({ emitToOps: vi.fn() }))

import { prisma } from '@divoc/db'
import { claimNotification, resolveNotification } from './notifications.service'

describe('notifications.service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.$transaction).mockImplementation(async callback => callback(prisma as never))
  })

  it('returns 409 when two operators try to take the same alert', async () => {
    vi.mocked(prisma.notification.updateMany).mockResolvedValue({ count: 0 } as never)
    vi.mocked(prisma.notification.findUnique).mockResolvedValue({
      status: 'in_progress',
      claimedById: 'other-user',
    } as never)

    await expect(claimNotification('notification-1', 'user-1', null))
      .rejects.toMatchObject({ statusCode: 409 })
  })

  it('requires a claimed alert and an outcome for passenger change requests', async () => {
    vi.mocked(prisma.notification.findUnique).mockResolvedValue({
      status: 'in_progress',
      type: 'passenger_change_request',
      claimedById: 'user-1',
      changeRequestId: 'change-1',
    } as never)

    await expect(resolveNotification(
      'notification-1',
      { note: 'Revisado' },
      'user-1',
      'ops',
      null,
    )).rejects.toMatchObject({ statusCode: 400 })
  })

  it('resolves a change request and its notification in one transaction', async () => {
    vi.mocked(prisma.notification.findUnique).mockResolvedValue({
      status: 'in_progress',
      type: 'passenger_change_request',
      claimedById: 'user-1',
      changeRequestId: 'change-1',
    } as never)
    vi.mocked(prisma.passengerChangeRequest.update).mockResolvedValue({} as never)
    vi.mocked(prisma.notification.update).mockResolvedValue({
      id: 'notification-1',
      status: 'resolved',
    } as never)
    vi.mocked(prisma.auditLog.create).mockResolvedValue({} as never)

    await resolveNotification(
      'notification-1',
      { note: 'Ruta actualizada', outcome: 'applied' },
      'user-1',
      'ops',
      null,
    )

    expect(prisma.passengerChangeRequest.update).toHaveBeenCalledWith({
      where: { id: 'change-1' },
      data: { status: 'applied' },
    })
    expect(prisma.notification.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        status: 'resolved',
        resolutionCode: 'applied',
        resolutionNote: 'Ruta actualizada',
      }),
    }))
  })

  it('rejects a change-request outcome for a client service request', async () => {
    vi.mocked(prisma.notification.findUnique).mockResolvedValue({
      status: 'in_progress',
      type: 'client_service_request',
      claimedById: 'user-1',
      changeRequestId: null,
    } as never)

    await expect(resolveNotification(
      'notification-1',
      { note: 'Solicitud revisada', outcome: 'applied' },
      'user-1',
      'ops',
      null,
    )).rejects.toMatchObject({ statusCode: 400 })
  })
})
