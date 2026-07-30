import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: {
    user: { findUnique: vi.fn(), findFirst: vi.fn() },
    reservation: { findUnique: vi.fn(), update: vi.fn() },
    driver: { update: vi.fn() },
    vehicle: { update: vi.fn() },
    patrimonialRecord: { findFirst: vi.fn() },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(),
  },
  Prisma: {},
}))

vi.mock('../realtime/socket', () => ({
  emitToOps: vi.fn(),
  emitDashboardUpdate: vi.fn(),
  emitToDriver: vi.fn(),
  emitToPassenger: vi.fn(),
}))

vi.mock('./reservation-events.service', () => ({
  createReservationEvent: vi.fn(),
  getOpenWaitingDurationSeconds: vi.fn().mockResolvedValue(null),
  getOpenWaitingSessionStartedAt: vi.fn().mockResolvedValue(null),
}))

import { prisma } from '@divoc/db'
import { emitToOps } from '../realtime/socket'
import { createReservationEvent } from './reservation-events.service'
import { transitionOperationalStatus } from './operational-flow.service'

const reservation = {
  id: 'reservation-1',
  folio: 'DIV-TEST-001',
  status: 'in_progress',
  operationalStatus: 'in_transit',
  driverId: 'driver-1',
  vehicleId: 'vehicle-1',
  startedAt: new Date(),
  itinerary: { id: 'itin-1', folio: 'ITN-TEST-001', _count: { reservations: 1 } },
}

describe('operational-flow.service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.$transaction).mockImplementation(async callback =>
      callback(prisma as never))
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      id: 'user-1',
      name: 'Chofer Demo',
      email: 'driver@divoc.mx',
      driverId: 'driver-1',
    } as never)
    vi.mocked(prisma.reservation.findUnique).mockResolvedValue(reservation as never)
    vi.mocked(prisma.reservation.update).mockResolvedValue({
      ...reservation,
      operationalStatus: 'waiting',
    } as never)
    vi.mocked(prisma.driver.update).mockResolvedValue({} as never)
    vi.mocked(prisma.vehicle.update).mockResolvedValue({} as never)
    vi.mocked(prisma.auditLog.create).mockResolvedValue({} as never)
    vi.mocked(createReservationEvent).mockResolvedValue({} as never)
    vi.mocked(prisma.user.findFirst).mockResolvedValue({ id: 'user-1' } as never)
  })

  it('allows the assigned driver to enter and leave waiting', async () => {
    const result = await transitionOperationalStatus({
      reservationId: reservation.id,
      nextStatus: 'waiting',
      userId: 'user-1',
      source: 'driver',
      allowBackward: false,
      driverOwnedOnly: true,
    })

    expect(result.operationalStatus).toBe('waiting')
    expect(prisma.reservation.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          operationalStatus: 'waiting',
          status: 'in_progress',
        }),
      }),
    )
    expect(createReservationEvent).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        type: 'operational_status_changed',
        previousValue: 'in_transit',
        newValue: 'waiting',
      }),
    )
    expect(emitToOps).toHaveBeenCalledWith(
      'reservation:operational_status_changed',
      expect.objectContaining({ to: 'waiting' }),
    )
  })

  it('rejects a driver who does not own the trip', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      id: 'user-2',
      name: 'Otro Chofer',
      email: 'other@divoc.mx',
      driverId: 'driver-2',
    } as never)

    await expect(transitionOperationalStatus({
      reservationId: reservation.id,
      nextStatus: 'waiting',
      userId: 'user-2',
      source: 'driver',
      allowBackward: false,
      driverOwnedOnly: true,
    })).rejects.toMatchObject({ statusCode: 404 })
  })

  it('does not allow cancellation through the generic transition endpoint', async () => {
    await expect(transitionOperationalStatus({
      reservationId: reservation.id,
      nextStatus: 'cancelled',
      userId: 'user-1',
      source: 'ops',
      allowBackward: true,
      driverOwnedOnly: false,
    })).rejects.toMatchObject({ statusCode: 403 })
  })
})
