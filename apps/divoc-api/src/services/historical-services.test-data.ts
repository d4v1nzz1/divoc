import { randomUUID } from 'node:crypto'
import type { HistoricalServicePayload } from '@divoc/shared-types'

export function historicalPayload(): HistoricalServicePayload {
  return {
    idempotencyKey: randomUUID(), reason: 'Servicio omitido en captura original', clientId: randomUUID(),
    passengers: [{ key: 'p1', name: 'Pasajero uno' }, { key: 'p2', name: 'Pasajero dos' }],
    segments: [{ pickup: 'Origen histórico', dropoff: 'Destino histórico',
      scheduledAt: '2025-08-31T23:00:00.000Z', startedAt: '2025-08-31T23:00:00.000Z', completedAt: '2025-09-01T12:00:00.000Z',
      driverId: randomUUID(), vehicleId: randomUUID(), passengerKeys: ['p1', 'p2'], category: 'local', paymentType: 'cxc',
      fare: 100, tip: 0, vatRate: 'standard_16', servicePercent: 0, nightPercent: 0,
      dueAt: '2025-09-15T18:00:00.000Z', payments: [],
    }],
  }
}
