import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { createHmac } from 'node:crypto'
import { z } from 'zod'

const querySchema = z.object({
  q: z.string().min(2).max(200),
})

interface NominatimResult {
  place_id: number
  display_name: string
  lat: string
  lon: string
  address?: { country_code?: string }
}

interface GoogleAutocompleteResponse {
  suggestions?: Array<{
    placePrediction?: {
      placeId?: string
      text?: { text?: string }
    }
  }>
  error?: { message?: string; status?: string }
}

interface GoogleGeocodeResponse {
  status: string
  error_message?: string
  results?: Array<{
    address_components?: Array<{
      short_name?: string
      types?: string[]
    }>
    geometry?: {
      location?: {
        lat?: number
        lng?: number
      }
    }
  }>
}

export interface GeocodingSuggestion {
  id: string
  placeId: string
  label: string
  lat: number
  lon: number
  countryCode: 'MX' | 'US'
  verificationToken: string
}

type UnsignedGeocodingSuggestion = Omit<GeocodingSuggestion, 'verificationToken'>

const NOMINATIM_BASE = 'https://nominatim.openstreetmap.org/search'
const GOOGLE_PLACES_AUTOCOMPLETE_URL = 'https://places.googleapis.com/v1/places:autocomplete'
const GOOGLE_GEOCODING_URL = 'https://maps.googleapis.com/maps/api/geocode/json'
// Bounding box: El Paso west to Juarez east, 31.2N to 31.85N.
const VIEWBOX = '-106.650,31.200,-106.200,31.850'
const USER_AGENT = 'DIVOC-Ops/1.0 (ejecutivo-transport; contact@cdivoc.com)'
const DEFAULT_GEOCODING_RATE_LIMIT = { max: 10, timeWindow: 1_000 }
const DEFAULT_GOOGLE_RESULT_LIMIT = 6
const DEFAULT_CACHE_TTL_MS = 5 * 60_000
const BORDER_REGION_BIAS = {
  rectangle: {
    low: { latitude: 31.2, longitude: -106.65 },
    high: { latitude: 31.85, longitude: -106.2 },
  },
}

type GeocodingRequest = FastifyRequest<{ Querystring: z.infer<typeof querySchema> }>
type GeocodingProvider = 'google' | 'nominatim'

const cache = new Map<string, { expiresAt: number; suggestions: UnsignedGeocodingSuggestion[] }>()

function envInt(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name]
  if (!raw) return fallback
  const parsed = Number(raw)
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) return fallback
  return parsed
}

function resolveProvider(apiKey: string | undefined): GeocodingProvider {
  const configured = process.env.GEOCODING_PROVIDER?.toLowerCase()
  if (!configured) return apiKey ? 'google' : 'nominatim'
  if (configured === 'google' || configured === 'nominatim') return configured
  throw Object.assign(new Error('GEOCODING_PROVIDER debe ser google o nominatim'), { statusCode: 500 })
}

function rateLimitConfig() {
  return {
    max: envInt('GEOCODING_RATE_LIMIT_MAX', DEFAULT_GEOCODING_RATE_LIMIT.max, 1, 1_000),
    timeWindow: envInt('GEOCODING_RATE_LIMIT_WINDOW', DEFAULT_GEOCODING_RATE_LIMIT.timeWindow, 100, 3_600_000),
  }
}

function signSuggestion(suggestion: UnsignedGeocodingSuggestion, secret: string): GeocodingSuggestion {
  const issuedAt = Math.floor(Date.now() / 1000)
  const claims = Buffer.from(JSON.stringify({
    version: 1,
    issuedAt,
    expiresAt: issuedAt + envInt('GEOCODING_VERIFICATION_TOKEN_TTL_SECONDS', 900, 60, 86_400),
    placeId: suggestion.placeId,
    id: suggestion.id,
    label: suggestion.label,
    lat: suggestion.lat,
    lon: suggestion.lon,
    countryCode: suggestion.countryCode,
  })).toString('base64url')
  const signature = createHmac('sha256', secret).update(claims).digest('base64url')
  return { ...suggestion, verificationToken: `${claims}.${signature}` }
}

async function searchWithGoogle(q: string, apiKey: string, app: FastifyInstance): Promise<UnsignedGeocodingSuggestion[]> {
  const autocompleteRes = await fetch(GOOGLE_PLACES_AUTOCOMPLETE_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-FieldMask': 'suggestions.placePrediction.placeId,suggestions.placePrediction.text',
    },
    body: JSON.stringify({
      input: q,
      includedRegionCodes: ['mx', 'us'],
      languageCode: 'es',
      regionCode: 'mx',
      locationBias: BORDER_REGION_BIAS,
    }),
    signal: AbortSignal.timeout(5000),
  })

  const autocompleteBody = (await autocompleteRes.json().catch(() => ({}))) as GoogleAutocompleteResponse
  if (!autocompleteRes.ok) {
    app.log.warn(
      { status: autocompleteRes.status, googleStatus: autocompleteBody.error?.status },
      'Google Places autocomplete upstream error',
    )
    throw Object.assign(new Error(autocompleteBody.error?.message ?? 'Google Places autocomplete failed'), {
      statusCode: autocompleteRes.status,
    })
  }

  const predictions = (autocompleteBody.suggestions ?? [])
    .map(suggestion => suggestion.placePrediction)
    .filter((prediction): prediction is NonNullable<typeof prediction> => !!prediction?.placeId && !!prediction.text?.text)
    .slice(0, envInt('GOOGLE_MAPS_RESULT_LIMIT', DEFAULT_GOOGLE_RESULT_LIMIT, 1, 10))

  const geocoded = await Promise.all(predictions.map(async prediction => {
    const params = new URLSearchParams({
      place_id: prediction.placeId!,
      key: apiKey,
      language: 'es',
    })
    const geocodeRes = await fetch(`${GOOGLE_GEOCODING_URL}?${params}`, {
      signal: AbortSignal.timeout(5000),
    })
    const geocodeBody = (await geocodeRes.json().catch(() => ({}))) as GoogleGeocodeResponse
    if (!geocodeRes.ok || geocodeBody.status !== 'OK') {
      app.log.warn(
        { status: geocodeRes.status, googleStatus: geocodeBody.status },
        'Google geocoding upstream error',
      )
      return null
    }

    const result = geocodeBody.results?.[0]
    const location = result?.geometry?.location
    if (typeof location?.lat !== 'number' || typeof location.lng !== 'number') return null
    const countryCode = result?.address_components
      ?.find(component => component.types?.includes('country'))
      ?.short_name?.toUpperCase()
    if (countryCode !== 'MX' && countryCode !== 'US') return null

    return {
      id: prediction.placeId!,
      placeId: prediction.placeId!,
      label: prediction.text!.text!,
      lat: location.lat,
      lon: location.lng,
      countryCode,
    } satisfies UnsignedGeocodingSuggestion
  }))

  return geocoded.filter((suggestion): suggestion is UnsignedGeocodingSuggestion => suggestion !== null)
}

async function searchWithNominatim(q: string, app: FastifyInstance): Promise<UnsignedGeocodingSuggestion[]> {
  const params = new URLSearchParams({
    q,
    format: 'json',
    viewbox: VIEWBOX,
    bounded: '0',
    countrycodes: 'mx,us',
    limit: '6',
    addressdetails: '1',
    'accept-language': 'es,en',
  })

  const res = await fetch(`${NOMINATIM_BASE}?${params}`, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(5000),
  })
  if (!res.ok) {
    app.log.warn({ status: res.status }, 'Nominatim upstream error')
    throw Object.assign(new Error(`Error en servicio de geocodificacion: ${res.status}`), { statusCode: res.status })
  }

  const raw = (await res.json()) as NominatimResult[]
  return raw.flatMap(r => {
    const countryCode = r.address?.country_code?.toUpperCase()
    if (countryCode !== 'MX' && countryCode !== 'US') return []
    const placeId = String(r.place_id)
    return [{
      id: placeId,
      placeId,
      label: r.display_name,
      lat: parseFloat(r.lat),
      lon: parseFloat(r.lon),
      countryCode,
    } satisfies UnsignedGeocodingSuggestion]
  })
}

export async function geocodingRoutes(app: FastifyInstance): Promise<void> {
  const googleApiKey = process.env.GOOGLE_MAPS_API_KEY_SERVER ?? process.env.GOOGLE_MAPS_API_KEY
  const verificationSecret = process.env.GEOCODING_VERIFICATION_SECRET ?? process.env.JWT_SECRET
  if (!verificationSecret) {
    throw new Error('GEOCODING_VERIFICATION_SECRET o JWT_SECRET es requerido para firmar ubicaciones')
  }
  const signingSecret = verificationSecret
  const startupProvider = resolveProvider(googleApiKey)
  if (process.env.NODE_ENV === 'production' && startupProvider === 'google' && !googleApiKey) {
    throw new Error('GOOGLE_MAPS_API_KEY_SERVER es requerido en produccion cuando GEOCODING_PROVIDER=google')
  }

  async function searchHandler(request: GeocodingRequest, reply: FastifyReply) {
    const parsed = querySchema.safeParse(request.query)
    if (!parsed.success) {
      return reply.status(400).send({ error: 'La busqueda debe tener al menos 2 caracteres' })
    }

    const requestGoogleApiKey = process.env.GOOGLE_MAPS_API_KEY_SERVER ?? process.env.GOOGLE_MAPS_API_KEY
    const provider = resolveProvider(requestGoogleApiKey)
    const cacheTtlMs = envInt('GEOCODING_CACHE_TTL_MS', DEFAULT_CACHE_TTL_MS, 0, 86_400_000)
    const cacheKey = `${provider}:${parsed.data.q.trim().toLowerCase()}`
    const cached = cache.get(cacheKey)
    if (cached && cached.expiresAt > Date.now()) {
      return reply.send({ suggestions: cached.suggestions.map(suggestion => signSuggestion(suggestion, signingSecret)) })
    }

    try {
      let unsignedSuggestions: UnsignedGeocodingSuggestion[]
      if (provider === 'google') {
        if (!requestGoogleApiKey) {
          return reply.status(503).send({ error: 'Google Maps no esta configurado' })
        }
        unsignedSuggestions = await searchWithGoogle(parsed.data.q, requestGoogleApiKey, app)
      } else {
        unsignedSuggestions = await searchWithNominatim(parsed.data.q, app)
      }
      const suggestions = unsignedSuggestions.map(suggestion => signSuggestion(suggestion, signingSecret))

      if (cacheTtlMs > 0) cache.set(cacheKey, { suggestions: unsignedSuggestions, expiresAt: Date.now() + cacheTtlMs })
      return reply.send({ suggestions })
    } catch (err) {
      app.log.warn({ err, provider }, 'Geocoding provider fetch failed')
      return reply.status(502).send({ error: 'Servicio de geocodificacion no disponible' })
    }
  }

  app.get('/api/geocoding/search', { config: { rateLimit: rateLimitConfig() } }, searchHandler)
  app.get('/api/public/geocoding/search', { config: { rateLimit: rateLimitConfig() } }, searchHandler)
}
