import { describe, expect, it, vi } from 'vitest'
import {
  canManageOperationalAssignments,
  operationalAssignmentState,
} from '@divoc/shared-types'
import { requireOperationalAssignmentManager } from './rbac'

function requestFor(role: 'admin' | 'ops' | 'driver', email: string) {
  return { user: { sub: 'user-1', role, email } }
}

function replyMock() {
  const send = vi.fn()
  const status = vi.fn(() => ({ send }))
  return { reply: { status }, status, send }
}

describe('operational assignment authorization', () => {
  it.each([
    ['admin', 'admin@cdivoc.com'],
    ['ops', 'coordinador@cdivoc.com'],
    ['ops', 'operaciones@cdivoc.com'],
    ['ops', 'reservaciones@cdivoc.com'],
  ] as const)('allows %s %s', async (role, email) => {
    const { reply, status } = replyMock()

    await requireOperationalAssignmentManager.call(
      {} as never,
      requestFor(role, email) as never,
      reply as never,
      vi.fn(),
    )

    expect(canManageOperationalAssignments({ role, email })).toBe(true)
    expect(status).not.toHaveBeenCalled()
  })

  it('rejects a driver account with 403', async () => {
    const { reply, status, send } = replyMock()

    await requireOperationalAssignmentManager.call(
      {} as never,
      requestFor('driver', 'chofer@cdivoc.com') as never,
      reply as never,
      vi.fn(),
    )

    expect(status).toHaveBeenCalledWith(403)
    expect(send).toHaveBeenCalledWith({ error: 'Forbidden' })
  })
})

describe('operational assignment presentation state', () => {
  it('uses the current driver as the first precedence rule', () => {
    expect(operationalAssignmentState(null, '2026-08-25T12:00:00.000Z')).toBe('unassigned')
  })

  it('reports sent while the assigned driver has not confirmed', () => {
    expect(operationalAssignmentState('driver-1', null)).toBe('sent')
  })

  it('reports confirmed after the assigned driver confirms', () => {
    expect(operationalAssignmentState('driver-1', '2026-08-25T12:00:00.000Z')).toBe('confirmed')
  })
})
