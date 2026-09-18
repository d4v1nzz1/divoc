import crypto from 'crypto'
import * as argon2 from 'argon2'
import { prisma, Prisma } from '@divoc/db'
import type { AuditAction } from '@divoc/db'
import type { AuthUserDto, JwtPayload } from '@divoc/shared-types'

const REFRESH_TOKEN_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex')
}

function generateRefreshToken(): string {
  return crypto.randomBytes(48).toString('base64url')
}

async function writeAuditLog(
  action: AuditAction,
  userId: string | null,
  ip: string | null,
  meta?: Prisma.InputJsonValue,
): Promise<void> {
  await prisma.auditLog.create({
    data: {
      action,
      resource: 'auth',
      userId: userId ?? undefined,
      ip: ip ?? undefined,
      payload: meta,
    },
  })
}

export type LoginResult = {
  jwtPayload: JwtPayload
  rawRefreshToken: string
  user: AuthUserDto
}

export async function login(
  email: string,
  password: string,
  ip: string | null,
  userAgent: string | null,
): Promise<LoginResult> {
  const user = await prisma.user.findUnique({ where: { email } })

  if (!user) {
    await writeAuditLog('LOGIN_FAILED', null, ip, { email, reason: 'user_not_found' } satisfies Prisma.InputJsonObject)
    throw new LoginError()
  }

  const valid = await argon2.verify(user.passwordHash, password)
  if (!valid) {
    await writeAuditLog('LOGIN_FAILED', user.id, ip, { reason: 'invalid_password' } satisfies Prisma.InputJsonObject)
    throw new LoginError()
  }

  if (!user.active) {
    throw Object.assign(new Error('Account disabled'), { statusCode: 403 })
  }

  // Clean up expired tokens for this user to keep the table lean
  await prisma.refreshToken.deleteMany({
    where: { userId: user.id, expiresAt: { lt: new Date() } },
  })

  const rawToken = generateRefreshToken()
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_EXPIRY_MS)

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(rawToken),
      expiresAt,
      ip: ip ?? undefined,
      userAgent: userAgent ?? undefined,
    },
  })

  await prisma.user.update({
    where: { id: user.id },
    data: { lastLogin: new Date() },
  })

  await writeAuditLog('LOGIN', user.id, ip)

  return {
    jwtPayload: { sub: user.id, email: user.email, role: user.role },
    rawRefreshToken: rawToken,
    user: { id: user.id, email: user.email, name: user.name, role: user.role },
  }
}

export type RefreshResult = {
  jwtPayload: JwtPayload
  rawRefreshToken: string
}

export async function refresh(rawToken: string): Promise<RefreshResult> {
  const hash = hashToken(rawToken)
  const stored = await prisma.refreshToken.findUnique({ where: { tokenHash: hash } })

  if (!stored || stored.revoked || stored.expiresAt < new Date()) {
    throw Object.assign(new Error('Invalid refresh token'), { statusCode: 401 })
  }

  const user = await prisma.user.findUnique({ where: { id: stored.userId } })
  if (!user || !user.active) {
    throw Object.assign(new Error('Invalid refresh token'), { statusCode: 401 })
  }

  const newRawToken = generateRefreshToken()
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_EXPIRY_MS)

  await prisma.$transaction([
    prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revoked: true, revokedAt: new Date() },
    }),
    prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(newRawToken),
        expiresAt,
        ip: stored.ip,
        userAgent: stored.userAgent,
      },
    }),
  ])

  return {
    jwtPayload: { sub: user.id, email: user.email, role: user.role },
    rawRefreshToken: newRawToken,
  }
}

export async function logout(rawToken: string, userId: string, ip: string | null): Promise<void> {
  const hash = hashToken(rawToken)

  await prisma.refreshToken.updateMany({
    where: { tokenHash: hash, revoked: false },
    data: { revoked: true, revokedAt: new Date() },
  })

  await writeAuditLog('LOGOUT', userId, ip)
}

export async function getMe(userId: string): Promise<AuthUserDto> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, name: true, role: true, active: true, profilePhoto: true },
  })

  if (!user || !user.active) {
    throw Object.assign(new Error('User not found'), { statusCode: 401 })
  }

  return { id: user.id, email: user.email, name: user.name, role: user.role, profilePhoto: user.profilePhoto }
}

export class LoginError extends Error {
  statusCode = 401
  constructor() {
    super('Invalid credentials')
  }
}
