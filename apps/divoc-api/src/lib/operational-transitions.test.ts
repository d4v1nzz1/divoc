import { describe, expect, it } from 'vitest'
import {
  administrativeStatusForOperational,
  assertOperationalTransition,
  isBackwardOperationalTransition,
  isForwardOperationalTransition,
} from './operational-transitions'

describe('operational trip transitions', () => {
  it.each([
    ['assigned', 'en_route_pickup'],
    ['en_route_pickup', 'at_point'],
    ['at_point', 'passenger_on_board'],
    ['passenger_on_board', 'in_transit'],
    ['in_transit', 'waiting'],
    ['waiting', 'in_transit'],
    ['in_transit', 'finishing'],
    ['finishing', 'completed'],
  ] as const)('accepts %s → %s', (from, to) => {
    expect(isForwardOperationalTransition(from, to)).toBe(true)
    expect(() => assertOperationalTransition(from, to, false)).not.toThrow()
  })

  it('allows one-step backward correction only with a reason', () => {
    expect(isBackwardOperationalTransition('passenger_on_board', 'at_point')).toBe(true)
    expect(() => assertOperationalTransition(
      'passenger_on_board',
      'at_point',
      true,
    )).toThrowError(expect.objectContaining({ statusCode: 400 }))
    expect(() => assertOperationalTransition(
      'passenger_on_board',
      'at_point',
      true,
      'Estado capturado por error',
    )).not.toThrow()
  })

  it('rejects skipping steps and terminal changes', () => {
    expect(() => assertOperationalTransition('assigned', 'in_transit', false))
      .toThrowError(expect.objectContaining({ statusCode: 422 }))
    expect(() => assertOperationalTransition('completed', 'finishing', true, 'corrección'))
      .toThrowError(expect.objectContaining({ statusCode: 422 }))
  })

  it('maps granular states to the compatible administrative state', () => {
    expect(administrativeStatusForOperational('assigned')).toBe('assigned')
    expect(administrativeStatusForOperational('waiting')).toBe('in_progress')
    expect(administrativeStatusForOperational('completed')).toBe('completed')
    expect(administrativeStatusForOperational('cancelled')).toBe('cancelled')
  })
})
