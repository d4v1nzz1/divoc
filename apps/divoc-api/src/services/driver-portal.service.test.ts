import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: {
    user: { findUnique: vi.fn() },
    reservation: { findMany: vi.fn(), findFirst: vi.fn(), findUniqueOrThrow: vi.fn(), findFirstOrThrow: vi.fn(), update: vi.fn() },
    serviceQuote: { findFirst: vi.fn() },
    driver: { update: vi.fn() },
    tripLocationPoint: { createMany: vi.fn() },
    reservationEvent: { findFirst: vi.fn() },
    reservationStop: { findFirst: vi.fn(), update: vi.fn() },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(),
  },
  Prisma: {
    Decimal: class Decimal {
      val: number
      constructor(value: number | string) { this.val = Number(value) }
      plus(value: number | { val: number }) {
        return new Decimal(this.val + (typeof value === 'number' ? value : value.val))
      }
      toNumber() { return this.val }
      toFixed(digits: number) { return this.val.toFixed(digits) }
    },
  },
}))

vi.mock('./reservation-events.service', () => ({
  createReservationEvent: vi.fn().mockResolvedValue({ id: 'event-1', createdAt: new Date() }),
}))

vi.mock('../realtime/socket', () => ({
  emitToOps: vi.fn(),
  emitToDriver: vi.fn(),
  emitToPassenger: vi.fn(),
  emitDashboardUpdate: vi.fn(),
}))

vi.mock('./financial-close.service', () => ({
  createFinancialCloseRecords: vi.fn(),
  getFinancialCloseSnapshot: vi.fn().mockResolvedValue({
    budgetAmountAtClose: '900.00',
    waitingCostAtClose: null,
    waitingMarksAtClose: 0,
  }),
}))

vi.mock('./operational-flow.service', () => ({ synchronizeResources: vi.fn() }))
vi.mock('./completion-notifications.service', () => ({
  lockCompletionItinerary: vi.fn(),
  createCompletionNotification: vi.fn().mockResolvedValue(null),
}))

import { synchronizeResources } from './operational-flow.service'
import { createReservationEvent } from './reservation-events.service'
import { Prisma, prisma } from '@divoc/db'
import { emitToOps, emitToPassenger } from '../realtime/socket'
import { createFinancialCloseRecords, getFinancialCloseSnapshot } from './financial-close.service'
import {
  getMyProfile,
  getMyTrip,
  getMyTrips,
  recordFirstPassengerContact,
  registerDriverPayment,
  updateMyLocation,
  updateMyTripStop,
} from './driver-portal.service'

describe('driver-portal.service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.reservation.findMany).mockResolvedValue([] as never)
    vi.mocked(prisma.reservation.findFirstOrThrow).mockResolvedValue({
      id: 'res-1', paymentType: 'direct', operationalStatus: 'finishing', service: null,
    } as never)
    vi.mocked(prisma.$transaction).mockImplementation(async value => {
      if (typeof value === 'function') return value(prisma as never)
      return Promise.all(value as never)
    })
  })

  it('returns an empty trip list when the user has no linked driver', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ driverId: null, email: 'x@x.com' } as never)

    const trips = await getMyTrips('user-1')

    expect(trips).toEqual([])
    expect(prisma.reservation.findMany).not.toHaveBeenCalled()
  })

  it('scopes getMyTrip to the caller\'s own driverId', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ driverId: 'driver-1', email: 'x@x.com' } as never)
    vi.mocked(prisma.reservation.findFirst).mockResolvedValue({ id: 'res-1' } as never)

    await getMyTrip('user-1', 'res-1')

    expect(prisma.reservation.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 'res-1',
          driverId: 'driver-1',
          requestDraft: false,
          archivedAt: null,
        },
      }),
    )
  })

  it('returns the server-derived collection preview for a finishing direct trip', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ driverId: 'driver-1', email: 'x@x.com' } as never)
    vi.mocked(prisma.reservation.findFirst).mockResolvedValue({
      id: 'res-1', paymentType: 'direct', operationalStatus: 'finishing', service: null,
      authorizedPaymentMethod: null, budgetAmount: new Prisma.Decimal(900), category: 'local',
      itinerary: { rateGroupId: null }, client: { rateGroupId: null }, vehicle: { capacity: 4 },
      waitingTimeSessions: [],
    } as never)
    vi.mocked(prisma.serviceQuote.findFirst).mockResolvedValue({
      id: 'quote-1', folio: 'COT-1',
      lines: [{ budgetAmount: new Prisma.Decimal(900), paymentMethod: 'cash' }],
    } as never)
    vi.mocked(getFinancialCloseSnapshot).mockResolvedValue({
      budgetAmountAtClose: '900.00', waitingCostAtClose: '125.00', waitingMarksAtClose: 2,
    })

    const trip = await getMyTrip('user-1', 'res-1')

    expect(trip).toMatchObject({
      directCollection: {
        quoteFolio: 'COT-1', quotedAmount: '900.00', waitingAmount: '125.00',
        waitingMarks: 2, subtotal: '1025.00', paymentMethod: 'cash',
      },
      directCollectionBlockReason: null,
    })
  })

  it('returns null profile when the user has no linked driver', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ id: 'user-1', name: 'X', email: 'x@x.com', driver: null } as never)

    expect(await getMyProfile('user-1')).toBeNull()
  })

  it('throws 404 recording first contact for a trip that is not the driver\'s', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ driverId: 'driver-1', email: 'x@x.com' } as never)
    vi.mocked(prisma.reservation.findFirst).mockResolvedValue(null)

    await expect(
      recordFirstPassengerContact('user-1', 'res-1'),
    ).rejects.toMatchObject({ statusCode: 404 })
  })

  it('throws 409 when first contact was already recorded', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ driverId: 'driver-1', email: 'x@x.com' } as never)
    vi.mocked(prisma.reservation.findFirst).mockResolvedValue({ id: 'res-1' } as never)
    vi.mocked(prisma.reservationEvent.findFirst).mockResolvedValue({ id: 'existing-event' } as never)

    await expect(
      recordFirstPassengerContact('user-1', 'res-1'),
    ).rejects.toMatchObject({ statusCode: 409 })
  })

  it('emits an ops event once first contact is recorded', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ driverId: 'driver-1', email: 'x@x.com' } as never)
    vi.mocked(prisma.reservation.findFirst).mockResolvedValue({ id: 'res-1' } as never)
    vi.mocked(prisma.reservationEvent.findFirst).mockResolvedValue(null)

    await recordFirstPassengerContact('user-1', 'res-1')

    expect(emitToOps).toHaveBeenCalledWith(
      'reservation:first_passenger_contact',
      expect.objectContaining({ reservationId: 'res-1' }),
    )
  })

  it('persists and emits the same server timestamp for a driver location', async () => {
    const reportedAt = new Date('2026-08-05T18:30:00.000Z')
    vi.useFakeTimers()
    vi.setSystemTime(reportedAt)

    try {
      vi.mocked(prisma.user.findUnique).mockResolvedValue({ driverId: 'driver-1', email: 'x@x.com' } as never)
      vi.mocked(prisma.driver.update).mockResolvedValue({ id: 'driver-1' } as never)

      await updateMyLocation('user-1', { lat: 31.755, lng: -106.485 })

      expect(prisma.driver.update).toHaveBeenCalledWith({
        where: { id: 'driver-1' },
        data: { lastLat: 31.755, lastLng: -106.485, lastLocationAt: reportedAt },
      })
      expect(emitToOps).toHaveBeenCalledWith('driver:location', {
        driverId: 'driver-1',
        lat: 31.755,
        lng: -106.485,
        reportedAt: reportedAt.toISOString(),
      })
    } finally {
      vi.useRealTimers()
    }
  })

  it('records and privately emits GPS for the active reservation', async () => {
    const reportedAt = new Date('2026-08-05T18:30:00.000Z')
    vi.useFakeTimers()
    vi.setSystemTime(reportedAt)
    try {
      vi.mocked(prisma.user.findUnique).mockResolvedValue({ driverId: 'driver-1', email: 'x@x.com' } as never)
      vi.mocked(prisma.reservation.findMany).mockResolvedValue([{ id: 'res-1' }] as never)
      vi.mocked(prisma.driver.update).mockResolvedValue({ id: 'driver-1' } as never)
      vi.mocked(prisma.tripLocationPoint.createMany).mockResolvedValue({ count: 1 } as never)

      await updateMyLocation('user-1', { lat: 31.755, lng: -106.485 })

      expect(prisma.tripLocationPoint.createMany).toHaveBeenCalledWith({
        data: [{
          reservationId: 'res-1',
          driverId: 'driver-1',
          lat: 31.755,
          lng: -106.485,
          reportedAt,
        }],
      })
      expect(emitToPassenger).toHaveBeenCalledWith('res-1', 'driver:location', {
        driverId: 'driver-1',
        lat: 31.755,
        lng: -106.485,
        reportedAt: reportedAt.toISOString(),
      })
    } finally {
      vi.useRealTimers()
    }
  })

  it('enforces stop order on a multi-stop trip', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ driverId: 'driver-1', email: 'x@x.com' } as never)
    vi.mocked(prisma.reservationStop.findFirst).mockResolvedValue({
      id: 'stop-2',
      sequence: 2,
      status: 'planned',
      reservation: {
        status: 'in_progress',
        operationalStatus: 'in_transit',
        stops: [
          { id: 'stop-1', sequence: 1, status: 'arrived' },
          { id: 'stop-2', sequence: 2, status: 'planned' },
        ],
      },
    } as never)

    await expect(updateMyTripStop('user-1', 'res-1', 'stop-2', 'arrived'))
      .rejects.toMatchObject({ statusCode: 409 })
  })

  it('records arrival at the next pending stop', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ driverId: 'driver-1', email: 'x@x.com' } as never)
    vi.mocked(prisma.reservationStop.findFirst).mockResolvedValue({
      id: 'stop-2',
      sequence: 2,
      status: 'planned',
      reservation: {
        status: 'in_progress',
        operationalStatus: 'in_transit',
        stops: [
          { id: 'stop-1', sequence: 1, status: 'completed' },
          { id: 'stop-2', sequence: 2, status: 'planned' },
        ],
      },
    } as never)
    vi.mocked(prisma.reservationStop.update).mockResolvedValue({} as never)
    vi.mocked(prisma.auditLog.create).mockResolvedValue({} as never)
    vi.mocked(prisma.reservation.findFirst).mockResolvedValue({ id: 'res-1' } as never)

    await updateMyTripStop('user-1', 'res-1', 'stop-2', 'arrived')

    expect(prisma.reservationStop.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'stop-2' },
      data: expect.objectContaining({ status: 'arrived' }),
    }))
  })

  it('blocks collection when the accepted quote has no payment method', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ driverId: 'driver-1', email: 'x@x.com' } as never)
    vi.mocked(prisma.reservation.findFirst).mockResolvedValue({
      id: 'res-1',
      paymentType: 'direct',
      operationalStatus: 'finishing',
      authorizedPaymentMethod: null,
      service: null,
      client: { tipAllowed: true, rateGroupId: null },
      vehicle: { capacity: 4 },
    } as never)
    vi.mocked(prisma.serviceQuote.findFirst).mockResolvedValue({
      id: 'quote-1',
      folio: 'COT-1',
      lines: [{ budgetAmount: new Prisma.Decimal(900), paymentMethod: null }],
    } as never)

    await expect(registerDriverPayment('user-1', 'res-1', { tip: 0 }))
      .rejects.toMatchObject({ statusCode: 422 })

    expect(createFinancialCloseRecords).not.toHaveBeenCalled()
  })

  it.each([
    { experience: undefined, paymentMethod: undefined },
    { experience: 'bad', paymentMethod: 'cash' },
    { experience: 'good', paymentMethod: 'transfer' },
    { experience: 'excellent', paymentMethod: 'check' },
    { experience: 'excellent', paymentMethod: 'card_zettle' },
  ] as const)('completes collection with experience $experience and actual method $paymentMethod', async ({ experience, paymentMethod }) => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ driverId: 'driver-1', email: 'x@x.com' } as never)
    vi.mocked(prisma.reservation.findFirst).mockResolvedValue({
      id: 'res-1',
      paymentType: 'direct',
      operationalStatus: 'finishing',
      authorizedPaymentMethod: null,
      budgetAmount: null,
      category: 'local',
      service: null,
      client: { tipAllowed: true, rateGroupId: null },
      vehicle: { capacity: 4 },
    } as never)
    vi.mocked(prisma.serviceQuote.findFirst).mockResolvedValue({
      id: 'quote-1',
      folio: 'COT-1',
      lines: [{ budgetAmount: new Prisma.Decimal(900), paymentMethod: 'card_zettle' }],
    } as never)
    vi.mocked(getFinancialCloseSnapshot).mockResolvedValue({
      budgetAmountAtClose: '900.00',
      waitingCostAtClose: '125.00',
      waitingMarksAtClose: 2,
    })
    vi.mocked(prisma.reservation.findUniqueOrThrow).mockResolvedValue({
      id: 'res-1',
      stops: [],
      waitingTimeSessions: [],
    } as never)

    await registerDriverPayment('user-1', 'res-1', { tip: 50, notes: 'Cobrado', experience, paymentMethod })

    expect(prisma.reservation.update).toHaveBeenCalledWith({ where: { id: 'res-1' }, data: { status: 'completed', operationalStatus: 'completed', completedAt: expect.any(Date) } })
    expect(synchronizeResources).toHaveBeenCalledWith(expect.anything(), undefined, undefined, 'completed')
    expect(createReservationEvent).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ newValue: 'completed', metadata: { experience: experience ?? null } }))
    expect(createFinancialCloseRecords).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        paymentMethod: paymentMethod ?? 'card_zettle',
        fare: expect.objectContaining({ val: 1025 }),
        notes: 'Cobrado',
        snapshot: expect.objectContaining({
          budgetAmountAtClose: '900.00',
          waitingCostAtClose: '125.00',
          acceptedQuoteFolioAtClose: 'COT-1',
          quotedPaymentMethodAtClose: 'card_zettle',
        }),
      }),
    )
  })
  it('returns a completed collection on retry without charging again', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ driverId: 'driver-1', email: 'x@x.com' } as never)
    vi.mocked(prisma.reservation.findFirst).mockResolvedValue({ id: 'res-1', paymentType: 'direct', operationalStatus: 'completed', service: { id: 'service-1' } } as never)
    vi.mocked(prisma.reservation.findFirstOrThrow).mockResolvedValue({ id: 'res-1', operationalStatus: 'completed' } as never)
    await registerDriverPayment('user-1', 'res-1', { tip: 0, paymentMethod: 'transfer' })
    expect(createFinancialCloseRecords).not.toHaveBeenCalled()
    expect(prisma.reservation.update).not.toHaveBeenCalled()
  })

  it('rejects a collection for another driver', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ driverId: 'driver-1', email: 'x@x.com' } as never)
    vi.mocked(prisma.reservation.findFirst).mockResolvedValue(null)
    await expect(registerDriverPayment('user-1', 'res-1', { tip: 0, paymentMethod: 'cash' }))
      .rejects.toMatchObject({ statusCode: 404 })
    expect(createFinancialCloseRecords).not.toHaveBeenCalled()
  })

  it.each([
    { paymentType: 'credit', operationalStatus: 'finishing' },
    { paymentType: 'direct', operationalStatus: 'in_transit' },
  ])('rejects collection outside the direct finishing flow: %o', async state => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ driverId: 'driver-1', email: 'x@x.com' } as never)
    vi.mocked(prisma.reservation.findFirst).mockResolvedValue({ id: 'res-1', ...state } as never)
    await expect(registerDriverPayment('user-1', 'res-1', { tip: 0, paymentMethod: 'cash' }))
      .rejects.toMatchObject({ statusCode: 422 })
    expect(createFinancialCloseRecords).not.toHaveBeenCalled()
  })

})
