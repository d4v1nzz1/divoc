import 'dotenv/config'
import { buildApp } from './app'
import { initSocketServer } from './realtime/socket'
import { startWaitingTimeJob } from './jobs/waiting-time.job'
import { startTripLocationRetentionJob } from './jobs/trip-location-retention.job'
import { startReservationEmailDeliveryJob } from './jobs/reservation-email-delivery.job'
import {
  assertReservationEmailWorkerConfig,
  reservationEmailWorkerEnabled,
} from './services/microsoft-graph-email.service'
import { triggerReservationEmailProcessing } from './services/reservation-email-deliveries.service'
import { triggerReservationRequestEmailProcessing } from './services/reservation-request-email-deliveries.service'

async function start() {
  assertReservationEmailWorkerConfig()
  const app = await buildApp()

  try {
    const port = Number(process.env.PORT ?? 3000)
    const host = process.env.HOST ?? '0.0.0.0'
    await app.listen({ port, host })
    initSocketServer(app.server, app.log)
    app.log.info('Socket.io listening on /ops, /client, /driver and /passenger')
    startWaitingTimeJob()
    app.log.info('Waiting Time cron job started')
    startTripLocationRetentionJob()
    app.log.info('Trip location retention cron job started')
    if (reservationEmailWorkerEnabled()) {
      startReservationEmailDeliveryJob()
      triggerReservationEmailProcessing()
      triggerReservationRequestEmailProcessing()
      app.log.info('Reservation email delivery worker started')
    } else {
      app.log.warn('Reservation email delivery worker is disabled')
    }
  } catch (err) {
    app.log.error(err)
    process.exit(1)
  }
}

start()
