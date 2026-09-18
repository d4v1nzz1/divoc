import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: {
    user: { findUnique: vi.fn(), findFirst: vi.fn() },
    reservation: { findUnique: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
    reservationEvent: { count: vi.fn() },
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

vi.mock('./completion-notifications.service', () => ({
  lockCompletionItinerary: vi.fn(),
  createCompletionNotification: vi.fn().mockResolvedValue(null),
}))

vi.mock('./reservation-events.service', () => ({
  createReservationEvent: vi.fn(),
  getOpenWaitingSession: vi.fn().mockResolvedValue(null),
  getOpenWaitingSessionStartedAt: vi.fn().mockResolvedValue(null),
}))

import { prisma } from '@divoc/db'
import { emitToDriver, emitToOps } from '../realtime/socket'
import { createReservationEvent, getOpenWaitingSession } from './reservation-events.service'
import { DRIVER_TRIP_SELECT } from './driver-trip-select'
import { transitionOperationalStatus } from './operational-flow.service'

const DRIVER_TRIP_REQUIRED_FIELDS = [
  'id',
  'folio',
  'passengerName',
  'passengerPhone',
  'pickup',
  'dropoff',
  'scheduledAt',
  'passengers',
  'luggage',
  'notes',
  'status',
  'operationalStatus',
  'channel',
  'startedAt',
  'completedAt',
  'paymentType',
  'authorizedPaymentMethod',
  'driverConfirmedAt',
  'stops',
  'vehicle',
  'client',
  'service',
] as const

const reservation = {
  id: 'reservation-1',
  folio: 'DIV-TEST-001',
  passengerName: 'Pasajero Demo',
  passengerPhone: null,
  pickup: 'Origen',
  dropoff: 'Destino',
  scheduledAt: new Date(),
  passengers: 1,
  luggage: 0,
  notes: null,
  status: 'in_progress',
  operationalStatus: 'in_transit',
  channel: 'phone',
  driverId: 'driver-1',
  vehicleId: 'vehicle-1',
  startedAt: new Date(),
  completedAt: null,
  paymentType: 'cxc',
  authorizedPaymentMethod: null,
  driverConfirmedAt: new Date(),
  vehicle: null,
  client: null,
  service: null,
  stops: [],
  budgetAmount: null,
  itinerarySequence: 1,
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
    vi.mocked(prisma.reservationEvent.count).mockResolvedValue(0)
    vi.mocked(createReservationEvent).mockResolvedValue({} as never)
    vi.mocked(prisma.user.findFirst).mockResolvedValue({ id: 'user-1' } as never)
  })

  it.each([true, false])('only completes an unpaid direct segment when a later segment exists: %s', async hasLater => {
    vi.mocked(prisma.reservation.findUnique).mockResolvedValue({
      ...reservation, itineraryId: 'itin-1', paymentType: 'direct', operationalStatus: 'finishing',
      itinerary: { ...reservation.itinerary, directCollectionMode: 'at_end' },
    } as never)
    vi.mocked(prisma.reservation.findFirst).mockResolvedValue({ id: hasLater ? 'last' : reservation.id } as never)
    const completion = transitionOperationalStatus({ reservationId: reservation.id, nextStatus: 'completed', userId: 'user-1',
      source: 'driver', allowBackward: false, driverOwnedOnly: true })
    if (hasLater) {
      expect(await completion).toMatchObject({ directCollectionDeferred: true })
      expect(prisma.reservation.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'completed' }) }))
    } else {
      await expect(completion).rejects.toMatchObject({ statusCode: 422 })
      expect(prisma.reservation.update).not.toHaveBeenCalled()
    }
  })

  it('allows the assigned driver to enter and leave waiting', async () => {
    const result = await transitionOperationalStatus({
      reservationId: reservation.id,
      nextStatus: 'waiting',
      userId: 'user-1',
      source: 'driver',
      reason: 'Parada en OXXO',
      allowBackward: false,
      driverOwnedOnly: true,
    })

    expect(result.operationalStatus).toBe('waiting')
    expect(result.stops).toEqual([])
    for (const field of DRIVER_TRIP_REQUIRED_FIELDS) {
      expect(result).toHaveProperty(field)
    }
    expect(result).toHaveProperty('waitingTimeSessionType')
    expect(result).toHaveProperty('waitingTimeSessionStartedAt')
    expect(result).toHaveProperty('waitingTimeMarksCount')
    expect(prisma.reservation.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          operationalStatus: 'waiting',
          status: 'in_progress',
        }),
        select: expect.objectContaining({
          stops: expect.objectContaining({
            orderBy: { sequence: 'asc' },
          }),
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

  it.each([undefined, '   ', 'ab'])('requires a valid concept when a driver starts WT (%s)', async reason => {
    await expect(transitionOperationalStatus({
      reservationId: reservation.id,
      nextStatus: 'waiting',
      userId: 'user-1',
      source: 'driver',
      reason,
      allowBackward: false,
      driverOwnedOnly: true,
    })).rejects.toMatchObject({ statusCode: 400 })

    expect(prisma.reservation.update).not.toHaveBeenCalled()
  })

  it('rejects a WT concept longer than 500 characters', async () => {
    await expect(transitionOperationalStatus({
      reservationId: reservation.id,
      nextStatus: 'waiting',
      userId: 'user-1',
      source: 'driver',
      reason: 'a'.repeat(501),
      allowBackward: false,
      driverOwnedOnly: true,
    })).rejects.toMatchObject({ statusCode: 400 })
  })

  it('trims and stores the WT concept on entry', async () => {
    await transitionOperationalStatus({
      reservationId: reservation.id,
      nextStatus: 'waiting',
      userId: 'user-1',
      source: 'driver',
      reason: '  Parada en OXXO  ',
      allowBackward: false,
      driverOwnedOnly: true,
    })

    expect(createReservationEvent).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ reason: 'Parada en OXXO' }),
    )
  })

  it('notifies the assigned driver when OPS resumes transit from WT', async () => {
    vi.mocked(prisma.reservation.findUnique).mockResolvedValue({
      ...reservation,
      operationalStatus: 'waiting',
    } as never)
    vi.mocked(prisma.reservation.update).mockResolvedValue({
      ...reservation,
      operationalStatus: 'in_transit',
    } as never)
    vi.mocked(getOpenWaitingSession).mockResolvedValue({
      startedAt: new Date(Date.now() - 5 * 60_000),
      reason: 'Parada en OXXO',
    })

    await transitionOperationalStatus({
      reservationId: reservation.id,
      nextStatus: 'in_transit',
      userId: 'user-1',
      source: 'ops',
      allowBackward: false,
      driverOwnedOnly: false,
    })

    expect(createReservationEvent).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        previousValue: 'waiting',
        newValue: 'in_transit',
        reason: 'Parada en OXXO',
        durationSeconds: expect.any(Number),
      }),
    )
    expect(emitToDriver).toHaveBeenCalledWith(
      'user-1',
      'trip:operational_status_changed',
      expect.objectContaining({
        id: reservation.id,
        from: 'waiting',
        to: 'in_transit',
        administrativeStatus: 'in_progress',
        source: 'ops',
      }),
    )
  })

  it('allows a historical WT session without a concept to close cleanly', async () => {
    vi.mocked(prisma.reservation.findUnique).mockResolvedValue({
      ...reservation,
      operationalStatus: 'waiting',
    } as never)
    vi.mocked(prisma.reservation.update).mockResolvedValue({
      ...reservation,
      operationalStatus: 'in_transit',
    } as never)
    vi.mocked(getOpenWaitingSession).mockResolvedValue({
      startedAt: new Date(Date.now() - 5 * 60_000),
      reason: null,
    })

    await expect(transitionOperationalStatus({
      reservationId: reservation.id,
      nextStatus: 'in_transit',
      userId: 'user-1',
      source: 'driver',
      allowBackward: false,
      driverOwnedOnly: true,
    })).resolves.toBeDefined()

    expect(createReservationEvent).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ reason: undefined }),
    )
  })

  it('blocks trip start while a required advance remains unpaid', async () => {
    vi.mocked(prisma.reservation.findUnique).mockResolvedValue({
      ...reservation,
      status: 'assigned',
      operationalStatus: 'assigned',
      startedAt: null,
      paymentType: 'prepaid_50',
      advanceOverrideAt: null,
      paymentRequests: [{
        status: 'partially_paid',
        requiredAmount: 500,
        payments: [{ amount: 200 }],
      }],
    } as never)

    await expect(transitionOperationalStatus({
      reservationId: reservation.id,
      nextStatus: 'en_route_pickup',
      userId: 'user-1',
      source: 'driver',
      allowBackward: false,
      driverOwnedOnly: true,
    })).rejects.toMatchObject({ statusCode: 422 })

    expect(prisma.reservation.update).not.toHaveBeenCalled()
  })

  it('allows trip start with an audited advance exception', async () => {
    vi.mocked(prisma.reservation.findUnique).mockResolvedValue({
      ...reservation,
      status: 'assigned',
      operationalStatus: 'assigned',
      startedAt: null,
      paymentType: 'prepaid_100',
      advanceOverrideAt: new Date(),
      paymentRequests: [{ status: 'pending', requiredAmount: 1000, payments: [] }],
    } as never)
    vi.mocked(prisma.reservation.update).mockResolvedValue({
      ...reservation,
      status: 'in_progress',
      operationalStatus: 'en_route_pickup',
    } as never)

    await transitionOperationalStatus({
      reservationId: reservation.id,
      nextStatus: 'en_route_pickup',
      userId: 'user-1',
      source: 'driver',
      allowBackward: false,
      driverOwnedOnly: true,
    })

    expect(prisma.reservation.update).toHaveBeenCalled()
  })

  it('keeps the driver Trip projection complete and stops ordered', () => {
    for (const field of DRIVER_TRIP_REQUIRED_FIELDS) {
      expect(DRIVER_TRIP_SELECT).toHaveProperty(field)
    }
    expect(DRIVER_TRIP_SELECT.stops).toEqual(expect.objectContaining({
      orderBy: { sequence: 'asc' },
      select: expect.objectContaining({
        id: true,
        sequence: true,
        address: true,
        plannedAt: true,
        status: true,
        pickups: expect.any(Object),
        dropoffs: expect.any(Object),
      }),
    }))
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
