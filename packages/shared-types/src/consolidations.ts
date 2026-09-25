import { z } from 'zod'

const money = z.string().regex(/^\d{1,8}(\.\d{1,2})?$/, 'Capture un importe con hasta dos decimales')
export const consolidationSchema = z.object({
  reservationIds: z.array(z.string().uuid()).min(2).max(20),
  vehicleId: z.string().uuid(),
  driverId: z.string().uuid(),
  total: money,
  collectionMethod: z.enum(['cash', 'card_zettle', 'transfer', 'check']).optional(),
  stops: z.array(z.object({
    reservationStopId: z.string().uuid(),
    plannedAt: z.string().datetime(),
  })).min(2).max(80),
  costCenters: z.array(z.object({ reservationId: z.string().uuid(), name: z.string().trim().min(1).max(120) })).min(2).max(20),
  authorization: z.object({
    contact: z.string().trim().min(3).max(200),
    authorizedAt: z.string().datetime(),
    medium: z.enum(['email', 'whatsapp', 'phone', 'written']),
    evidence: z.string().trim().min(10).max(2000),
    accepted: z.literal(true),
  }),
}).refine(p => new Set(p.reservationIds).size === p.reservationIds.length, 'No repita reservaciones')
export const confirmConsolidationSchema = z.object({
  proposal: consolidationSchema,
  previewHash: z.string().length(64),
  idempotencyKey: z.string().uuid(),
})
export const closeConsolidationSchema = z.object({
  paymentMethod: z.enum(['cash', 'card_zettle', 'transfer', 'check', 'credit']),
  notes: z.string().trim().max(1000).optional(),
})
export type ConsolidationPayload = z.infer<typeof consolidationSchema>
export type ConfirmConsolidationPayload = z.infer<typeof confirmConsolidationSchema>
export type ConsolidationCandidate = {
  id: string; folio: string; clientId: string | null; clientName: string; passengers: number;
  pickup: string; dropoff: string; scheduledAt: string; budgetAmount: string | null;
  stops: { id: string; address: string; plannedAt: string }[]; costCenter: string;
}
export type ConsolidationPreview = {
  previewHash: string; total: string; passengers: number;
  financials: Record<string, string>;
  participants: { reservationId: string; folio: string; passengers: number; percentage: string; amount: string; costCenter: string }[];
}
export type ConsolidationView = {
  id: string; status: string; total: string; createdAt: string;
  operation: { id: string; folio: string; status: string; operationalStatus: string | null; scheduledAt: string; passengers: number; driver: { name: string } | null; vehicle: { plate: string } | null };
  authorization: ConsolidationPayload['authorization'];
  participations: { reservationId: string; passengers: number; amount: string; costCenter: string; reservation: { folio: string } }[];
}
