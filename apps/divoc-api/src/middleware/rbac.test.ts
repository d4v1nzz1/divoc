import { describe, expect, it, vi } from 'vitest'
import {
  canManageOperationalAssignments,
  canAccessOpsModule,
  operationalAssignmentState,
} from '@divoc/shared-types'
import { requireOperationalAssignmentManager } from './rbac'

function requestFor(role: 'admin' | 'ops' | 'coordinador' | 'driver', email: string) {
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
    ['coordinador', 'turno@cdivoc.com'],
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

describe('coordinador module access', () => {
  it.each(['/talento', '/auditoria', '/reportes', '/contabilidad', '/facturacion', '/facturacion/invoice-1'])(
    'blocks %s', path => expect(canAccessOpsModule({ role: 'coordinador' }, path)).toBe(false),
  )

  it.each(['/', '/centro-control', '/solicitudes', '/reservaciones', '/reservaciones/nueva', '/operaciones', '/flotilla', '/flotilla/vehicle-1/rendimiento', '/divoc-patrimonial', '/choferes', '/clientes', '/pasajeros'])(
    'allows %s', path => expect(canAccessOpsModule({ role: 'coordinador' }, path)).toBe(true),
  )

  it('preserves admin and ops access and excludes external accounts', () => {
    expect(canAccessOpsModule({ role: 'admin' }, '/talento')).toBe(true)
    expect(canAccessOpsModule({ role: 'ops' }, '/facturacion')).toBe(true)
    expect(canAccessOpsModule({ role: 'ops' }, '/auditoria')).toBe(false)
    expect(canAccessOpsModule({ role: 'driver' }, '/')).toBe(false)
    expect(canAccessOpsModule({ role: 'client' }, '/')).toBe(false)
    expect(canAccessOpsModule(null, '/')).toBe(false)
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
