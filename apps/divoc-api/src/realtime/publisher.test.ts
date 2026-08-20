import { afterEach, describe, expect, it, vi } from 'vitest'
import { configureRealtimePublisher, publishRealtimeChange } from './publisher'

afterEach(() => configureRealtimePublisher({ publish: () => undefined }))

describe('realtime publisher', () => {
  it('publishes a minimal typed event and deduplicates topics', () => {
    const publish = vi.fn()
    configureRealtimePublisher({ publish })
    const updatedAt = new Date('2026-08-19T18:00:00.000Z')

    const event = publishRealtimeChange({
      entity: 'reservation',
      entityId: 'reservation-id',
      operation: 'updated',
      topics: ['reservations', 'dashboard', 'reservations'],
      updatedAt,
      audience: { ops: true, clientIds: ['client-id'] },
    })

    expect(event).toMatchObject({
      entity: 'reservation',
      entityId: 'reservation-id',
      operation: 'updated',
      topics: ['reservations', 'dashboard'],
      updatedAt: updatedAt.toISOString(),
    })
    expect(event.eventId).toMatch(/^[0-9a-f-]{36}$/)
    expect(publish).toHaveBeenCalledWith(event, { ops: true, clientIds: ['client-id'] })
  })
})
