/**
 * One-off script: provisions driver-portal login accounts for staff drivers.
 * Email convention matches the existing roster: <phone>@drivers.cdivoc.mx.
 *
 * Passwords are never stored in this file — they are read from the environment
 * so the credential never reaches git history. Set DRIVER_PASSWORD (applies to
 * every account in ACCOUNTS) or DRIVER_PASSWORD_<phone> to override one.
 *
 * Idempotent: upserts by email, so re-running refreshes the name and password
 * hash instead of duplicating users. It never touches driverId — linking a user
 * to a Driver row is a separate, deliberate step (see link-driver-accounts).
 *
 * Run: npx dotenv -e ../../.env -- tsx create-driver-users.ts
 */
import { PrismaClient, UserRole, AuditAction, Prisma } from '@prisma/client'
import * as argon2 from 'argon2'

const prisma = new PrismaClient()

interface DriverAccount {
  phone: string
  name: string
}

const ACCOUNTS: DriverAccount[] = [
  { phone: '6571014988', name: 'Jonathan Saucedo' },
  { phone: '6571015305', name: 'Ilich Álvarez' },
  { phone: '6571014986', name: 'Isaac Rocha' },
]

// Same argon2id parameters as create-production-admin.ts, so every credential
// in the system is hashed at one consistent cost.
const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 65_536,
  timeCost: 3,
  parallelism: 4,
} as const

function passwordFor(phone: string): string {
  const value = (process.env[`DRIVER_PASSWORD_${phone}`] ?? process.env.DRIVER_PASSWORD)?.trim()
  if (!value) throw new Error(`No password provided for ${phone} (set DRIVER_PASSWORD)`)
  // loginSchema in @divoc/shared-types rejects anything shorter, so a shorter
  // password would produce an account nobody can ever log into.
  if (value.length < 8) throw new Error(`Password for ${phone} must contain at least 8 characters`)
  return value
}

async function main(): Promise<void> {
  const actorEmail = (process.env.ACTOR_EMAIL ?? 'admin@divoc.mx').toLowerCase()
  const actor = await prisma.user.findUnique({
    where: { email: actorEmail },
    select: { id: true, email: true, role: true },
  })
  if (!actor || actor.role !== UserRole.admin) {
    throw new Error(`ACTOR_EMAIL must resolve to an existing admin user; got ${actorEmail}`)
  }

  // Resolve every password before writing anything, so a missing one fails the
  // run instead of leaving the roster half-provisioned.
  const resolved = ACCOUNTS.map(account => ({ ...account, password: passwordFor(account.phone) }))

  console.log(`Provisioning ${resolved.length} driver accounts (actor: ${actor.email})...`)
  for (const account of resolved) {
    const email = `${account.phone}@drivers.cdivoc.mx`
    const passwordHash = await argon2.hash(account.password, ARGON2_OPTIONS)

    const existing = await prisma.user.findUnique({
      where: { email },
      select: { id: true, role: true, driverId: true },
    })
    if (existing && existing.role !== UserRole.driver) {
      throw new Error(`${email} already exists with role ${existing.role}; refusing to change it`)
    }

    const user = await prisma.user.upsert({
      where: { email },
      update: { passwordHash, name: account.name, active: true },
      create: {
        email,
        passwordHash,
        name: account.name,
        role: UserRole.driver,
        active: true,
      },
      select: { id: true, email: true, name: true, driverId: true },
    })

    // Audit trail is a contractual requirement for credential changes.
    await prisma.auditLog.create({
      data: {
        userId: actor.id,
        userEmail: actor.email,
        action: existing ? AuditAction.UPDATE : AuditAction.CREATE,
        resource: 'users',
        resourceId: user.id,
        payload: {
          email: user.email,
          name: user.name,
          role: UserRole.driver,
          reason: 'driver portal credential provisioning',
        } satisfies Prisma.InputJsonObject,
      },
    })

    const link = user.driverId ? `linked -> ${user.driverId}` : 'NOT linked to a Driver row'
    console.log(`  ${existing ? '~' : '+'} ${user.email} (${user.name}) — ${link}`)
  }
  console.log('Done.')
}

main()
  .catch(error => {
    console.error('PROVISIONING FAILED:', error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
