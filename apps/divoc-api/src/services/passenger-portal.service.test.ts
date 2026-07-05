import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: {
    reservation: { findUnique: vi.fn(), update: vi.fn() },
    auditLog: { create: vi.fn() },
  },
}))

vi.mock('../realtime/socket', () => ({
  emitToOps: vi.fn(),
}))

import { prisma } from '@divoc/db'
import { emitToOps } from '../realtime/socket'
import { getTripByToken, submitChangeRequest } from './passenger-portal.service'

const reservation = {
  id: 'res-1',
  folio: 'F-1',
  status: 'confirmed',
  scheduledAt: new Date(),
  passengers: 1,
  luggage: 0,
  notes: null,
  cancellationReason: null,
  pickup: 'A',
  pickupLat: null,
  pickupLng: null,
  dropoff: 'B',
  dropoffLat: null,
  dropoffLng: null,
  passengerName: 'Juan',
  driver: null,
  vehicle: null,
  passengerTokenExpiresAt: null,
}

describe('passenger-portal.service', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns null when the token does not match any reservation', async () => {
    vi.mocked(prisma.reservation.findUnique).mockResolvedValue(null)

    expect(await getTripByToken('bad-token')).toBeNull()
  })

  it('returns null when the passenger token has expired', async () => {
    vi.mocked(prisma.reservation.findUnique).mockResolvedValue({
      ...reservation,
      passengerTokenExpiresAt: new Date('2020-01-01'),
    } as never)

    expect(await getTripByToken('expired-token')).toBeNull()
  })

  it('throws 404 submitting a change request for an unknown token', async () => {
    vi.mocked(prisma.reservation.findUnique).mockResolvedValue(null)

    await expect(
      submitChangeRequest('bad-token', { message: 'hola' } as never, null),
    ).rejects.toMatchObject({ statusCode: 404 })
  })

  it('throws 409 when the trip is already in a terminal state', async () => {
    vi.mocked(prisma.reservation.findUnique).mockResolvedValue({
      ...reservation, status: 'completed',
    } as never)

    await expect(
      submitChangeRequest('token', { message: 'hola' } as never, null),
    ).rejects.toMatchObject({ statusCode: 409 })
  })

  it('appends the request to notes and emits an ops event', async () => {
    vi.mocked(prisma.reservation.findUnique).mockResolvedValue(reservation as never)
    vi.mocked(prisma.reservation.update).mockResolvedValue({} as never)
    vi.mocked(prisma.auditLog.create).mockResolvedValue({} as never)

    await submitChangeRequest('token', { message: 'Cambiar hora', newPickup: 'Nuevo origen' } as never, '1.2.3.4')

    expect(prisma.reservation.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: reservation.id },
        data: expect.objectContaining({ notes: expect.stringContaining('Cambiar hora') }),
      }),
    )
    expect(emitToOps).toHaveBeenCalledWith(
      'reservation:change_request',
      expect.objectContaining({ id: reservation.id, message: 'Cambiar hora' }),
    )
  })
})
