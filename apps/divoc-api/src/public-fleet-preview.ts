// Read-only local preview alongside the existing API container. No background jobs.
import Fastify from 'fastify'
import { prisma } from '@divoc/db'
import { publicFleetRoutes } from './routes/public-fleet'

async function main() {
  const app = Fastify()
  await app.register(publicFleetRoutes)
  await app.listen({ port: Number(process.env.FLEET_PREVIEW_PORT ?? 3104), host: '127.0.0.1' })
  console.log('Public fleet preview ready')
  const close = async () => { await app.close(); await prisma.$disconnect(); process.exit(0) }
  process.once('SIGINT', close)
  process.once('SIGTERM', close)
}

main().catch(async error => {
  console.error(error.message)
  await prisma.$disconnect()
  process.exitCode = 1
})
