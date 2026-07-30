import 'dotenv/config'
import { buildApp } from './app'
import { initSocketServer } from './realtime/socket'
import { startWaitingTimeJob } from './jobs/waiting-time.job'

async function start() {
  const app = await buildApp()

  try {
    const port = Number(process.env.PORT ?? 3000)
    const host = process.env.HOST ?? '0.0.0.0'
    await app.listen({ port, host })
    initSocketServer(app.server)
    app.log.info('Socket.io listening on /ops, /driver and /passenger')
    startWaitingTimeJob()
    app.log.info('Waiting Time cron job started')
  } catch (err) {
    app.log.error(err)
    process.exit(1)
  }
}

start()
