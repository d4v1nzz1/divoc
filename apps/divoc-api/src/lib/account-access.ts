import { prisma } from '@divoc/db'

/** A signed access token must still belong to a current, active account. */
export async function hasCurrentAccountAccess(payload: { sub?: string; role?: string }): Promise<boolean> {
  if (!payload.sub || !payload.role) return false
  const user = await prisma.user.findUnique({
    where: { id: payload.sub }, select: { active: true, role: true },
  })
  return Boolean(user?.active && user.role === payload.role)
}
