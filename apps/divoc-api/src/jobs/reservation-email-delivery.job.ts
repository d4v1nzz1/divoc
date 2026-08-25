import cron from 'node-cron'
import { processPendingReservationEmails } from '../services/reservation-email-deliveries.service'
import { processPendingReservationRequestEmails } from '../services/reservation-request-email-deliveries.service'

export function startReservationEmailDeliveryJob(): void {
  cron.schedule('* * * * *', () => {
    void Promise.all([
      processPendingReservationEmails(),
      processPendingReservationRequestEmails(),
    ]).catch(error => {
      const message = error instanceof Error ? error.message : 'Unknown worker error'
      console.error('[reservation-email-delivery.job] processing failed', message.slice(0, 1_000))
    })
  })
}
