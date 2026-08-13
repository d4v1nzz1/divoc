import crypto from 'crypto'
import type { LocationCountryCode } from '@divoc/shared-types'

interface GeocodingClaims {
  version: 1
  placeId: string
  id: string
  label: string
  lat: number
  lon: number
  countryCode: LocationCountryCode
  issuedAt: number
  expiresAt: number
}

export interface GeocodingSelectionInput {
  label: string
  lat?: number | null
  lng?: number | null
  placeId?: string | null
  countryCode?: LocationCountryCode | null
  verificationToken?: string | null
}

function isClaims(value: unknown): value is GeocodingClaims {
  if (!value || typeof value !== 'object') return false
  const claims = value as Record<string, unknown>
  return claims.version === 1
    && typeof claims.placeId === 'string'
    && claims.placeId.length > 0
    && claims.id === claims.placeId
    && typeof claims.label === 'string'
    && typeof claims.lat === 'number'
    && Number.isFinite(claims.lat)
    && typeof claims.lon === 'number'
    && Number.isFinite(claims.lon)
    && (claims.countryCode === 'MX' || claims.countryCode === 'US')
    && Number.isInteger(claims.issuedAt)
    && Number.isInteger(claims.expiresAt)
}

export function verifyGeocodingSelection(
  input: GeocodingSelectionInput,
): { placeId: string; countryCode: LocationCountryCode } | null {
  const secret = process.env.GEOCODING_VERIFICATION_SECRET ?? process.env.JWT_SECRET
  if (!secret || !input.verificationToken || input.verificationToken.length > 4096) return null
  const parts = input.verificationToken.split('.')
  if (parts.length !== 2) return null
  const [encodedClaims, encodedSignature] = parts
  if (!encodedClaims || !encodedSignature) return null

  let claims: unknown
  let suppliedSignature: Buffer
  try {
    claims = JSON.parse(Buffer.from(encodedClaims, 'base64url').toString('utf8'))
    suppliedSignature = Buffer.from(encodedSignature, 'base64url')
  } catch {
    return null
  }
  const expectedSignature = crypto.createHmac('sha256', secret).update(encodedClaims).digest()
  if (suppliedSignature.length !== expectedSignature.length
    || !crypto.timingSafeEqual(suppliedSignature, expectedSignature)
    || !isClaims(claims)) return null

  const now = Math.floor(Date.now() / 1000)
  if (claims.expiresAt <= now || claims.issuedAt > now + 60 || claims.expiresAt <= claims.issuedAt) return null

  if (input.lat == null || input.lng == null || !input.placeId || !input.countryCode) return null
  if (claims.label !== input.label
    || claims.lat !== input.lat
    || claims.lon !== input.lng
    || claims.placeId !== input.placeId
    || claims.countryCode !== input.countryCode) return null
  return { placeId: claims.placeId, countryCode: claims.countryCode }
}
