import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: {
    reservation: { findMany: vi.fn() },
    service: { findMany: vi.fn() },
    fuelLog: { findMany: vi.fn() },
    passenger: { findUnique: vi.fn() },
  },
}))

vi.mock('./vehicles.service', () => ({
  getVehicleBalance: vi.fn(),
}))

import { prisma } from '@divoc/db'
import { getVehicleBalance } from './vehicles.service'
import {
  getTripsReport,
  getFuelReport,
  getVehicleReport,
  getPassengerReport,
} from './reports.service'

const from = new Date('2026-07-01T00:00:00.000Z')
const to = new Date('2026-07-31T23:59:59.000Z')

describe('getTripsReport', () => {
  beforeEach(() => vi.clearAllMocks())

  it('groups trips by category, including a bucket for uncategorized trips', async () => {
    vi.mocked(prisma.reservation.findMany).mockResolvedValue([
      { id: '1', status: 'completed', category: 'local', service: { total: 500 } },
      { id: '2', status: 'completed', category: 'local', service: { total: 300 } },
      { id: '3', status: 'cancelled', category: null, service: null },
    ] as never)

    const report = await getTripsReport({ from, to })

    expect(report.byCategory).toEqual({ local: 2, sin_categoria: 1 })
    expect(report.summary).toEqual({ total: 3, completed: 2, cancelled: 1, revenue: 800 })
  })

  it('passes the category filter through to the query', async () => {
    vi.mocked(prisma.reservation.findMany).mockResolvedValue([])

    await getTripsReport({ from, to, category: 'cruce' })

    expect(prisma.reservation.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ category: 'cruce' }) }),
    )
  })
})

describe('getFuelReport', () => {
  beforeEach(() => vi.clearAllMocks())

  it('sums liters/cost and groups by vehicle', async () => {
    vi.mocked(prisma.fuelLog.findMany).mockResolvedValue([
      { id: '1', liters: 40, cost: 950, odometer: 1000, filledAt: new Date(), vehicle: { id: 'v1', plate: 'ABC-1' }, driver: null },
      { id: '2', liters: 35, cost: 800, odometer: 1200, filledAt: new Date(), vehicle: { id: 'v1', plate: 'ABC-1' }, driver: null },
      { id: '3', liters: 50, cost: 1100, odometer: 500, filledAt: new Date(), vehicle: { id: 'v2', plate: 'XYZ-2' }, driver: null },
    ] as never)

    const report = await getFuelReport({ from, to })

    expect(report.summary).toEqual({ totalLiters: 125, totalCost: 2850, count: 3 })
    expect(report.byVehicle).toEqual([
      { vehicleId: 'v1', plate: 'ABC-1', liters: 75, cost: 1750, count: 2 },
      { vehicleId: 'v2', plate: 'XYZ-2', liters: 50, cost: 1100, count: 1 },
    ])
  })
})

describe('getVehicleReport', () => {
  beforeEach(() => vi.clearAllMocks())

  it('adds fuel cost on top of the existing vehicle balance', async () => {
    vi.mocked(getVehicleBalance).mockResolvedValue({
      vehicle: { id: 'v1', plate: 'ABC-1' },
      pettyCashBalance: null,
      revenue: 5000,
      costs: 500,
      expensesCost: 300,
      patrimonialCost: 200,
      utility: 4500,
      tripCount: 10,
      expensesByCategory: {},
    } as never)
    vi.mocked(prisma.fuelLog.findMany).mockResolvedValue([
      { cost: 900, liters: 40 },
      { cost: 100, liters: 5 },
    ] as never)

    const report = await getVehicleReport('v1', { from, to })

    expect(report.fuelCost).toBe(1000)
    expect(report.costs).toBe(1500)
    expect(report.utility).toBe(3500)
    expect(report.tripCount).toBe(10)
  })
})

describe('getPassengerReport', () => {
  beforeEach(() => vi.clearAllMocks())

  it('throws 404 for an unknown passenger', async () => {
    vi.mocked(prisma.passenger.findUnique).mockResolvedValue(null)
    await expect(getPassengerReport('missing', { from, to })).rejects.toMatchObject({ statusCode: 404 })
  })

  it('sums spend across the passenger trips in range', async () => {
    vi.mocked(prisma.passenger.findUnique).mockResolvedValue({ id: 'p1', name: 'Tony Stark' } as never)
    vi.mocked(prisma.reservation.findMany).mockResolvedValue([
      { id: 'r1', folio: 'DIV-1', scheduledAt: new Date(), status: 'completed', service: { total: 800 } },
      { id: 'r2', folio: 'DIV-2', scheduledAt: new Date(), status: 'completed', service: { total: 400 } },
    ] as never)

    const report = await getPassengerReport('p1', { from, to })

    expect(report.tripCount).toBe(2)
    expect(report.totalSpent).toBe(1200)
  })
})
