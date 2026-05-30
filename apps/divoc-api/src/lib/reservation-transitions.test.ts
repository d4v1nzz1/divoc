import { describe, it, expect } from 'vitest'
import { isValidTransition, assertValidTransition, VALID_TRANSITIONS } from './reservation-transitions'
import type { ReservationStatus } from '@divoc/shared-types'

describe('VALID_TRANSITIONS coverage', () => {
  it('covers all ReservationStatus keys', () => {
    const statuses: ReservationStatus[] = [
      'pending', 'confirmed', 'assigned', 'in_progress', 'completed', 'cancelled', 'no_show',
    ]
    for (const s of statuses) {
      expect(VALID_TRANSITIONS).toHaveProperty(s)
    }
  })
})

describe('isValidTransition', () => {
  it('allows pending → confirmed', () => {
    expect(isValidTransition('pending', 'confirmed')).toBe(true)
  })
  it('allows pending → cancelled', () => {
    expect(isValidTransition('pending', 'cancelled')).toBe(true)
  })
  it('allows confirmed → assigned', () => {
    expect(isValidTransition('confirmed', 'assigned')).toBe(true)
  })
  it('allows assigned → in_progress', () => {
    expect(isValidTransition('assigned', 'in_progress')).toBe(true)
  })
  it('allows in_progress → completed', () => {
    expect(isValidTransition('in_progress', 'completed')).toBe(true)
  })
  it('allows in_progress → no_show', () => {
    expect(isValidTransition('in_progress', 'no_show')).toBe(true)
  })
  it('allows in_progress → cancelled', () => {
    expect(isValidTransition('in_progress', 'cancelled')).toBe(true)
  })

  it('rejects completed → pending (terminal state)', () => {
    expect(isValidTransition('completed', 'pending')).toBe(false)
  })
  it('rejects completed → any (terminal state)', () => {
    const targets: ReservationStatus[] = ['pending', 'confirmed', 'assigned', 'in_progress', 'cancelled', 'no_show']
    for (const t of targets) {
      expect(isValidTransition('completed', t)).toBe(false)
    }
  })
  it('rejects cancelled → any (terminal state)', () => {
    const targets: ReservationStatus[] = ['pending', 'confirmed', 'assigned', 'in_progress', 'completed', 'no_show']
    for (const t of targets) {
      expect(isValidTransition('cancelled', t)).toBe(false)
    }
  })
  it('rejects backwards transition (assigned → pending)', () => {
    expect(isValidTransition('assigned', 'pending')).toBe(false)
  })
  it('rejects skipping states (pending → in_progress)', () => {
    expect(isValidTransition('pending', 'in_progress')).toBe(false)
  })
})

describe('assertValidTransition', () => {
  it('does not throw on valid transition', () => {
    expect(() => assertValidTransition('pending', 'confirmed')).not.toThrow()
  })
  it('throws 422 on invalid transition', () => {
    try {
      assertValidTransition('completed', 'pending')
      expect.fail('should have thrown')
    } catch (err) {
      expect((err as { statusCode: number }).statusCode).toBe(422)
      expect((err as Error).message).toContain('completed')
      expect((err as Error).message).toContain('pending')
    }
  })
})
