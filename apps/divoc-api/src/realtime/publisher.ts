import { randomUUID } from 'node:crypto'
import type {
  RealtimeChangeEvent,
  RealtimeEntity,
  RealtimeOperation,
  RealtimeTopic,
} from '@divoc/shared-types'

export type RealtimeAudience = {
  ops?: boolean
  clientIds?: string[]
  driverUserIds?: string[]
  reservationIds?: string[]
}

export type PublishRealtimeChangeInput = {
  entity: RealtimeEntity
  entityId: string
  operation: RealtimeOperation
  topics: RealtimeTopic[]
  updatedAt?: Date | string | null
  audience: RealtimeAudience
}

/** Adapter boundary kept intentionally transport-agnostic for a future Redis adapter. */
export interface RealtimePublisher {
  publish(event: RealtimeChangeEvent, audience: RealtimeAudience): void
}

const noopPublisher: RealtimePublisher = { publish: () => undefined }
let publisher: RealtimePublisher = noopPublisher

export function configureRealtimePublisher(next: RealtimePublisher): void {
  publisher = next
}

export function publishRealtimeChange(input: PublishRealtimeChangeInput): RealtimeChangeEvent {
  const event: RealtimeChangeEvent = {
    eventId: randomUUID(),
    entity: input.entity,
    entityId: input.entityId,
    operation: input.operation,
    topics: [...new Set(input.topics)],
    occurredAt: new Date().toISOString(),
    ...(input.updatedAt
      ? { updatedAt: typeof input.updatedAt === 'string' ? input.updatedAt : input.updatedAt.toISOString() }
      : {}),
  }
  publisher.publish(event, input.audience)
  return event
}
