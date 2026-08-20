import 'dotenv/config'
import { buildApp } from './app'
import { initSocketServer } from './realtime/socket'
import { startWaitingTimeJob } from './jobs/waiting-time.job'
import { startTripLocationRetentionJob } from './jobs/trip-location-retention.job'

async function start() {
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
  } catch (err) {
    app.log.error(err)
    process.exit(1)
  }
}

start()
