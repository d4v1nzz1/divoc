import type { FastifyInstance } from 'fastify'
import {
  createVehicleSchema,
  updateVehicleSchema,
  vehicleFiltersSchema,
  vehicleBalanceFiltersSchema,
  createVehiclePhotoSchema,
  reorderVehiclePhotosSchema,
} from '@divoc/shared-types'
import { requireRole } from '../middleware/rbac'
import * as svc from '../services/vehicles.service'
import { isStatusError } from '../lib/errors'

const opsAdmin = requireRole('admin', 'ops', 'coordinador')

export async function vehicleRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/api/vehicles',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const parsed = vehicleFiltersSchema.safeParse(request.query)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid filters', details: parsed.error.flatten() })
      }

      const result = await svc.listVehicles(parsed.data)
      return reply.send(result)
    },
  )

  app.post(
    '/api/vehicles',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const parsed = createVehicleSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }

      try {
        const vehicle = await svc.createVehicle(parsed.data, request.user.sub, request.ip ?? null)
        return reply.status(201).send({ vehicle })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  app.get(
    '/api/vehicles/summary',
    { preHandler: opsAdmin },
    async (_request, reply) => {
      const summary = await svc.getFleetSummary()
      return reply.send(summary)
    },
  )

  app.get(
    '/api/vehicle-photos/:photoId/content',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const { photoId } = request.params as { photoId: string }
      try {
        const photo = await svc.getVehiclePhotoContent(photoId)
        return reply
          .header('Content-Type', photo.mimeType)
          .header('Cache-Control', 'private, max-age=31536000, immutable')
          .send(Buffer.from(photo.data))
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  app.get(
    '/api/vehicles/:id',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      try {
        const vehicle = await svc.getVehicle(id)
        return reply.send({ vehicle })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  app.get(
    '/api/vehicles/:id/balance',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const parsed = vehicleBalanceFiltersSchema.safeParse(request.query)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid filters', details: parsed.error.flatten() })
      }

      try {
        const balance = await svc.getVehicleBalance(id, parsed.data)
        return reply.send(balance)
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  app.post(
    '/api/vehicles/:id/photos',
    { preHandler: opsAdmin, bodyLimit: 1_500_000 },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const parsed = createVehiclePhotoSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid vehicle photo', details: parsed.error.flatten() })
      }
      try {
        const photo = await svc.addVehiclePhoto(id, parsed.data, request.user.sub, request.ip ?? null)
        return reply.status(201).send({ photo })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  app.patch(
    '/api/vehicles/:id/photos/order',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const parsed = reorderVehiclePhotosSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid photo order', details: parsed.error.flatten() })
      }
      try {
        const photos = await svc.reorderVehiclePhotos(id, parsed.data, request.user.sub, request.ip ?? null)
        return reply.send({ photos })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  app.delete(
    '/api/vehicles/:id/photos/:photoId',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const { id, photoId } = request.params as { id: string; photoId: string }
      try {
        await svc.deleteVehiclePhoto(id, photoId, request.user.sub, request.ip ?? null)
        return reply.status(204).send()
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )

  app.patch(
    '/api/vehicles/:id',
    { preHandler: opsAdmin },
    async (request, reply) => {
      const { id } = request.params as { id: string }
      const parsed = updateVehicleSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request', details: parsed.error.flatten() })
      }

      try {
        const vehicle = await svc.updateVehicle(id, parsed.data, request.user.sub, request.ip ?? null)
        return reply.send({ vehicle })
      } catch (err) {
        if (isStatusError(err)) return reply.status(err.statusCode).send({ error: err.message })
        throw err
      }
    },
  )
}
