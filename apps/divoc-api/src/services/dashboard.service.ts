import { prisma, Prisma } from '@divoc/db'
import { addBusinessDateDays, businessDateKey, businessDateTimeToInstant, currentBusinessDayRange } from '@divoc/shared-types'

export async function getKpis() {
  const operationalOnly = { requestDraft: false, archivedAt: null, consolidationId: null } as const
  const now = new Date()
  const todayKey = businessDateKey(now)
  const { from: todayStart, to: todayEnd } = currentBusinessDayRange(now)
  const weekday = new Date(`${todayKey}T00:00:00.000Z`).getUTCDay()
  const weekStartKey = addBusinessDateDays(todayKey, -(weekday === 0 ? 6 : weekday - 1))
  const weekStart = businessDateTimeToInstant(weekStartKey, '00:00')
  const monthStart = businessDateTimeToInstant(`${todayKey.slice(0, 7)}-01`, '00:00')

  const [
    // Reservations
    rPending,
    rConfirmed,
    rAssigned,
    rInProgress,
    rScheduledToday,
    rCompletedToday,
    rCancelledToday,
    upcomingReservations,
    // Fleet
    vAvailable,
    vInService,
    vMaintenance,
    vInactive,
    // Drivers
    dAvailable,
    dBusy,
    dOffDuty,
    dVacation,
    // Revenue
    revenueToday,
    revenueWeek,
    revenueMonth,
  ] = await Promise.all([
    // --- Reservations ---
    prisma.reservation.count({ where: { ...operationalOnly, status: 'pending' } }),
    prisma.reservation.count({ where: { ...operationalOnly, status: 'confirmed' } }),
    prisma.reservation.count({ where: { ...operationalOnly, status: 'assigned' } }),
    prisma.reservation.count({ where: { ...operationalOnly, status: 'in_progress' } }),
    prisma.reservation.count({
      where: {
        ...operationalOnly,
        scheduledAt: { gte: todayStart, lte: todayEnd },
        status: { not: 'cancelled' },
      },
    }),
    prisma.reservation.count({
      where: { ...operationalOnly, completedAt: { gte: todayStart, lte: todayEnd }, status: 'completed' },
    }),
    prisma.reservation.count({
      where: { ...operationalOnly, cancelledAt: { gte: todayStart, lte: todayEnd }, status: 'cancelled' },
    }),
    prisma.reservation.findMany({
      where: {
        ...operationalOnly,
        scheduledAt: { gte: now },
        status: { in: ['confirmed', 'assigned'] },
      },
      select: {
        id: true,
        folio: true,
        passengerName: true,
        pickup: true,
        dropoff: true,
        scheduledAt: true,
        status: true,
        passengers: true,
        driver: { select: { id: true, name: true } },
        vehicle: { select: { id: true, plate: true, brand: true, model: true } },
      },
      orderBy: { scheduledAt: 'asc' },
      take: 5,
    }),
    // --- Fleet ---
    prisma.vehicle.count({ where: { status: 'available' } }),
    prisma.vehicle.count({ where: { status: 'in_service' } }),
    prisma.vehicle.count({ where: { status: 'maintenance' } }),
    prisma.vehicle.count({ where: { status: 'inactive' } }),
    // --- Drivers ---
    prisma.driver.count({ where: { status: 'available' } }),
    prisma.driver.count({ where: { status: 'busy' } }),
    prisma.driver.count({ where: { status: 'off_duty' } }),
    prisma.driver.count({ where: { status: 'vacation' } }),
    // --- Revenue ---
    prisma.service.aggregate({
      where: { createdAt: { gte: todayStart, lte: todayEnd } },
      _sum: { total: true },
    }),
    prisma.service.aggregate({
      where: { createdAt: { gte: weekStart } },
      _sum: { total: true },
    }),
    prisma.service.aggregate({
      where: { createdAt: { gte: monthStart } },
      _sum: { total: true },
    }),
  ])

  const zero = new Prisma.Decimal(0)

  return {
    reservations: {
      scheduledToday: rScheduledToday,
      pending: rPending,
      confirmed: rConfirmed,
      assigned: rAssigned,
      inProgress: rInProgress,
      completedToday: rCompletedToday,
      cancelledToday: rCancelledToday,
      upcoming: upcomingReservations,
    },
    fleet: {
      available: vAvailable,
      inService: vInService,
      maintenance: vMaintenance,
      inactive: vInactive,
      total: vAvailable + vInService + vMaintenance + vInactive,
    },
    drivers: {
      available: dAvailable,
      busy: dBusy,
      offDuty: dOffDuty,
      vacation: dVacation,
      total: dAvailable + dBusy + dOffDuty + dVacation,
    },
    revenue: {
      today: revenueToday._sum.total ?? zero,
      thisWeek: revenueWeek._sum.total ?? zero,
      thisMonth: revenueMonth._sum.total ?? zero,
    },
    generatedAt: now.toISOString(),
  }
}
