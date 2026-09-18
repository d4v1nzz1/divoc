import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  const tx = {
    reservation: { findUnique: vi.fn(), update: vi.fn() },
    reservationStop: { update: vi.fn() },
    auditLog: { create: vi.fn() },
  }
  return { tx, emit: vi.fn(), prisma: { $transaction: vi.fn(async (fn: (value: typeof tx) => unknown) => fn(tx)) } }
})
vi.mock('@divoc/db', () => ({ prisma: mocks.prisma }))
vi.mock('../realtime/socket', () => ({ emitToOps: mocks.emit }))

import { updateReservationRouteEndpoints } from './route-endpoints.service'

const existing = {
  id: 'reservation-1', folio: 'RES-001', status: 'assigned', archivedAt: null,
  pickupLat: null, pickupLng: null, dropoffLat: 31.72, dropoffLng: -106.39,
  stops: [{ id: 'first' }, { id: 'middle' }, { id: 'last' }],
}
const pickup = { lat: 31.75, lng: -106.44 }
const dropoff = { lat: 31.76, lng: -106.45 }

describe('manual route endpoints', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.tx.reservation.findUnique.mockResolvedValue(existing)
  })

  it('sets only missing pickup geodata, preserves descriptions and destination, and audits ownership', async () => {
    await updateReservationRouteEndpoints(existing.id, { pickup }, 'ops-1', '127.0.0.1')
    expect(mocks.tx.reservation.update).toHaveBeenCalledWith({ where: { id: existing.id }, data: {
      pickupLat: pickup.lat, pickupLng: pickup.lng, pickupPlaceId: null, pickupCountryCode: null,
    } })
    expect(mocks.tx.reservationStop.update).toHaveBeenCalledTimes(1)
    expect(mocks.tx.reservationStop.update).toHaveBeenCalledWith({
      where: { id: 'first' }, data: { ...pickup, placeId: null, countryCode: null },
    })
    expect(mocks.tx.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      userId: 'ops-1', resourceId: existing.id,
      payload: expect.objectContaining({ source: 'manual_route_endpoints', points: { pickup } }),
    }) })
    expect(mocks.emit).toHaveBeenCalledWith('reservation:updated', expect.objectContaining({ id: existing.id }))
  })

  it('updates both terminals without modifying intermediate stops or route descriptions', async () => {
    await updateReservationRouteEndpoints(existing.id, { pickup, dropoff }, 'ops-1', null)
    expect(mocks.tx.reservationStop.update.mock.calls.map(([value]) => value.where.id)).toEqual(['first', 'last'])
    const data = mocks.tx.reservation.update.mock.calls[0]![0].data
    expect(data).not.toHaveProperty('pickup')
    expect(data).not.toHaveProperty('dropoff')
    expect(data).toMatchObject({ dropoffLat: dropoff.lat, dropoffLng: dropoff.lng })
  })

  it('supports a destination-only correction on legacy reservations without stops', async () => {
    mocks.tx.reservation.findUnique.mockResolvedValue({ ...existing, stops: [] })
    await updateReservationRouteEndpoints(existing.id, { dropoff }, 'ops-1', null)
    expect(mocks.tx.reservation.update.mock.calls[0]![0].data).not.toHaveProperty('pickupLat')
    expect(mocks.tx.reservationStop.update).not.toHaveBeenCalled()
  })

  it.each(['completed', 'cancelled', 'no_show', 'merged'])('rejects %s reservations', async status => {
    mocks.tx.reservation.findUnique.mockResolvedValue({ ...existing, status })
    await expect(updateReservationRouteEndpoints(existing.id, { pickup }, 'ops-1', null)).rejects.toMatchObject({ statusCode: 409 })
    expect(mocks.tx.reservation.update).not.toHaveBeenCalled()
    expect(mocks.emit).not.toHaveBeenCalled()
  })

  it('rejects a missing reservation', async () => {
    mocks.tx.reservation.findUnique.mockResolvedValue(null)
    await expect(updateReservationRouteEndpoints(existing.id, { pickup }, 'ops-1', null)).rejects.toMatchObject({ statusCode: 404 })
  })

  it('does not notify clients when the transaction fails', async () => {
    mocks.tx.auditLog.create.mockRejectedValueOnce(new Error('audit failed'))
    await expect(updateReservationRouteEndpoints(existing.id, { pickup }, 'ops-1', null)).rejects.toThrow('audit failed')
    expect(mocks.emit).not.toHaveBeenCalled()
  })
})
