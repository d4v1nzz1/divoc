import type { FastifyInstance } from 'fastify'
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
// Bounding box: El Paso west ↔ Juárez east, 31.2°N – 31.85°N
const VIEWBOX = '-106.650,31.200,-106.200,31.850'
const USER_AGENT = 'DIVOC-Ops/1.0 (ejecutivo-transport; contact@cdivoc.com)'

export async function geocodingRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/api/geocoding/search',
    { config: { rateLimit: { max: 10, timeWindow: 1_000 } } },
    async (request, reply) => {
      const parsed = querySchema.safeParse(request.query)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'La búsqueda debe tener al menos 2 caracteres' })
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
          return reply.status(502).send({ error: `Error en servicio de geocodificación: ${res.status}` })
        }
        raw = (await res.json()) as NominatimResult[]
      } catch (err) {
        app.log.warn({ err }, 'Nominatim fetch failed')
        return reply.status(502).send({ error: 'Servicio de geocodificación no disponible' })
      }

      const suggestions: GeocodingSuggestion[] = raw.map(r => ({
        id: String(r.place_id),
        label: r.display_name,
        lat: parseFloat(r.lat),
        lon: parseFloat(r.lon),
      }))

      return reply.send({ suggestions })
    },
  )
}
