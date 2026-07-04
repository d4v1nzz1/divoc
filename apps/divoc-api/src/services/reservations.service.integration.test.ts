import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: {
    reservation: {
      create: vi.fn(),
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
      findMany: vi.fn(),
    },
    passenger: { findUnique: vi.fn() },
    service: { create: vi.fn() },
    vehicle: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    driver: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    patrimonialRecord: { findFirst: vi.fn() },
    reservationEvent: { create: vi.fn() },
    auditLog: { create: vi.fn() },
    user: { findFirst: vi.fn(), findUnique: vi.fn() },
    $transaction: vi.fn(),
  },
  Prisma: {
    PrismaClientKnownRequestError: class extends Error {
      code: string
      constructor(msg: string, opts: { code: string; clientVersion: string }) {
        super(msg)
        this.code = opts.code
      }
    },
    Decimal: class Decimal {
      constructor(public val: number) {}
      toString() { return String(this.val) }
    },
    InputJsonObject: {},
  },
}))

vi.mock('../realtime/socket', () => ({
  emitToOps: vi.fn(),
  emitDashboardUpdate: vi.fn(),
  emitToDriver: vi.fn(),
  emitToPassenger: vi.fn(),
}))

import { prisma } from '@divoc/db'
import { emitToOps, emitDashboardUpdate, emitToPassenger } from '../realtime/socket'
import {
  assignReservation,
  confirmReservation,
  cancelReservation,
  createReservation,
} from './reservations.service'
import { isValidTransition } from '../lib/reservation-transitions'
import type { ReservationStatus } from '@divoc/shared-types'

const mockReservation = {
  id: 'res-uuid-1',
  folio: 'DIV-20260530-AAABBB',
  status: 'pending' as ReservationStatus,
  driverId: null,
  passengerName: 'Juan Garcia',
  passengerPhone: null,
  passengerEmail: 'juan@empresa-demo.com',
  pickup: 'Hotel Camino Real',
  dropoff: 'Puente Cordova',
  scheduledAt: new Date(),
  passengers: 2,
  luggage: 1,
  notes: null,
  internalNotes: null,
  channel: 'web',
  clientId: null,
  createdById: null,
  confirmedAt: null,
  startedAt: null,
  completedAt: null,
  cancelledAt: null,
  cancellationReason: null,
  vehicleId: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  driver: null,
  vehicle: null,
  client: null,
  createdBy: null,
  service: null,
}

describe('reservations.service — status transitions integration', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.auditLog.create).mockResolvedValue({} as never)
    vi.mocked(prisma.$transaction).mockImplementation(async value => {
      if (typeof value === 'function') return value(prisma as never)
      return Promise.all(value as never)
    })
    vi.mocked(prisma.reservationEvent.create).mockResolvedValue({} as never)
    vi.mocked(prisma.driver.update).mockResolvedValue({} as never)
  })

  describe('state machine — isValidTransition', () => {
    const validPaths: [ReservationStatus, ReservationStatus][] = [
      ['pending', 'confirmed'],
      ['confirmed', 'assigned'],
      ['assigned', 'in_progress'],
      ['in_progress', 'completed'],
      ['in_progress', 'no_show'],
    ]
    const invalidPaths: [ReservationStatus, ReservationStatus][] = [
      ['completed', 'pending'],
      ['cancelled', 'confirmed'],
      ['pending', 'completed'],
      ['in_progress', 'pending'],
    ]

    it.each(validPaths)('%s → %s is valid', (from, to) => {
      expect(isValidTransition(from, to)).toBe(true)
    })

    it.each(invalidPaths)('%s → %s is invalid', (from, to) => {
      expect(isValidTransition(from, to)).toBe(false)
    })
  })

  describe('confirmReservation', () => {
    it('transitions pending → confirmed and emits to ops', async () => {
      vi.mocked(prisma.reservation.findUnique).mockResolvedValue({
        ...mockReservation, status: 'pending', driverId: null,
      } as never)
      vi.mocked(prisma.reservation.update).mockResolvedValue({
        ...mockReservation, status: 'confirmed',
      } as never)

      await confirmReservation('res-uuid-1', 'user-admin', null)

      expect(prisma.reservation.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ status: 'confirmed' }) }),
      )
      expect(emitToOps).toHaveBeenCalledWith('reservation:status_changed', expect.objectContaining({ to: 'confirmed' }))
      expect(emitDashboardUpdate).toHaveBeenCalled()
    })

    it('throws 422 on invalid transition (e.g. completed → confirmed)', async () => {
      vi.mocked(prisma.reservation.findUnique).mockResolvedValue({
        ...mockReservation, status: 'completed', driverId: null,
      } as never)

      await expect(confirmReservation('res-uuid-1', 'user-admin', null))
        .rejects.toMatchObject({ statusCode: 422 })
    })
  })

  describe('cancelReservation', () => {
    it('cancels a pending reservation and emits to ops', async () => {
      vi.mocked(prisma.reservation.findUnique).mockResolvedValue({
        ...mockReservation, status: 'pending', driverId: null,
      } as never)
      vi.mocked(prisma.reservation.update).mockResolvedValue({
        ...mockReservation, status: 'cancelled',
      } as never)

      await cancelReservation('res-uuid-1', 'Solicitado por cliente', 'user-admin', null)

      expect(prisma.reservation.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: 'cancelled', cancellationReason: 'Solicitado por cliente' }),
        }),
      )
      expect(emitToOps).toHaveBeenCalledWith('reservation:status_changed', expect.objectContaining({ to: 'cancelled' }))
      expect(emitToPassenger).toHaveBeenCalledWith(
        'res-uuid-1',
        'trip:status_changed',
        expect.objectContaining({ status: 'cancelled', reason: 'Solicitado por cliente' }),
      )
    })

    it('throws 404 when reservation does not exist', async () => {
      vi.mocked(prisma.reservation.findUnique).mockResolvedValue(null)
      await expect(cancelReservation('no-existe', 'razón', 'user-admin', null))
        .rejects.toMatchObject({ statusCode: 404 })
    })
  })

  describe('assignReservation', () => {
    it('rejects a vehicle with an active patrimonial intervention', async () => {
      vi.mocked(prisma.reservation.findUnique).mockResolvedValue({
        ...mockReservation,
        status: 'confirmed',
      } as never)
      vi.mocked(prisma.driver.findUnique).mockResolvedValue({
        id: '4b4d5a68-069d-438c-9a62-79034d3fc3b0',
        status: 'available',
      } as never)
      vi.mocked(prisma.vehicle.findUnique).mockResolvedValue({
        status: 'maintenance',
        patrimonialRecords: [{ id: 'patrimonial-1' }],
      } as never)

      await expect(assignReservation('res-uuid-1', {
        driverId: '4b4d5a68-069d-438c-9a62-79034d3fc3b0',
        vehicleId: '4f416e5e-2669-4a17-b369-2244286efc95',
      }, 'user-admin', null)).rejects.toMatchObject({ statusCode: 409 })

      expect(prisma.reservation.update).not.toHaveBeenCalled()
    })

    const driverId = '4b4d5a68-069d-438c-9a62-79034d3fc3b0'
    const vehicleId = '4f416e5e-2669-4a17-b369-2244286efc95'

    function stubHappyPathAssignment() {
      vi.mocked(prisma.reservation.findUnique).mockResolvedValue({
        ...mockReservation,
        status: 'confirmed',
        driverId: null,
        vehicleId: null,
      } as never)
      vi.mocked(prisma.driver.findUnique).mockResolvedValue({
        id: driverId, name: 'Carlos Ruiz', status: 'available',
      } as never)
      vi.mocked(prisma.vehicle.findUnique).mockResolvedValue({
        status: 'available', plate: 'ABC-123', patrimonialRecords: [],
      } as never)
      vi.mocked(prisma.vehicle.update).mockResolvedValue({} as never)
      vi.mocked(prisma.driver.updateMany).mockResolvedValue({ count: 1 } as never)
      vi.mocked(prisma.vehicle.updateMany).mockResolvedValue({ count: 1 } as never)
      vi.mocked(prisma.patrimonialRecord.findFirst).mockResolvedValue(null)
      vi.mocked(prisma.reservation.update).mockResolvedValue({
        ...mockReservation, status: 'assigned', operationalStatus: 'assigned', driverId, vehicleId,
      } as never)
      vi.mocked(prisma.user.findFirst).mockResolvedValue(null)
    }

    it('does not block assignment and surfaces a warning when the driver already has an overlapping trip', async () => {
      stubHappyPathAssignment()
      vi.mocked(prisma.reservation.findMany).mockResolvedValue([{
        id: 'res-uuid-2',
        folio: 'DIV-20260530-CCCDDD',
        scheduledAt: mockReservation.scheduledAt,
        driverId,
        vehicleId: null,
      }] as never)

      const result = await assignReservation('res-uuid-1', { driverId, vehicleId }, 'user-admin', null)

      expect(result.warnings).toEqual([
        expect.stringContaining('DIV-20260530-CCCDDD'),
      ])
      expect(prisma.reservation.update).toHaveBeenCalled()
    })

    it('returns no warnings when there is no scheduling conflict', async () => {
      stubHappyPathAssignment()
      vi.mocked(prisma.reservation.findMany).mockResolvedValue([] as never)

      const result = await assignReservation('res-uuid-1', { driverId, vehicleId }, 'user-admin', null)

      expect(result.warnings).toEqual([])
    })

    it('rejects with 409 when a concurrent request already claimed the driver (race condition)', async () => {
      stubHappyPathAssignment()
      vi.mocked(prisma.reservation.findMany).mockResolvedValue([] as never)
      // Simulates a concurrent transaction having already flipped the driver away
      // from 'available' between our pre-check findUnique and this commit.
      vi.mocked(prisma.driver.updateMany).mockResolvedValue({ count: 0 } as never)

      await expect(assignReservation('res-uuid-1', { driverId, vehicleId }, 'user-admin', null))
        .rejects.toMatchObject({ statusCode: 409 })
    })

    it('rejects with 409 when a concurrent request already claimed the vehicle (race condition)', async () => {
      stubHappyPathAssignment()
      vi.mocked(prisma.reservation.findMany).mockResolvedValue([] as never)
      vi.mocked(prisma.vehicle.updateMany).mockResolvedValue({ count: 0 } as never)

      await expect(assignReservation('res-uuid-1', { driverId, vehicleId }, 'user-admin', null))
        .rejects.toMatchObject({ statusCode: 409 })
    })
  })

  describe('createReservation', () => {
    it('rejects a passengerId that does not exist', async () => {
      vi.mocked(prisma.passenger.findUnique).mockResolvedValue(null)

      await expect(createReservation({
        passengerId: 'missing-passenger',
        passengerName: 'Tony Stark',
        pickup: 'Hotel Camino Real',
        dropoff: 'Puente Cordova',
        scheduledAt: new Date().toISOString(),
        passengers: 1,
        luggage: 0,
        channel: 'phone',
      }, 'user-admin', null)).rejects.toMatchObject({ statusCode: 404 })

      expect(prisma.reservation.create).not.toHaveBeenCalled()
    })

    it('links the reservation to an existing passenger', async () => {
      vi.mocked(prisma.passenger.findUnique).mockResolvedValue({ id: 'passenger-1' } as never)
      vi.mocked(prisma.reservation.create).mockResolvedValue({
        ...mockReservation, id: 'res-uuid-3', passengerId: 'passenger-1',
      } as never)

      await createReservation({
        passengerId: 'passenger-1',
        passengerName: 'Tony Stark',
        pickup: 'Hotel Camino Real',
        dropoff: 'Puente Cordova',
        scheduledAt: new Date().toISOString(),
        passengers: 1,
        luggage: 0,
        channel: 'phone',
      }, 'user-admin', null)

      expect(prisma.reservation.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ passengerId: 'passenger-1' }) }),
      )
    })
  })
})
