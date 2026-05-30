import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  console.log('Seed: waiting for data from client...')
  // TODO: populate service_catalog, initial admin user, and reference data
  // once received from Janeth (see open questions in context/progress-tracker.md)
  console.log('Seed: nothing to seed yet.')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
