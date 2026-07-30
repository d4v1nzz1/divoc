/**
 * One-off script: creates client-portal login accounts for the real client
 * roster (imported in import-tariffs-and-clients.ts). Email = lowercase
 * commercial name (no spaces/accents) + @correo.com; password = a short
 * placeholder (4-letter acronym, or the commercial name itself if it's
 * already <=4 letters) + 1234. These are meant to be handed to each client
 * as a first-login credential, not a permanent password.
 *
 * Idempotent: upserts by email keyed off the client RFC, so re-running just
 * refreshes the password hash/link instead of duplicating users.
 *
 * Run: npx dotenv -e ../../.env -- tsx create-client-portal-users.ts
 */
import { PrismaClient, UserRole } from '@prisma/client'
import * as argon2 from 'argon2'

const prisma = new PrismaClient()

interface ClientAccount {
  rfc: string
  email: string
  password: string
}

const ACCOUNTS: ClientAccount[] = [
  { rfc: 'PEN000007MX0', email: 'align@correo.com', password: 'ALGN1234' },
  { rfc: 'PEN000001MX0', email: 'alquimavi@correo.com', password: 'ALQM1234' },
  { rfc: 'PEN000032MX0', email: 'amamex@correo.com', password: 'AMMX1234' },
  { rfc: 'PEN000020MX0', email: 'ambu@correo.com', password: 'AMBU1234' },
  { rfc: 'PEN000010MX0', email: 'bd@correo.com', password: 'BD1234' },
  { rfc: 'PEN000011MX0', email: 'brp@correo.com', password: 'BRP1234' },
  { rfc: 'GUFD610414XZ2', email: 'caminohaciaelsenorsadecv@correo.com', password: 'CHES1234' },
  { rfc: 'PEN000015MX0', email: 'cardinalhealth@correo.com', password: 'CAHE1234' },
  { rfc: 'PEN000012MX0', email: 'coficab@correo.com', password: 'CFCB1234' },
  { rfc: 'PEN000021MX0', email: 'coopercxc@correo.com', password: 'COCX1234' },
  { rfc: 'PEN000018MX0', email: 'cooperstandardpd@correo.com', password: 'COST1234' },
  { rfc: 'PEN000035MX0', email: 'cumminsdptomedico@correo.com', password: 'CDMU1234' },
  { rfc: 'PEN000030MX0', email: 'cummins@correo.com', password: 'CMMN1234' },
  { rfc: 'PEN000033MX0', email: 'davlyngroup@correo.com', password: 'DAGR1234' },
  { rfc: 'PEN000005MX0', email: 'desma@correo.com', password: 'DSME1234' },
  { rfc: 'PEN000023MX0', email: 'eaton@correo.com', password: 'ETNA1234' },
  { rfc: 'PEN000004MX0', email: 'flex@correo.com', password: 'FLEX1234' },
  { rfc: 'PEN000026MX0', email: 'gevernova@correo.com', password: 'GEVE1234' },
  { rfc: 'PEN000013MX0', email: 'hamptoninn@correo.com', password: 'HAIN1234' },
  { rfc: 'PEN000022MX0', email: 'honeywell@correo.com', password: 'HNWL1234' },
  { rfc: 'PEN000019MX0', email: 'ingetex@correo.com', password: 'INGT1234' },
  { rfc: 'PEN000029MX0', email: 'integer@correo.com', password: 'INTG1234' },
  { rfc: 'GIN920315AB3', email: 'dezz@correo.com', password: 'DEZZ1234' },
  { rfc: 'PEN000002MX0', email: 'jvp@correo.com', password: 'JVP1234' },
  { rfc: 'PEN000008MX0', email: 'mgs@correo.com', password: 'MGS1234' },
  { rfc: 'PEN000024MX0', email: 'monsterdigital@correo.com', password: 'MODI1234' },
  { rfc: 'PEN000006MX0', email: 'nnmobilesolutions@correo.com', password: 'NMSN1234' },
  { rfc: 'PEN000009MX0', email: 'novamex@correo.com', password: 'NVMX1234' },
  { rfc: 'PEN000016MX0', email: 'sage@correo.com', password: 'SAGE1234' },
  { rfc: 'PEN000028MX0', email: 'sanmina@correo.com', password: 'SNMN1234' },
  { rfc: 'PEN000036MX0', email: 'schneiderelectric@correo.com', password: 'SCEL1234' },
  { rfc: 'PEN000017MX0', email: 'seisa@correo.com', password: 'SSEI1234' },
  { rfc: 'PEN000014MX0', email: 'shure@correo.com', password: 'SHRU1234' },
  { rfc: 'PEN000003MX0', email: 'tyco@correo.com', password: 'TYCO1234' },
  { rfc: 'PEN000031MX0', email: 'variosystems@correo.com', password: 'VRSY1234' },
  { rfc: 'PEN000025MX0', email: 'versigent@correo.com', password: 'VRSG1234' },
  { rfc: 'PEN000027MX0', email: 'wistron@correo.com', password: 'WSTR1234' },
  { rfc: 'PEN000034MX0', email: 'wiwynn@correo.com', password: 'WWYN1234' },
]

async function main() {
  console.log('Creating client-portal accounts...')
  for (const acc of ACCOUNTS) {
    const client = await prisma.client.findUnique({
      where: { rfc: acc.rfc },
      select: { id: true, commercialName: true, name: true },
    })
    if (!client) {
      console.log(`  ! RFC ${acc.rfc} no encontrado, se omite`)
      continue
    }
    const passwordHash = await argon2.hash(acc.password)
    const name = client.commercialName ?? client.name
    await prisma.user.upsert({
      where: { email: acc.email },
      update: { passwordHash, name, role: UserRole.client, active: true, clientId: client.id },
      create: { email: acc.email, passwordHash, name, role: UserRole.client, active: true, clientId: client.id },
    })
    console.log(`  + ${acc.email} -> ${name}`)
  }
  console.log('Done.')
}

main()
  .catch(e => { console.error('CREATE FAILED:', e); process.exit(1) })
  .finally(() => prisma.$disconnect())
