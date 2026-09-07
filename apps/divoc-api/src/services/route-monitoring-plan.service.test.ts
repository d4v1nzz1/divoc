import { beforeEach, describe, expect, it, vi } from 'vitest'

const db = vi.hoisted(() => {
  const tx = {
    reservationRoutePlan: {
      findUnique: vi.fn(),
      upsert: vi.fn(),
      delete: vi.fn(),
    },
    auditLog: { create: vi.fn() },
  }
  return {
    tx,
    prisma: {
      reservation: { findUnique: vi.fn() },
      tripLocationPoint: { findMany: vi.fn() },
      $transaction: vi.fn(async (callback: (transaction: typeof tx) => unknown) => callback(tx)),
    },
  }
})

vi.mock('@divoc/db', () => ({ prisma: db.prisma }))

import { resetReservationRoutePlan, saveReservationRoutePlan } from './route-monitoring.service'

const reservationId = '8b52a7f2-39ce-4b36-9eb6-26f4fc783fc1'
const routeReservation = {
  id: reservationId,
  operationalStatus: 'assigned',
  pickupLat: 31.75,
  pickupLng: -106.44,
  dropoffLat: 31.72,
  dropoffLng: -106.39,
  driver: null,
  routePlan: null,
}

describe('reservation route plan persistence', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    db.prisma.reservation.findUnique.mockResolvedValue(routeReservation)
  })

  it('upserts operator waypoints and records a compact audit entry', async () => {
    const updatedAt = new Date('2026-09-07T18:00:00.000Z')
    db.tx.reservationRoutePlan.findUnique.mockResolvedValue(null)
    db.tx.reservationRoutePlan.upsert.mockResolvedValue({
      source: 'suggested',
      label: 'Alternativa 1',
      waypoints: [{ lat: 31.74, lng: -106.42 }],
      updatedAt,
    })

    const result = await saveReservationRoutePlan(reservationId, {
      source: 'suggested',
      label: 'Alternativa 1',
      waypoints: [{ lat: 31.74, lng: -106.42 }],
    }, 'admin-1', '127.0.0.1')

    expect(db.tx.reservationRoutePlan.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { reservationId },
      create: expect.objectContaining({ reservationId, source: 'suggested', updatedById: 'admin-1' }),
    }))
    expect(db.tx.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: 'CREATE',
        resource: 'reservation_route_plan',
        resourceId: reservationId,
        payload: { source: 'suggested', label: 'Alternativa 1', waypointCount: 1 },
      }),
    })
    expect(result).toEqual({
      source: 'suggested',
      label: 'Alternativa 1',
      waypoints: [{ lat: 31.74, lng: -106.42 }],
      updatedAt: updatedAt.toISOString(),
    })
  })

  it('deletes an existing plan and audits the reset', async () => {
    db.tx.reservationRoutePlan.findUnique.mockResolvedValue({
      source: 'custom',
      label: 'Ruta personalizada',
    })
    db.tx.reservationRoutePlan.delete.mockResolvedValue({})

    await resetReservationRoutePlan(reservationId, 'ops-1', '127.0.0.1')

    expect(db.tx.reservationRoutePlan.delete).toHaveBeenCalledWith({ where: { reservationId } })
    expect(db.tx.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: 'DELETE',
        resourceId: reservationId,
        payload: { previousSource: 'custom', previousLabel: 'Ruta personalizada' },
      }),
    })
  })
})
