import Fastify from 'fastify'
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@divoc/db', () => ({
  prisma: {
    vehicle: { findMany: vi.fn(), findFirst: vi.fn() },
    vehiclePhoto: { findFirst: vi.fn() },
  },
}))
import { prisma } from '@divoc/db'
import { publicFleetRoutes } from './public-fleet'
import { fleetCategory } from '../services/public-fleet.service'

const id = '7b8542dc-7e22-4ce2-b4ab-802f9f986b04'
const vehicle = {
  id, vehicleType: 'Vagoneta', brand: 'Chevrolet', model: 'Suburban Shark',
  year: 2023, color: 'Gris', capacity: 6, photos: [{ id: 'cover' }],
  plate: 'PRIVATE', ownerName: 'PRIVATE', vin: 'PRIVATE', notes: 'PRIVATE',
}

describe('public fleet', () => {
  let app: ReturnType<typeof Fastify>
  beforeEach(async () => {
    vi.clearAllMocks()
    app = Fastify()
    await app.register(publicFleetRoutes)
    await app.ready()
  })
  afterEach(async () => { await app.close() })

  it('publishes only commercial fields and excludes inactive vehicles at the database boundary', async () => {
    vi.mocked(prisma.vehicle.findMany).mockResolvedValue([vehicle] as never)
    const response = await app.inject('/api/public/fleet')
    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ vehicles: [{
      id, category: 'suv', brand: 'Chevrolet', model: 'Suburban Shark',
      year: 2023, color: 'Gris', capacity: 6,
      publicName: null, publicSize: null, luggageCapacity: null,
      photoUrl: '/api/public/fleet/' + id + '/photo?v=cover',
    }] })
    const query = vi.mocked(prisma.vehicle.findMany).mock.calls[0]?.[0]
    expect(query?.where).toEqual({ status: { not: 'inactive' } })
    expect(query?.select).not.toHaveProperty('plate')
    expect(query?.select).not.toHaveProperty('ownerName')
    expect(query?.select).not.toHaveProperty('status')
    expect(response.body).not.toContain('PRIVATE')
  })

  it('handles no photos and omits unclassified or invalid-capacity vehicles', async () => {
    vi.mocked(prisma.vehicle.findMany).mockResolvedValue([
      { ...vehicle, photos: [] },
      { ...vehicle, brand: 'Unknown', model: 'Truck', vehicleType: 'Carga' },
      { ...vehicle, capacity: 0 },
    ] as never)
    const response = await app.inject('/api/public/fleet')
    expect(response.json().vehicles).toHaveLength(1)
    expect(response.json().vehicles[0].photoUrl).toBeNull()
  })

  it('returns verified display fields including zero luggage without exposing private notes', async () => {
    vi.mocked(prisma.vehicle.findMany).mockResolvedValue([{ ...vehicle, publicName: 'Chevrolet Suburban', publicSize: 'full_size', luggageCapacity: 0 }] as never)
    const response = await app.inject('/api/public/fleet')
    expect(response.json().vehicles[0]).toMatchObject({ publicName: 'Chevrolet Suburban', publicSize: 'full_size', luggageCapacity: 0 })
    expect(response.body).not.toContain('PRIVATE')
  })

  it('classifies known passenger models before the free-text type', () => {
    expect(fleetCategory({ vehicleType: 'Ejecutivo', brand: 'BMW', model: 'Serie 5' })).toBe('sedan')
    expect(fleetCategory({ vehicleType: 'Vagoneta', brand: 'Toyota', model: 'Sienna' })).toBe('van')
    expect(fleetCategory({ vehicleType: null, brand: 'Suburban', model: 'LTZ' })).toBe('suv')
    expect(fleetCategory({ vehicleType: 'Sedán', brand: 'Kia', model: 'Forte' })).toBe('sedan')
    expect(fleetCategory({ vehicleType: 'Camión', brand: 'Unknown', model: 'Unknown' })).toBeNull()
  })

  it('serves only the first cover of an eligible vehicle', async () => {
    vi.mocked(prisma.vehicle.findFirst).mockResolvedValue(vehicle as never)
    const data = Buffer.from([0xff, 0xd8, 0xff, 0xd9])
    vi.mocked(prisma.vehiclePhoto.findFirst).mockResolvedValue({ mimeType: 'image/jpeg', data } as never)
    const response = await app.inject('/api/public/fleet/' + id + '/photo')
    expect(response.statusCode).toBe(200)
    expect(response.headers['content-type']).toBe('image/jpeg')
    expect(response.rawPayload).toEqual(data)
    expect(prisma.vehicle.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id, status: { not: 'inactive' }, capacity: { gt: 0 } },
    }))
    expect(prisma.vehiclePhoto.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { vehicleId: id }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    }))
  })

  it('does not serve photos for an inactive, missing or unclassified vehicle', async () => {
    vi.mocked(prisma.vehicle.findFirst).mockResolvedValue(null)
    expect((await app.inject('/api/public/fleet/' + id + '/photo')).statusCode).toBe(404)
    vi.mocked(prisma.vehicle.findFirst).mockResolvedValue({ vehicleType: 'Cargo', brand: 'Unknown', model: 'Truck' } as never)
    expect((await app.inject('/api/public/fleet/' + id + '/photo')).statusCode).toBe(404)
    expect(prisma.vehiclePhoto.findFirst).not.toHaveBeenCalled()
  })

  it('rejects invalid ids, missing photos and unsupported image content', async () => {
    expect((await app.inject('/api/public/fleet/not-a-uuid/photo')).statusCode).toBe(400)
    expect(prisma.vehicle.findFirst).not.toHaveBeenCalled()
    vi.mocked(prisma.vehicle.findFirst).mockResolvedValue(vehicle as never)
    vi.mocked(prisma.vehiclePhoto.findFirst).mockResolvedValue(null)
    expect((await app.inject('/api/public/fleet/' + id + '/photo')).statusCode).toBe(404)
    vi.mocked(prisma.vehiclePhoto.findFirst).mockResolvedValue({ mimeType: 'text/html', data: Buffer.from('html') } as never)
    expect((await app.inject('/api/public/fleet/' + id + '/photo')).statusCode).toBe(404)
  })
})
