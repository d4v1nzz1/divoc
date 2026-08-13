import crypto from 'crypto'
import { afterEach, describe, expect, it } from 'vitest'
import { verifyGeocodingSelection } from './geocoding-verification.service'

const previousSecret = process.env.GEOCODING_VERIFICATION_SECRET

function token(claims: Record<string, unknown>, secret = 'test-secret') {
  const encoded = Buffer.from(JSON.stringify(claims)).toString('base64url')
  const signature = crypto.createHmac('sha256', secret).update(encoded).digest('base64url')
  return `${encoded}.${signature}`
}

describe('geocoding verification', () => {
  afterEach(() => {
    if (previousSecret === undefined) delete process.env.GEOCODING_VERIFICATION_SECRET
    else process.env.GEOCODING_VERIFICATION_SECRET = previousSecret
  })

  it('accepts an untampered server-signed selection', () => {
    process.env.GEOCODING_VERIFICATION_SECRET = 'test-secret'
    const now = Math.floor(Date.now() / 1000)
    const claims = { version: 1, placeId: 'place-1', id: 'place-1', label: 'Origen', lat: 31.7, lon: -106.4, countryCode: 'MX', issuedAt: now, expiresAt: now + 900 }
    expect(verifyGeocodingSelection({
      label: 'Origen', lat: 31.7, lng: -106.4, placeId: 'place-1', countryCode: 'MX', verificationToken: token(claims),
    })).toEqual({ placeId: 'place-1', countryCode: 'MX' })
  })

  it('rejects a valid token paired with tampered coordinates or country', () => {
    process.env.GEOCODING_VERIFICATION_SECRET = 'test-secret'
    const now = Math.floor(Date.now() / 1000)
    const claims = { version: 1, placeId: 'place-1', id: 'place-1', label: 'Origen', lat: 31.7, lon: -106.4, countryCode: 'MX', issuedAt: now, expiresAt: now + 900 }
    const verificationToken = token(claims)
    expect(verifyGeocodingSelection({
      label: 'Origen', lat: 31.7, lng: -106.4, placeId: 'place-1', countryCode: 'US', verificationToken,
    })).toBeNull()
  })

  it('rejects an expired signed selection', () => {
    process.env.GEOCODING_VERIFICATION_SECRET = 'test-secret'
    const now = Math.floor(Date.now() / 1000)
    const claims = { version: 1, placeId: 'place-1', id: 'place-1', label: 'Origen', lat: 31.7, lon: -106.4, countryCode: 'MX', issuedAt: now - 901, expiresAt: now - 1 }
    expect(verifyGeocodingSelection({
      label: 'Origen', lat: 31.7, lng: -106.4, placeId: 'place-1', countryCode: 'MX', verificationToken: token(claims),
    })).toBeNull()
  })
})
