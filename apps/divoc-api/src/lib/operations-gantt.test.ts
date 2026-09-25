import { describe, it, expect } from 'vitest'
import { ganttAvailability, ganttConflicts, businessDayRange, operationsGanttQuerySchema, type GanttTrip, type OperationsGanttView } from '@divoc/shared-types'

const at = (time: string) => `2026-09-25T${time}:00-06:00`
const trip = (id: string, start: string, end: string, patch: Partial<GanttTrip> = {}): GanttTrip => ({
  id, folio: id, passengerName: 'Demo', passengers: 1, pickup: 'A', dropoff: 'B', clientName: null,
  driverId: 'd1', vehicleId: 'v1', status: 'assigned', operationalStatus: 'assigned',
  startAt: at(start), endAt: at(end), estimated: false, startedAt: null, completedAt: null, ...patch,
})
const board = (trips: GanttTrip[] = []): OperationsGanttView => ({
  date: '2026-09-25', from: at('00:00'), toExclusive: '2026-09-26T00:00:00-06:00', generatedAt: at('08:00'), trips, blocks: [],
  drivers: [{ id: 'd1', name: 'Demo', status: 'available', licenseExpiry: null }],
  vehicles: [{ id: 'v1', plate: 'ABC', brand: 'Kia', model: 'Demo', status: 'available', photoId: null }],
})
describe('operations Gantt intervals and availability', () => {
  it('accepts real dates only, including leap days', () => {
    expect(operationsGanttQuerySchema.safeParse({ date: '2026-02-30' }).success).toBe(false)
    expect(operationsGanttQuerySchema.safeParse({ date: '2028-02-29' }).success).toBe(true)
    expect(operationsGanttQuerySchema.safeParse({ date: 'garbage' }).success).toBe(false)
  })
  it('uses 23/25-hour business days on DST transitions', () => {
    const spring = businessDayRange('2026-03-08'), fall = businessDayRange('2026-11-01')
    expect(spring.toExclusive.getTime() - spring.from.getTime()).toBe(23 * 3600_000)
    expect(fall.toExclusive.getTime() - fall.from.getTime()).toBe(25 * 3600_000)
  })
  it('merges touching reservations and carries estimated duration to the next slot', () => {
    const result = ganttAvailability(board([trip('a', '08:00', '09:00'), trip('b', '09:00', '10:00', { estimated: true }), trip('c', '11:00', '12:00')]), 'd1', 'v1', Date.parse(at('08:30')))
    expect(result).toEqual({ kind: 'available', from: Date.parse(at('10:00')), until: Date.parse(at('11:00')), estimated: true })
  })
  it('considers a vehicle assigned to another driver and a driver using another unit', () => {
    const result = ganttAvailability(board([trip('a', '08:00', '09:00', { driverId: 'd2' }), trip('b', '09:00', '10:00', { vehicleId: 'v2' })]), 'd1', 'v1', Date.parse(at('08:30')))
    expect(result.from).toBe(Date.parse(at('10:00')))
  })
  it('does not advertise an overdue ongoing service as available', () => {
    expect(ganttAvailability(board([trip('a', '07:00', '08:00', { status: 'in_progress' })]), 'd1', 'v1', Date.parse(at('09:00'))).kind).toBe('pending')
  })
  it('honors open-ended vehicle holds and driver-only movements', () => {
    const data = board()
    data.blocks = [{ id: 'p', label: 'Taller', driverId: null, vehicleId: 'v1', startAt: at('07:00'), endAt: null }]
    expect(ganttAvailability(data, 'd1', 'v1', Date.parse(at('08:00'))).kind).toBe('full')
    expect(ganttAvailability(data, 'd1', null, Date.parse(at('08:00'))).kind).toBe('available')
    data.blocks.push({ id: 'd', label: 'Entrega', driverId: 'd1', vehicleId: null, startAt: at('08:00'), endAt: at('09:00') })
    expect(ganttAvailability(data, 'd1', null, Date.parse(at('08:00'))).from).toBe(Date.parse(at('09:00')))
  })
  it('releases completed services today while retaining their programmed occupation on historical dates', () => {
    const data = board([trip('a', '00:00', '09:00', { status: 'completed' })])
    expect(ganttAvailability(data, 'd1', 'v1', Date.parse(at('08:00'))).from).toBe(Date.parse(at('08:00')))
    expect(ganttAvailability(data, 'd1', 'v1', Date.parse('2026-09-26T08:00:00-06:00')).from).toBe(Date.parse(at('09:00')))
  })
  it('returns only the gap before the next booking', () => {
    expect(ganttAvailability(board([trip('a', '09:00', '10:00')]), 'd1', 'v1', Date.parse(at('08:00'))).until).toBe(Date.parse(at('09:00')))
  })
  it('does not report availability for unavailable resources or expired licenses', () => {
    const data = board(); data.drivers[0]!.status = 'vacation'
    expect(ganttAvailability(data, 'd1', 'v1', Date.parse(at('08:00'))).kind).toBe('blocked')
    data.drivers[0]!.status = 'available'; data.drivers[0]!.licenseExpiry = '2020-01-01'
    expect(ganttAvailability(data, 'd1', 'v1', Date.parse(at('08:00'))).reason).toBe('Licencia vencida')
  })
  it('detects resource overlaps, permits touching endpoints and excludes finished trips', () => {
    expect([...ganttConflicts([trip('a', '08:00', '09:00'), trip('b', '09:00', '10:00')])]).toEqual([])
    expect([...ganttConflicts([trip('a', '08:00', '09:00'), trip('b', '08:30', '10:00', { driverId: 'd2' })])]).toEqual(['a', 'b'])
    expect([...ganttConflicts([trip('a', '08:00', '09:00', { status: 'completed' }), trip('b', '08:30', '10:00')])]).toEqual([])
  })
})
