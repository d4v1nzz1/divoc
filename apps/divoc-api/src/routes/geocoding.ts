import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { z } from 'zod'

const querySchema = z.object({
  q: z.string().min(2).max(200),
})

interface NominatimResult {
  place_id: number
  display_name: string
  lat: string
  lon: string
}

export interface GeocodingSuggestion {
  id: string
  label: string
  lat: number
  lon: number
}

const NOMINATIM_BASE = 'https://nominatim.openstreetmap.org/search'
// Bounding box: El Paso west to Juarez east, 31.2N to 31.85N.
const VIEWBOX = '-106.650,31.200,-106.200,31.850'
const USER_AGENT = 'DIVOC-Ops/1.0 (ejecutivo-transport; contact@cdivoc.com)'
const GEOCODING_RATE_LIMIT = { max: 10, timeWindow: 1_000 }

type GeocodingRequest = FastifyRequest<{ Querystring: z.infer<typeof querySchema> }>

export async function geocodingRoutes(app: FastifyInstance): Promise<void> {
  async function searchHandler(request: GeocodingRequest, reply: FastifyReply) {
    const parsed = querySchema.safeParse(request.query)
    if (!parsed.success) {
      return reply.status(400).send({ error: 'La busqueda debe tener al menos 2 caracteres' })
    }

    const params = new URLSearchParams({
      q: parsed.data.q,
      format: 'json',
      viewbox: VIEWBOX,
      bounded: '0',
      countrycodes: 'mx,us',
      limit: '6',
      addressdetails: '1',
      'accept-language': 'es,en',
    })

    let raw: NominatimResult[]
    try {
      const res = await fetch(`${NOMINATIM_BASE}?${params}`, {
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(5000),
      })
      if (!res.ok) {
        app.log.warn({ status: res.status }, 'Nominatim upstream error')
        return reply.status(502).send({ error: `Error en servicio de geocodificacion: ${res.status}` })
      }
      raw = (await res.json()) as NominatimResult[]
    } catch (err) {
      app.log.warn({ err }, 'Nominatim fetch failed')
      return reply.status(502).send({ error: 'Servicio de geocodificacion no disponible' })
    }

    const suggestions: GeocodingSuggestion[] = raw.map(r => ({
      id: String(r.place_id),
      label: r.display_name,
      lat: parseFloat(r.lat),
      lon: parseFloat(r.lon),
    }))

    return reply.send({ suggestions })
  }

  app.get('/api/geocoding/search', { config: { rateLimit: GEOCODING_RATE_LIMIT } }, searchHandler)
  app.get('/api/public/geocoding/search', { config: { rateLimit: GEOCODING_RATE_LIMIT } }, searchHandler)
}
