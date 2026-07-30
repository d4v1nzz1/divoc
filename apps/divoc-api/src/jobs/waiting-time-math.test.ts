import { describe, expect, it } from 'vitest'
import { waitingTimeMarksDue, waitingTimeMarkThresholdMin } from '@divoc/shared-types'

describe('waitingTimeMarksDue', () => {
  it('is 0 before the first threshold', () => {
    expect(waitingTimeMarksDue(0)).toBe(0)
    expect(waitingTimeMarksDue(15)).toBe(0)
    expect(waitingTimeMarksDue(15.98)).toBe(0)
  })

  it('reaches mark 1 exactly at minute 16', () => {
    expect(waitingTimeMarksDue(16)).toBe(1)
    expect(waitingTimeMarksDue(59)).toBe(1)
  })

  it('reaches mark 2 exactly at minute 76 (16 + 60)', () => {
    expect(waitingTimeMarksDue(75.9)).toBe(1)
    expect(waitingTimeMarksDue(76)).toBe(2)
    expect(waitingTimeMarksDue(135)).toBe(2)
  })

  it('handles multi-hour catch-up after downtime', () => {
    // 16 + 3*60 = 196 min -> mark 4
    expect(waitingTimeMarksDue(250)).toBe(4)
  })
})

describe('waitingTimeMarkThresholdMin', () => {
  it('mark 1 crosses at minute 16', () => {
    expect(waitingTimeMarkThresholdMin(1)).toBe(16)
  })

  it('each subsequent mark adds 60 minutes', () => {
    expect(waitingTimeMarkThresholdMin(2)).toBe(76)
    expect(waitingTimeMarkThresholdMin(3)).toBe(136)
    expect(waitingTimeMarkThresholdMin(4)).toBe(196)
  })
})
