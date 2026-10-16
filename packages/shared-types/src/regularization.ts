import { z } from 'zod'

export const REGULARIZATION_ROLES = ['admin', 'ops', 'coordinador'] as const

export function canRegularizeServices(actor: { role: string } | null | undefined): boolean {
  return !!actor && REGULARIZATION_ROLES.some(role => role === actor.role)
}

const money = z.number().finite().min(0).max(9999999).multipleOf(0.01)
export const regularizationProposalSchema = z.object({
  driverId: z.string().uuid(), vehicleId: z.string().uuid(), clientId: z.string().uuid(),
  startedAt: z.string().datetime(), completedAt: z.string().datetime(),
  pickup: z.string().trim().min(2).max(1000), dropoff: z.string().trim().min(2).max(1000),
  category: z.enum(['local','cruce','local_el_paso','disposicion','patrimonial','cruce_express','especial_multidia','foraneo']),
  passengers: z.array(z.object({
    itineraryPassengerId: z.string().uuid().optional(), passengerId: z.string().uuid().optional(),
    name: z.string().trim().min(2).max(200), pickupStopId: z.string().uuid().optional(), dropoffStopId: z.string().uuid().optional(),
  }).strict()).min(1).max(100),
  fare: money, waitingMinutes: z.number().int().min(0).max(100000), waitingAmount: money,
  extraKm: z.number().finite().min(0).max(100000), extraKmAmount: money,
  extras: z.array(z.object({ description: z.string().trim().min(3).max(300), amount: money }).strict()).max(30),
  servicePercent: z.number().min(0).max(100), nightPercent: z.number().min(0).max(100),
  commissionPercent: z.number().min(0).max(100), dueAt: z.union([z.string().datetime(), z.literal('')]),
  dueDateBasis: z.enum(['completedAt', 'agreement', 'stored']).optional(),
  reason: z.string().trim().min(10).max(2000), notes: z.string().trim().max(5000).default(''),
  evidenceIds: z.array(z.string().uuid()).max(5).default([]),
}).strict().superRefine((p, ctx) => {
  if ((p.dueDateBasis ?? 'agreement') === 'agreement' && !p.dueAt) ctx.addIssue({ code: 'custom', path: ['dueAt'], message: 'Capture la fecha pactada' })
  if (Date.parse(p.startedAt) >= Date.parse(p.completedAt)) ctx.addIssue({ code: 'custom', path: ['completedAt'], message: 'El término debe ser posterior al inicio' })
  if (Date.parse(p.completedAt) > Date.now()) ctx.addIssue({ code: 'custom', path: ['completedAt'], message: 'El servicio debe haber concluido' })
  if (p.waitingAmount > 0 && p.waitingMinutes === 0) ctx.addIssue({ code: 'custom', path: ['waitingMinutes'], message: 'Capture los minutos de espera' })
  if (p.extraKmAmount > 0 && p.extraKm === 0) ctx.addIssue({ code: 'custom', path: ['extraKm'], message: 'Capture los kilómetros adicionales' })
  if (new Set(p.evidenceIds).size !== p.evidenceIds.length) ctx.addIssue({ code: 'custom', path: ['evidenceIds'], message: 'Evidencias repetidas' })
})
export const regularizationCommandSchema = z.object({
  idempotencyKey: z.string().uuid(), previewHash: z.string().length(64), proposal: regularizationProposalSchema,
}).strict()
export const regularizationCollectionSchema = z.object({
  idempotencyKey: z.string().uuid(), amount: money.refine(n => n > 0),
  method: z.enum(['cash', 'transfer', 'card_zettle']), receivedAt: z.string().datetime(), reference: z.string().trim().min(3).max(300),
}).strict().refine(p => Date.parse(p.receivedAt) <= Date.now(), 'El cobro no puede ser futuro')
export type RegularizationProposal = z.infer<typeof regularizationProposalSchema>
export type RegularizationCommand = z.infer<typeof regularizationCommandSchema>
export type RegularizationCollection = z.infer<typeof regularizationCollectionSchema>
export interface RegularizationPreview {
  dueAt?: string | null; dueDateBasis?: 'completedAt' | 'agreement' | 'stored'; creditDays?: number;
  previewHash: string; reservationId: string; folio: string; previousStatus: string;
  total: string; paid: string; balance: string; fare: string; vatAmount: string; serviceAmount: string; nightAmount: string;
  commissionBase: string; commissionPercent: number; commissionPotential: string;
  changes: Array<{ field: string; before: string; after: string }>;
}
export interface RegularizationResult { reservationId: string; folio: string; regularizationId: string }
export interface RegularizationContext {
  reservation: { id: string; folio: string; status: string; paymentType: string; clientName?: string; driverName?: string; vehicleName?: string;
    scheduledAt: string; vatRate: string; stops: Array<{ id: string; address: string }>; hasClose: boolean;
    total: string | null; paid: string; balance: string | null; invoiced: boolean };
  proposal: RegularizationProposal; issue: string | null;
  regularization: { id: string; actorName: string; createdAt: string; reason: string; notes: string; proposal: RegularizationProposal;
    evidence: Array<{ id: string; name: string; mime: string; size: number }> } | null;
}
export interface CommissionReport {
  rows: Array<{ serviceId: string; reservationId: string; folio: string; driver: string; regularized: boolean; total: string; collected: string; base: string | null; percent: string | null; commission: string | null; state: string }>;
  total: string; rule: string;
}
export const MANUAL_COMPLETION_LABEL = 'Realizado – regularización manual'
