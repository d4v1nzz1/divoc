import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: {
    $transaction: vi.fn(),
    reservation: { findUnique: vi.fn() },
    vehiclePhoto: { findFirst: vi.fn() },
    passengerChangeRequest: { create: vi.fn() },
    notification: { create: vi.fn() },
    auditLog: { create: vi.fn() },
  },
}))

vi.mock('../realtime/socket', () => ({
  emitToOps: vi.fn(),
}))

import { prisma } from '@divoc/db'
import { emitToOps } from '../realtime/socket'
import { getTripByToken, getVehiclePhotoByToken, submitChangeRequest } from './passenger-portal.service'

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
  stops: [],
  passengerTokenExpiresAt: null,
}

describe('passenger-portal.service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.$transaction).mockImplementation(async callback => callback(prisma as never))
  })

  it('returns null when the token does not match any reservation', async () => {
    vi.mocked(prisma.reservation.findUnique).mockResolvedValue(null)

    expect(await getTripByToken('bad-token')).toBeNull()
  })

  it('returns the assigned driver photo and actual vehicle without selecting private driver records', async () => {
    const profilePhoto = 'data:image/jpeg;base64,/9j/2Q=='
    const vehicle = { brand: 'Nissan', model: 'Sentra', plate: 'TEST-001', color: 'Gris', capacity: 3 }
    vi.mocked(prisma.reservation.findUnique).mockResolvedValue({
      ...reservation, driver: { name: 'Franco Fortes', profilePhoto: 'legacy-photo', userAccount: { profilePhoto } }, vehicle: { ...vehicle, photos: [{ id: 'cover-1' }] },
    } as never)
    const result = await getTripByToken('valid-token')
    expect(result?.driver).toEqual({ name: 'Franco Fortes', profilePhoto, phone: null })
    expect(result?.vehicle).toEqual({ ...vehicle, photoUrl: '/api/public/passenger/valid-token/vehicle-photo?v=cover-1' })
    expect(result).not.toHaveProperty('passengerTokenExpiresAt')
    expect(prisma.reservation.findUnique).toHaveBeenCalledWith(expect.objectContaining({
      select: expect.objectContaining({ driver: { select: { name: true, phone: true, profilePhoto: true, userAccount: { select: { profilePhoto: true } } } } }),
    }))
  })

  it.each([
    [{ profilePhoto: null }, null],
    [null, 'legacy-photo'],
  ])('respects removed Talento photos and preserves unlinked photos (%j)', async (userAccount, expected) => {
    vi.mocked(prisma.reservation.findUnique).mockResolvedValue({ ...reservation, driver: { name: 'Chofer', profilePhoto: 'legacy-photo', userAccount } } as never)
    expect((await getTripByToken('valid-token'))?.driver).toEqual({ name: 'Chofer', profilePhoto: expected, phone: null })
  })

  it.each(['pending', 'confirmed', 'assigned', 'in_progress', 'completed', 'cancelled', 'no_show', 'merged'])(
    'exposes the assigned driver contact only during active assignment (%s)', async status => {
      vi.mocked(prisma.reservation.findUnique).mockResolvedValue({
        ...reservation, status, driver: { name: 'Assigned driver', phone: '+16505550123', profilePhoto: null, userAccount: null },
      } as never)
      const trip = await getTripByToken('valid-token')
      expect(trip?.driver?.phone).toBe(['assigned', 'in_progress'].includes(status) ? '+16505550123' : null)
      expect(trip?.driver).not.toHaveProperty('userAccount')
    },
  )

  it('keeps vehicle details available when there is no fleet photo', async () => {
    vi.mocked(prisma.reservation.findUnique).mockResolvedValue({
      ...reservation, vehicle: { brand: 'Nissan', model: 'Sentra', plate: 'TEST-001', color: null, capacity: 3, photos: [] },
    } as never)
    expect((await getTripByToken('valid-token'))?.vehicle).toMatchObject({ plate: 'TEST-001', photoUrl: null })
  })

  it.each([null, { vehicleId: 'vehicle-1', passengerTokenExpiresAt: new Date('2020-01-01') }])(
    'does not load photo bytes for invalid or expired links (%j)', async record => {
      vi.mocked(prisma.reservation.findUnique).mockResolvedValue(record as never)
      expect(await getVehiclePhotoByToken('invalid-token')).toBeNull()
      expect(prisma.vehiclePhoto.findFirst).not.toHaveBeenCalled()
    },
  )

  it('returns only the assigned vehicle cover, in the same order as Flotilla', async () => {
    vi.mocked(prisma.reservation.findUnique).mockResolvedValue({ ...reservation, vehicleId: 'vehicle-1' } as never)
    const photo = { mimeType: 'image/jpeg', data: Buffer.from('photo') }
    vi.mocked(prisma.vehiclePhoto.findFirst).mockResolvedValue(photo as never)
    expect(await getVehiclePhotoByToken('valid-token')).toEqual(photo)
    expect(prisma.vehiclePhoto.findFirst).toHaveBeenCalledWith({
      where: { vehicleId: 'vehicle-1' }, select: { mimeType: true, data: true },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    })
  })

  it('uses the current vehicle when a passenger service was merged', async () => {
    vi.mocked(prisma.reservation.findUnique)
      .mockResolvedValueOnce({ ...reservation, mergedIntoId: 'res-2', vehicleId: 'old-vehicle' } as never)
      .mockResolvedValueOnce({ vehicleId: 'current-vehicle' } as never)
    vi.mocked(prisma.vehiclePhoto.findFirst).mockResolvedValue(null)
    expect(await getVehiclePhotoByToken('merged-token')).toBeNull()
    expect(prisma.vehiclePhoto.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { vehicleId: 'current-vehicle' } }))
  })

  it.each([null, { vehicleId: null }])('does not load photos for missing merged reservations or pending units (%j)', async record => {
    vi.mocked(prisma.reservation.findUnique)
      .mockResolvedValueOnce({ ...reservation, mergedIntoId: 'res-2', vehicleId: 'old-vehicle' } as never)
      .mockResolvedValueOnce(record as never)
    expect(await getVehiclePhotoByToken('merged-token')).toBeNull()
    expect(prisma.vehiclePhoto.findFirst).not.toHaveBeenCalled()
  })

  it('uses the assigned team of the merged destination service', async () => {
    vi.mocked(prisma.reservation.findUnique)
      .mockResolvedValueOnce({ ...reservation, mergedIntoId: 'res-2', driver: { name: 'Old driver', profilePhoto: null } } as never)
      .mockResolvedValueOnce({ ...reservation, id: 'res-2', folio: 'F-2', driver: { name: 'Current driver', profilePhoto: null } } as never)
    expect(await getTripByToken('merged-token')).toMatchObject({ folio: 'F-2', driver: { name: 'Current driver' }, redirectedFromFolio: 'F-1' })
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

  it('throws 410 submitting a change request with an expired token', async () => {
    vi.mocked(prisma.reservation.findUnique).mockResolvedValue({
      ...reservation,
      passengerTokenExpiresAt: new Date('2020-01-01'),
    } as never)

    await expect(
      submitChangeRequest('expired-token', { message: 'hola' } as never, null),
    ).rejects.toMatchObject({ statusCode: 410 })
    expect(prisma.$transaction).not.toHaveBeenCalled()
  })

  it.each(['completed', 'cancelled', 'no_show', 'merged'])(
    'throws 409 when the trip is in terminal state %s',
    async status => {
      vi.mocked(prisma.reservation.findUnique).mockResolvedValue({
        ...reservation,
        status,
      } as never)

      await expect(
        submitChangeRequest('token', { message: 'hola' } as never, null),
      ).rejects.toMatchObject({ statusCode: 409 })
      expect(prisma.$transaction).not.toHaveBeenCalled()
    },
  )

  it('persists the request and notification atomically, then emits the persistent notification', async () => {
    vi.mocked(prisma.reservation.findUnique).mockResolvedValue({ ...reservation, clientId: 'client-1' } as never)
    vi.mocked(prisma.passengerChangeRequest.create).mockResolvedValue({ id: 'change-1' } as never)
    vi.mocked(prisma.notification.create).mockResolvedValue({ id: 'notification-1' } as never)
    vi.mocked(prisma.auditLog.create).mockResolvedValue({} as never)

    const result = await submitChangeRequest(
      'token',
      { message: 'Cambiar hora', newPickup: 'Nuevo origen' } as never,
      '1.2.3.4',
    )

    expect(prisma.passengerChangeRequest.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          reservationId: reservation.id,
          message: 'Cambiar hora',
          newPickup: 'Nuevo origen',
        }),
      }),
    )
    expect(prisma.notification.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: 'passenger_change_request',
          reservationId: reservation.id,
          changeRequestId: 'change-1',
        }),
      }),
    )
    expect(emitToOps).toHaveBeenCalledWith(
      'notification:created',
      expect.objectContaining({ id: 'notification-1' }),
    )
    expect(result).toEqual({ ok: true, requestId: 'change-1' })
  })

  it('creates independent requests and notifications for multiple submissions', async () => {
    vi.mocked(prisma.reservation.findUnique).mockResolvedValue({ ...reservation, clientId: 'client-1' } as never)
    vi.mocked(prisma.passengerChangeRequest.create)
      .mockResolvedValueOnce({ id: 'change-1' } as never)
      .mockResolvedValueOnce({ id: 'change-2' } as never)
    vi.mocked(prisma.notification.create)
      .mockResolvedValueOnce({ id: 'notification-1', changeRequestId: 'change-1' } as never)
      .mockResolvedValueOnce({ id: 'notification-2', changeRequestId: 'change-2' } as never)
    vi.mocked(prisma.auditLog.create).mockResolvedValue({} as never)

    const first = await submitChangeRequest('token', { message: 'Cambiar hora' } as never, null)
    const second = await submitChangeRequest('token', { message: 'Cambiar destino' } as never, null)

    expect(first).toEqual({ ok: true, requestId: 'change-1' })
    expect(second).toEqual({ ok: true, requestId: 'change-2' })
    expect(prisma.notification.create).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        data: expect.objectContaining({ changeRequestId: 'change-1' }),
      }),
    )
    expect(prisma.notification.create).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        data: expect.objectContaining({ changeRequestId: 'change-2' }),
      }),
    )
    expect(emitToOps).toHaveBeenNthCalledWith(
      1,
      'notification:created',
      expect.objectContaining({ id: 'notification-1', changeRequestId: 'change-1' }),
    )
    expect(emitToOps).toHaveBeenNthCalledWith(
      2,
      'notification:created',
      expect.objectContaining({ id: 'notification-2', changeRequestId: 'change-2' }),
    )
  })
})
