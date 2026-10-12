import { prisma } from '@divoc/db'

export const CLIENT_TUTORIAL_VERSION = 1
export const CLIENT_TUTORIAL_LAST_STEP = 6

export async function getClientTutorial(userId: string) {
  const progress = await prisma.clientTutorialProgress.findUnique({ where: { userId } })
  return progress ?? { version: CLIENT_TUTORIAL_VERSION, status: 'pending' as const, step: 0, revision: 0, presentedAt: null, completedAt: null }
}

export async function claimClientTutorial(userId: string) {
  // The user primary key makes the first presentation atomic across browsers.
  const created = await prisma.clientTutorialProgress.createMany({ data: [{ userId, version: CLIENT_TUTORIAL_VERSION }], skipDuplicates: true })
  return { claimed: created.count === 1, progress: await getClientTutorial(userId) }
}

export async function updateClientTutorial(userId: string, data: { action: 'start' | 'resume' | 'advance' | 'complete' | 'skip'; step: number; revision: number }) {
  const progress = await prisma.clientTutorialProgress.findUnique({ where: { userId } })
  if (!progress || progress.revision !== data.revision) throw Object.assign(new Error('El avance cambió. Actualice el tutorial para continuar.'), { statusCode: 409 })
  if (!Number.isInteger(data.step) || data.step < 0 || data.step > CLIENT_TUTORIAL_LAST_STEP
    || data.action === 'start' && data.step !== 1
    || data.action === 'resume' && (data.step !== progress.step || data.step < 1 || progress.status === 'completed')
    || data.action === 'complete' && (data.step !== CLIENT_TUTORIAL_LAST_STEP || progress.step !== CLIENT_TUTORIAL_LAST_STEP || progress.status !== 'in_progress')
    || data.action === 'advance' && (progress.status !== 'in_progress' || data.step < 1 || Math.abs(data.step - progress.step) > 1)) {
    throw Object.assign(new Error('Paso del tutorial inválido'), { statusCode: 400 })
  }
  const status = data.action === 'complete' ? 'completed' : data.action === 'skip' ? 'skipped' : 'in_progress'
  const changed = await prisma.clientTutorialProgress.updateMany({
    where: { userId, revision: data.revision },
    data: { status, step: data.step, version: CLIENT_TUTORIAL_VERSION, revision: { increment: 1 }, ...(status === 'completed' ? { completedAt: new Date() } : {}) },
  })
  if (changed.count !== 1) throw Object.assign(new Error('El avance cambió. Actualice el tutorial para continuar.'), { statusCode: 409 })
  return getClientTutorial(userId)
}
