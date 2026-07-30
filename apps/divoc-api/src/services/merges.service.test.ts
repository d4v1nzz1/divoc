import { describe, expect, it } from 'vitest'
import { calculateMergeOccupancy } from './merges.service'

const stops = [
  { key: 'a', address: 'Origen A', plannedAt: '2026-07-30T15:00:00.000Z' },
  { key: 'b', address: 'Conexión', plannedAt: '2026-07-30T15:30:00.000Z' },
  { key: 'c', address: 'Destino B', plannedAt: '2026-07-30T16:00:00.000Z' },
]

describe('calculateMergeOccupancy', () => {
  it('uses the peak simultaneous occupancy instead of summing every passenger', () => {
    const result = calculateMergeOccupancy(stops, [
      { identity: 'ana', name: 'Ana', pickupStopKey: 'a', dropoffStopKey: 'b' },
      { identity: 'beto', name: 'Beto', pickupStopKey: 'b', dropoffStopKey: 'c' },
    ])

    expect(result.peak).toBe(1)
    expect(result.stopViews.map(stop => stop.onboardAfter)).toEqual([1, 1, 0])
    expect(result.stopViews[1]).toMatchObject({
      pickups: ['Beto'],
      dropoffs: ['Ana'],
    })
  })

  it('counts overlapping journeys at their actual peak', () => {
    const result = calculateMergeOccupancy(stops, [
      { identity: 'ana', name: 'Ana', pickupStopKey: 'a', dropoffStopKey: 'c' },
      { identity: 'beto', name: 'Beto', pickupStopKey: 'b', dropoffStopKey: 'c' },
    ])

    expect(result.peak).toBe(2)
    expect(result.stopViews.map(stop => stop.onboardAfter)).toEqual([1, 2, 0])
  })

  it('rejects a passenger dropoff before pickup', () => {
    expect(() => calculateMergeOccupancy(stops, [
      { identity: 'ana', name: 'Ana', pickupStopKey: 'c', dropoffStopKey: 'a' },
    ])).toThrow('aún no han subido')
  })
})
