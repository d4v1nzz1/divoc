import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock Prisma and argon2 before importing the service
vi.mock('@divoc/db', () => ({
  prisma: {
    user: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    refreshToken: {
      deleteMany: vi.fn(),
      create: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    auditLog: {
      create: vi.fn(),
    },
  },
  Prisma: {
    InputJsonObject: {},
  },
}))

vi.mock('argon2', () => ({
  verify: vi.fn(),
  hash: vi.fn(),
}))

import { prisma } from '@divoc/db'
import * as argon2 from 'argon2'
import { login, LoginError, getMe } from './auth.service'

const mockUser = {
  id: 'user-uuid-1',
  email: 'admin@divoc.mx',
  name: 'Admin DIVOC',
  role: 'admin' as const,
  active: true,
  passwordHash: '$argon2id$v=19$mock-hash',
  lastLogin: null,
  clientId: null,
  driverId: null,
  profilePhoto: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  refreshTokens: [],
  auditLogs: [],
  createdReservations: [],
  recordedPayments: [],
}

describe('auth.service — login integration', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(prisma.refreshToken.deleteMany).mockResolvedValue({ count: 0 })
    vi.mocked(prisma.refreshToken.create).mockResolvedValue({} as never)
    vi.mocked(prisma.user.update).mockResolvedValue(mockUser)
    vi.mocked(prisma.auditLog.create).mockResolvedValue({} as never)
  })

  it('throws LoginError when user is not found', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(null)
    await expect(login('noexiste@divoc.mx', 'cualquier', null, null))
      .rejects.toBeInstanceOf(LoginError)
  })

  it('throws LoginError when password is incorrect', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(mockUser)
    vi.mocked(argon2.verify).mockResolvedValue(false)
    await expect(login(mockUser.email, 'incorrecta', null, null))
      .rejects.toBeInstanceOf(LoginError)
  })

  it('throws 403 when account is disabled', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ ...mockUser, active: false })
    vi.mocked(argon2.verify).mockResolvedValue(true)
    await expect(login(mockUser.email, 'correcta', null, null))
      .rejects.toMatchObject({ statusCode: 403 })
  })

  it('returns JWT payload and user on valid credentials', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(mockUser)
    vi.mocked(argon2.verify).mockResolvedValue(true)

    const result = await login(mockUser.email, 'correcta', '127.0.0.1', 'test-agent')

    expect(result.jwtPayload.sub).toBe(mockUser.id)
    expect(result.jwtPayload.email).toBe(mockUser.email)
    expect(result.jwtPayload.role).toBe(mockUser.role)
    expect(result.user.email).toBe(mockUser.email)
    expect(result.rawRefreshToken).toBeTypeOf('string')
    expect(result.rawRefreshToken.length).toBeGreaterThan(10)
  })

  it('allows an active driver to log in before completing their file', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ ...mockUser, role: 'driver', driverId: null } as never)
    vi.mocked(argon2.verify).mockResolvedValue(true)
    const result = await login(mockUser.email, 'correcta', null, null)
    expect(result.user.role).toBe('driver')
    expect(result.rawRefreshToken).toBeTruthy()
  })

  it('creates an audit log on successful login', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(mockUser)
    vi.mocked(argon2.verify).mockResolvedValue(true)

    await login(mockUser.email, 'correcta', '127.0.0.1', null)

    const auditCalls = vi.mocked(prisma.auditLog.create).mock.calls
    const loginLog = auditCalls.find(c => (c[0] as { data: { action: string } }).data.action === 'LOGIN')
    expect(loginLog).toBeDefined()
  })

  it('creates a LOGIN_FAILED audit log on wrong password', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(mockUser)
    vi.mocked(argon2.verify).mockResolvedValue(false)

    await login(mockUser.email, 'incorrecta', '127.0.0.1', null).catch(() => {})

    const auditCalls = vi.mocked(prisma.auditLog.create).mock.calls
    const failLog = auditCalls.find(c => (c[0] as { data: { action: string } }).data.action === 'LOGIN_FAILED')
    expect(failLog).toBeDefined()
  })

  it.each(['admin', 'ops', 'coordinador'] as const)('returns the signed-in %s Talento photo without account secrets', async role => {
    const profilePhoto = 'data:image/jpeg;base64,/9j/2Q=='
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ ...mockUser, role, profilePhoto })
    expect(await getMe(mockUser.id)).toEqual({ id: mockUser.id, email: mockUser.email, name: mockUser.name, role, profilePhoto })
    expect(prisma.user.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { id: mockUser.id }, select: expect.objectContaining({ profilePhoto: true }) }))
  })

  it('returns null after a profile photo is removed', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(mockUser)
    expect((await getMe(mockUser.id)).profilePhoto).toBeNull()
  })
})
