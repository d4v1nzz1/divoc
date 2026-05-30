import { prisma, Prisma } from '@divoc/db'

function startOfDay(d: Date): Date {
  const r = new Date(d)
  r.setUTCHours(0, 0, 0, 0)
  return r
}

function endOfDay(d: Date): Date {
  const r = new Date(d)
  r.setUTCHours(23, 59, 59, 999)
  return r
}

function startOfWeek(d: Date): Date {
  const r = new Date(d)
  const day = r.getUTCDay()
  r.setUTCDate(r.getUTCDate() - (day === 0 ? 6 : day - 1))
  r.setUTCHours(0, 0, 0, 0)
  return r
}

function startOfMonth(d: Date): Date {
  const r = new Date(d)
  r.setUTCDate(1)
  r.setUTCHours(0, 0, 0, 0)
  return r
}

export async function getKpis() {
  const now = new Date()
  const todayStart = startOfDay(now)
  const todayEnd = endOfDay(now)
  const weekStart = startOfWeek(now)
  const monthStart = startOfMonth(now)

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
    prisma.reservation.count({ where: { status: 'pending' } }),
    prisma.reservation.count({ where: { status: 'confirmed' } }),
    prisma.reservation.count({ where: { status: 'assigned' } }),
    prisma.reservation.count({ where: { status: 'in_progress' } }),
    prisma.reservation.count({
      where: {
        scheduledAt: { gte: todayStart, lte: todayEnd },
        status: { not: 'cancelled' },
      },
    }),
    prisma.reservation.count({
      where: { completedAt: { gte: todayStart, lte: todayEnd }, status: 'completed' },
    }),
    prisma.reservation.count({
      where: { cancelledAt: { gte: todayStart, lte: todayEnd }, status: 'cancelled' },
    }),
    prisma.reservation.findMany({
      where: {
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
