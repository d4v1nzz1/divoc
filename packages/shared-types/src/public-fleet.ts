import { z } from 'zod'

export const publicFleetCategorySchema = z.enum(['sedan', 'suv', 'van'])
export type PublicFleetCategory = z.infer<typeof publicFleetCategorySchema>
export const publicFleetVehicleSchema = z.object({
  id: z.string().uuid(),
  category: publicFleetCategorySchema,
  brand: z.string(),
  model: z.string(),
  year: z.number().int(),
  color: z.string().nullable(),
  capacity: z.number().int().positive(),
  publicName: z.string().nullable().optional(),
  publicSize: z.enum(['compact', 'full_size']).nullable().optional(),
  luggageCapacity: z.number().int().min(0).max(50).nullable().optional(),
  photoUrl: z.string().nullable(),
})
export const publicFleetResponseSchema = z.object({ vehicles: z.array(publicFleetVehicleSchema) })
export type PublicFleetVehicle = z.infer<typeof publicFleetVehicleSchema>
