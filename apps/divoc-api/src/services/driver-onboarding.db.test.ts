import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@divoc/db'
import { completeDriver, getDriver, updateDriver } from './drivers.service'
import { createInternalUser, deleteInternalUser, updateInternalUser } from './internal-users.service'
import { getMyProfile, getMyTrips } from './driver-portal.service'
import { login } from './auth.service'

const describeDatabase = process.env.RUN_DB_INTEGRATION === '1' ? describe : describe.skip
const marker = `onboard-${randomUUID().slice(0, 12)}`
let actorId: string
let sequence = 0
const password = 'test-onboarding-2026'

async function pending() {
  const label = `${marker}-${++sequence}`
  return createInternalUser({ name: label, email: `${label}@${marker}.example.test`, role: 'driver', password,
    profilePhoto: 'data:image/jpeg;base64,/9j/2Q==' }, actorId, null)
}

describeDatabase('Talento → Choferes against PostgreSQL', () => {
  beforeAll(async () => {
    const url = new URL(process.env.DATABASE_URL ?? '')
    if (!['localhost', '127.0.0.1'].includes(url.hostname) || !url.pathname.includes('test')) {
      throw new Error('Dedicated local test database required')
    }
    const actor = await prisma.user.create({ data: { name: marker, email: `admin@${marker}.example.test`, role: 'admin', passwordHash: 'unused' } })
    actorId = actor.id
  })

  afterAll(async () => {
    if (!actorId) return
    const users = await prisma.user.findMany({ where: { email: { endsWith: `@${marker}.example.test` } }, select: { id: true } })
    const files = await prisma.driver.findMany({ where: { license: { startsWith: marker.toUpperCase() } }, select: { id: true } })
    const ids = [...users, ...files].map(row => row.id)
    await prisma.auditLog.deleteMany({ where: { OR: [{ userId: { in: ids } }, { resourceId: { in: ids } }] } })
    await prisma.user.deleteMany({ where: { id: { in: users.map(row => row.id) } } })
    await prisma.driver.deleteMany({ where: { id: { in: files.map(row => row.id) } } })
    await prisma.$disconnect()
  })

  it('creates access first, logs in pending, completes the file and preserves account and photo', async () => {
    const user = await pending()
    expect(user.driverId).toBeNull()
    expect((await login(user.email, password, null, null)).user.id).toBe(user.id)
    expect(await getMyProfile(user.id)).toBeNull()
    expect(await getMyTrips(user.id)).toEqual([])
    const file = await completeDriver(user.id, { license: `${marker}-first`, modality: 'salary' }, actorId, null)
    expect(file).toMatchObject({ name: user.name, email: user.email, profilePhoto: user.profilePhoto, status: 'available' })
    expect(await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).toMatchObject({ driverId: file.id, email: user.email })
    expect((await getMyProfile(user.id))?.id).toBe(file.id)
    await expect(completeDriver(user.id, { license: `${marker}-retry`, modality: 'salary' }, actorId, null)).rejects.toMatchObject({ statusCode: 409 })
    expect(await prisma.driver.count({ where: { license: `${marker}-retry`.toUpperCase() } })).toBe(0)
  })

  it('commits one file and link under simultaneous completion requests', async () => {
    const user = await pending()
    const results = await Promise.allSettled(['race-a', 'race-b'].map(suffix =>
      completeDriver(user.id, { license: `${marker}-${suffix}`, modality: 'commission' }, actorId, null)))
    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1)
    const failed = results.find(result => result.status === 'rejected') as PromiseRejectedResult
    expect(failed.reason.statusCode).toBe(409)
    expect(await prisma.driver.count({ where: { license: { startsWith: `${marker}-race`.toUpperCase() } } })).toBe(1)
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).driverId).toBeTruthy()
  })

  it('rolls back both the new file and link if the audit write fails', async () => {
    const user = await pending()
    const license = `${marker}-rollback`.toUpperCase()
    await expect(completeDriver(user.id, { license, modality: 'salary' }, randomUUID(), null)).rejects.toThrow()
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).driverId).toBeNull()
    expect(await prisma.driver.count({ where: { license } })).toBe(0)
  })

  it('rejects duplicate email, license and a second link without changing existing records', async () => {
    const user = await pending()
    const other = await pending()
    await expect(createInternalUser({ name: user.name, email: user.email.toUpperCase(), role: 'driver', password }, actorId, null)).rejects.toMatchObject({ statusCode: 409 })
    const legacy = await prisma.driver.create({ data: { name: 'Legacy', license: `${marker}-legacy`.toUpperCase(), modality: 'mixed', profilePhoto: 'legacy-photo' } })
    await expect(completeDriver(user.id, { license: legacy.license.toLowerCase(), modality: 'salary' }, actorId, null)).rejects.toThrow('licencia')
    await updateInternalUser(user.id, { driverId: legacy.id }, actorId, null)
    await expect(updateInternalUser(other.id, { driverId: legacy.id }, actorId, null)).rejects.toThrow('cuenta asignada')
    expect((await prisma.user.findUniqueOrThrow({ where: { id: other.id } })).driverId).toBeNull()
    expect(await getDriver(legacy.id)).toMatchObject({ name: user.name, email: user.email, profilePhoto: user.profilePhoto })
  })

  it('keeps identity in Talento and preserves the file after role changes and deletion', async () => {
    const user = await pending()
    const file = await completeDriver(user.id, { license: `${marker}-lifecycle`, modality: 'salary' }, actorId, null)
    await updateInternalUser(user.id, { name: 'Nombre actualizado', email: `renamed@${marker}.example.test` }, actorId, null)
    expect(await getDriver(file.id)).toMatchObject({ name: 'Nombre actualizado', email: `renamed@${marker}.example.test` })
    await expect(updateDriver(file.id, { name: 'Cambio no permitido' }, actorId, null)).rejects.toMatchObject({ statusCode: 409 })
    await updateDriver(file.id, { phone: '6561234567' }, actorId, null)
    await updateInternalUser(user.id, { role: 'ops' }, actorId, null)
    expect(await getDriver(file.id)).toMatchObject({ phone: '6561234567', profilePhoto: user.profilePhoto })
    await updateInternalUser(user.id, { role: 'driver' }, actorId, null)
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).driverId).toBeNull()
    await updateInternalUser(user.id, { driverId: file.id }, actorId, null)
    await deleteInternalUser(user.id, `renamed@${marker}.example.test`, actorId, null)
    expect(await getDriver(file.id)).toMatchObject({ phone: '6561234567', profilePhoto: user.profilePhoto })
  })

  it('completes an inactive account without reactivating its access', async () => {
    const user = await pending()
    await updateInternalUser(user.id, { active: false }, actorId, null)
    await completeDriver(user.id, { license: `${marker}-inactive`, modality: 'salary' }, actorId, null)
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).active).toBe(false)
    await expect(login(user.email, password, null, null)).rejects.toMatchObject({ statusCode: 403 })
  })
})
