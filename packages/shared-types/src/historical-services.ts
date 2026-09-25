import { z } from 'zod'

const money = z.number().finite().min(0).max(999999.99).refine(n => Math.abs(n * 100 - Math.round(n * 100)) < 0.000001, 'Máximo dos decimales')
export const historicalServiceSchema = z.object({
  idempotencyKey: z.string().uuid(),
  reason: z.string().trim().min(5).max(1000),
  clientId: z.string().uuid().optional(),
  passengers: z.array(z.object({
    key: z.string().min(1).max(100), passengerId: z.string().uuid().optional(),
    name: z.string().trim().min(2).max(100),
  }).strict()).min(1).max(20),
  segments: z.array(z.object({
    pickup: z.string().trim().min(3).max(500), dropoff: z.string().trim().min(3).max(500),
    scheduledAt: z.string().datetime(), startedAt: z.string().datetime(), completedAt: z.string().datetime(),
    driverId: z.string().uuid(), vehicleId: z.string().uuid(),
    passengerKeys: z.array(z.string().min(1)).min(1).max(20),
    category: z.enum(['local', 'cruce', 'local_el_paso', 'disposicion', 'patrimonial', 'cruce_express', 'especial_multidia']),
    paymentType: z.enum(['cxc', 'direct', 'courtesy', 'prepaid_50', 'prepaid_100']),
    fare: money, tip: money,
    vatRate: z.enum(['reduced_8', 'standard_16']),
    servicePercent: money.refine(n => n <= 100, 'Máximo 100%'), nightPercent: money.refine(n => n <= 100, 'Máximo 100%'),
    agreedAmount: money.optional(), dueAt: z.string().datetime().optional(),
    payments: z.array(z.object({
      kind: z.enum(['advance', 'settlement']), amount: money.refine(n => n > 0, 'El pago debe ser mayor a cero'),
      receivedAt: z.string().datetime(), method: z.enum(['cash', 'card_zettle', 'transfer', 'check']),
      reference: z.string().trim().max(200).optional(),
      collectionGroup: z.string().trim().min(1).max(100).optional(),
    }).strict()).max(20),
  }).strict()).min(1).max(20),
}).strict().superRefine((data, ctx) => {
  const keys = new Set(data.passengers.map(p => p.key))
  if (keys.size !== data.passengers.length) ctx.addIssue({ code: 'custom', path: ['passengers'], message: 'Pasajeros repetidos' })
  data.segments.forEach((s, i) => {
    const fail = (field: string, message: string) => ctx.addIssue({ code: 'custom', path: ['segments', i, field], message })
    if (Date.parse(s.startedAt) > Date.parse(s.completedAt)) fail('completedAt', 'El fin debe ser posterior al inicio')
    if (new Set(s.passengerKeys).size !== s.passengerKeys.length || s.passengerKeys.some(k => !keys.has(k))) fail('passengerKeys', 'Manifiesto de pasajeros inválido')
    const prepaid = s.paymentType.startsWith('prepaid_')
    if (prepaid && !s.agreedAmount) fail('agreedAmount', 'Se requiere el importe total acordado para el prepago')
    if (!prepaid && s.payments.some(p => p.kind === 'advance')) fail('payments', 'El pago previo requiere modalidad de prepago')
    if (s.payments.some(p => p.kind === 'advance' && p.collectionGroup)) fail('payments', 'El cobro conjunto corresponde a liquidaciones; registre el pago previo por tramo')
    if (s.paymentType === 'courtesy' && s.payments.length) fail('payments', 'Una cortesía no registra cobros')
    if (s.paymentType === 'cxc' && !data.clientId) fail('paymentType', 'CxC requiere cliente')
    if (s.payments.some(p => p.kind === 'advance' && Date.parse(p.receivedAt) > Date.parse(s.startedAt))) fail('payments', 'El pago previo debe ser anterior o igual al inicio')
  })
})

export type HistoricalServicePayload = z.infer<typeof historicalServiceSchema>
export interface HistoricalServicePreview {
  segments: Array<{ total: string; paid: string; balance: string; vat: string; serviceAmount: string; nightAmount: string }>
  total: string; paid: string; balance: string
}
export interface HistoricalServiceResult {
  itineraryId: string; itineraryFolio: string
  reservations: Array<{ id: string; folio: string }>
  preview: HistoricalServicePreview
}
