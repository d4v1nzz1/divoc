import { createHmac } from 'crypto'
import type { JwtPayload } from '@divoc/shared-types'

function b64urlDecode(s: string): string {
  return Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')
}

export function verifyAccessToken(token: string, secret: string): JwtPayload {
  const parts = token.split('.')
  if (parts.length !== 3) throw new Error('Malformed token')

  const [h, p, sig] = parts as [string, string, string]
  const expected = createHmac('sha256', secret)
    .update(`${h}.${p}`)
    .digest('base64url')

  if (sig !== expected) throw new Error('Invalid signature')

  const payload = JSON.parse(b64urlDecode(p)) as JwtPayload & { exp?: number }

  if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) {
    throw new Error('Token expired')
  }

  return payload
}
