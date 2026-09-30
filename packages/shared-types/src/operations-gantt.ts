import { z } from 'zod'
import { businessDayRange } from './business-time'

export const operationsGanttQuerySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
    try { businessDayRange(value); return true } catch { return false }
  }, 'Fecha inválida'),
})

export interface GanttDriver {
  id: string
  name: string
  status: string
  licenseExpiry: string | null
}
export interface GanttVehicle {
  id: string
  plate: string
  brand: string
  model: string
  status: string
  photoId: string | null
}
export interface GanttTrip {
  manuallyRegularizedAt?: string | null
  id: string
  folio: string
  passengerName: string
  passengers: number
  pickup: string
  dropoff: string
  clientName: string | null
  driverId: string | null
  vehicleId: string | null
  status: string
  operationalStatus: string | null
  startAt: string
  endAt: string
  estimated: boolean
  startedAt: string | null
  completedAt: string | null
}
export interface GanttBlock {
  id: string
  label: string
  driverId: string | null
  vehicleId: string | null
  startAt: string
  endAt: string | null
}
export interface OperationsGanttView {
  date: string
  from: string
  toExclusive: string
  generatedAt: string
  drivers: GanttDriver[]
  vehicles: GanttVehicle[]
  trips: GanttTrip[]
  blocks: GanttBlock[]
}

export function ganttOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && aEnd > bStart
}

export function ganttConflicts(trips: readonly GanttTrip[]): Set<string> {
  const conflicts = new Set<string>()
  const active = trips.filter(t => !['completed', 'no_show', 'cancelled'].includes(t.status))
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i]!, b = active[j]!
      if (((a.driverId && a.driverId === b.driverId) || (a.vehicleId && a.vehicleId === b.vehicleId))
        && ganttOverlap(Date.parse(a.startAt), Date.parse(a.endAt), Date.parse(b.startAt), Date.parse(b.endAt))) {
        conflicts.add(a.id); conflicts.add(b.id)
      }
    }
  }
  return conflicts
}

export interface GanttAvailability {
  kind: 'available' | 'blocked' | 'pending' | 'full'
  from?: number
  until?: number
  reason?: string
  estimated?: boolean
}

/** Uses all reservations, never the filtered UI subset. Windows are half-open. */
export function ganttAvailability(
  board: OperationsGanttView, driverId: string | null, vehicleId: string | null, now: number,
): GanttAvailability {
  if (!driverId) return { kind: 'blocked', reason: 'Sin chofer' }
  const end = Date.parse(board.toExclusive)
  const today = now >= Date.parse(board.from) && now < end
  const start = today ? now : Date.parse(board.from)
  const driver = board.drivers.find(d => d.id === driverId)
  const vehicle = board.vehicles.find(v => v.id === vehicleId)
  if (driver?.status === 'inactive' || (today && ['off_duty', 'vacation'].includes(driver?.status ?? ''))) {
    return { kind: 'blocked', reason: 'Chofer no disponible' }
  }
  if (driver?.licenseExpiry && Date.parse(driver.licenseExpiry) < start) return { kind: 'blocked', reason: 'Licencia vencida' }
  if (vehicle?.status === 'inactive' || (today && ['maintenance', 'cleaning', 'incident'].includes(vehicle?.status ?? ''))) {
    return { kind: 'blocked', reason: 'Unidad no disponible' }
  }
  const relevant = board.trips.filter(t => (t.driverId === driverId || (!!vehicleId && t.vehicleId === vehicleId))
    && !['no_show', 'cancelled'].includes(t.status) && (!today || t.status !== 'completed'))
  if (today && relevant.some(t => t.status === 'in_progress' && Date.parse(t.endAt) <= now)) {
    return { kind: 'pending', reason: 'Pendiente de finalizar' }
  }
  if (today && ((driver?.status === 'busy' && !relevant.some(t => t.driverId === driverId && t.status === 'in_progress'))
    || (vehicle?.status === 'in_service' && !relevant.some(t => t.vehicleId === vehicleId && t.status === 'in_progress')))) {
    return { kind: 'blocked', reason: 'Ocupación por confirmar' }
  }
  const intervals = [
    ...relevant.map(t => ({ start: Date.parse(t.startAt), end: Date.parse(t.endAt), estimated: t.estimated })),
    ...board.blocks.filter(b => b.driverId === driverId || (!!vehicleId && b.vehicleId === vehicleId))
      .map(b => ({ start: Date.parse(b.startAt), end: b.endAt ? Date.parse(b.endAt) : Infinity, estimated: false })),
  ].sort((a, b) => a.start - b.start)
  let cursor = start, estimated = false
  for (const interval of intervals) {
    if (interval.end <= cursor) continue
    if (interval.start > cursor) return { kind: 'available', from: cursor, until: Math.min(interval.start, end), estimated }
    cursor = Math.max(cursor, interval.end)
    estimated ||= interval.estimated
    if (cursor >= end) return { kind: 'full', reason: 'Sin hueco en la jornada' }
  }
  return { kind: 'available', from: cursor, until: end, estimated }
}
