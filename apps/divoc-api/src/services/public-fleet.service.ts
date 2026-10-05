import { prisma } from '@divoc/db'
import type { PublicFleetCategory, PublicFleetVehicle } from '@divoc/shared-types'

// Ops has a free-text vehicle type. Recognize known passenger classes without
// publishing unrelated vehicles or treating every "Ejecutivo" as a sedan.
export function fleetCategory(vehicle: { vehicleType: string | null; brand: string; model: string }): PublicFleetCategory | null {
  const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const type = normalize(vehicle.vehicleType ?? '')
  const model = normalize(vehicle.brand + ' ' + vehicle.model)
  if (/\b(hiace|sprinter|transit|sienna|odyssey|caravelle)\b/.test(model)) return 'van'
  if (/\b(van|minivan|minibus)\b/.test(type)) return 'van'
  if (/\b(suburban|tahoe|aviator|navigator|explorer|expedition|kicks|terramont|teramont|yukon|escalade)\b/.test(model)) return 'suv'
  if (/\b(suv|vagoneta|crossover)\b/.test(type)) return 'suv'
  if (/\b(sedan|berlina)\b/.test(type)) return 'sedan'
  if (/\b(serie [357]|es\s?250|camry|altima|sentra|forte|continental)\b/.test(model)) return 'sedan'
  return null
}

const publishedWhere = { status: { not: 'inactive' as const } }

export async function listPublicFleet(): Promise<PublicFleetVehicle[]> {
  const vehicles = await prisma.vehicle.findMany({
    where: publishedWhere,
    select: {
      id: true, vehicleType: true, brand: true, model: true,
      year: true, color: true, capacity: true,
      publicName: true, publicSize: true, luggageCapacity: true,
      photos: { select: { id: true }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }], take: 1 },
    },
    orderBy: [{ brand: 'asc' }, { model: 'asc' }, { year: 'desc' }, { id: 'asc' }],
  })
  return vehicles.flatMap(vehicle => {
    const category = fleetCategory(vehicle)
    if (!category || vehicle.capacity < 1) return []
    return [{
      id: vehicle.id, category, brand: vehicle.brand, model: vehicle.model,
      year: vehicle.year, color: vehicle.color, capacity: vehicle.capacity,
      publicName: vehicle.publicName ?? null,
      publicSize: vehicle.publicSize === 'compact' || vehicle.publicSize === 'full_size' ? vehicle.publicSize : null,
      luggageCapacity: vehicle.luggageCapacity ?? null,
      photoUrl: vehicle.photos[0]
        ? '/api/public/fleet/' + vehicle.id + '/photo?v=' + vehicle.photos[0].id
        : null,
    }]
  })
}

export async function getPublicFleetPhoto(id: string) {
  const vehicle = await prisma.vehicle.findFirst({
    where: { ...publishedWhere, id, capacity: { gt: 0 } },
    select: { vehicleType: true, brand: true, model: true },
  })
  if (!vehicle || !fleetCategory(vehicle)) return null
  // Serve only the cover, never arbitrary files from the internal gallery.
  return prisma.vehiclePhoto.findFirst({
    where: { vehicleId: id },
    select: { mimeType: true, data: true },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  })
}
