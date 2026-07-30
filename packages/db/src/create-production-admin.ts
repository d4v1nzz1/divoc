import * as argon2 from 'argon2'
import { prisma } from './index'

function required(name: 'ADMIN_EMAIL' | 'ADMIN_NAME' | 'ADMIN_PASSWORD'): string {
  const value = process.env[name]?.trim()
  if (!value) throw new Error(`${name} is required`)
  return value
}

async function main(): Promise<void> {
  if (process.env.NODE_ENV !== 'production') {
    throw new Error('Refusing to create a production administrator unless NODE_ENV=production')
  }

  const email = required('ADMIN_EMAIL').toLowerCase()
  const name = required('ADMIN_NAME')
  const password = required('ADMIN_PASSWORD')

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('ADMIN_EMAIL must be a valid email address')
  }
  if (name.length < 3 || name.length > 120) {
    throw new Error('ADMIN_NAME must contain between 3 and 120 characters')
  }
  if (password.length < 16) {
    throw new Error('ADMIN_PASSWORD must contain at least 16 characters')
  }

  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } })
  if (existing) {
    throw new Error(`A user with email ${email} already exists; no changes were made`)
  }

  const passwordHash = await argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 65_536,
    timeCost: 3,
    parallelism: 4,
  })

  const user = await prisma.user.create({
    data: {
      email,
      name,
      passwordHash,
      role: 'admin',
      active: true,
    },
    select: { id: true, email: true, name: true, role: true },
  })

  console.log(`Created production administrator ${user.email} (${user.id})`)
}

main()
  .catch(error => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
