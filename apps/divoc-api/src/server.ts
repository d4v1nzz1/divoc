import 'dotenv/config'
import { buildApp } from './app'
import { initSocketServer } from './realtime/socket'

async function start() {
  const app = await buildApp()

  try {
    const port = Number(process.env.PORT ?? 3000)
    const host = process.env.HOST ?? '0.0.0.0'
    await app.listen({ port, host })
    initSocketServer(app.server)
    app.log.info('Socket.io listening on /ops, /driver and /passenger')
  } catch (err) {
    app.log.error(err)
    process.exit(1)
  }
}

start()
