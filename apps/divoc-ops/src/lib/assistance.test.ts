import { describe, expect, it } from 'vitest'
import { diagnoseSegments } from '../../../../packages/ui/src/itinerary/assistance'
import type { SegmentDraft } from '../../../../packages/ui/src/itinerary/types'
import { operationalTasks } from './assistance'
import type { TodaySummary, TodayTripRow } from '../types'
import type { AuthUserDto, OpsNotification, QuotationSummary } from '@divoc/shared-types'

const segment: SegmentDraft = { localId: 'outbound', date: '2026-10-02', time: '08:00', pickup: 'Hotel', dropoff: 'Planta', passengerKeys: ['p1'], luggage: 0, vehicleClass: 'sedan', category: 'local', dispositionHours: '', waitingHours: 0, notes: '' }
const tariff = { rateGroupId: 'corp', rates: [{ vehicleClass: 'sedan', serviceType: 'local_cd_juarez', currency: 'MXN', amount: 900 }] }
const actor = (role: AuthUserDto['role']): AuthUserDto => ({ id: 'self', role, name: 'Equipo', email: 'ops@example.test' })
const notification = (overrides: Partial<OpsNotification> = {}): OpsNotification => ({ id: 'n1', type: 'passenger_change_request', status: 'pending', severity: 'warning', title: 'Cambio de horario', message: 'Revisar solicitud', claimedBy: null, ...overrides } as OpsNotification)
const summary = (trips: Partial<TodayTripRow>[] = []): TodaySummary => ({
  afterHoursTrips: [], morningTrips: trips, afternoonTrips: [], kpis: { pendingCollectionCount: 2 },
  alerts: { auto: [{ id: 'auto-invoices-overdue', message: 'Factura vencida $100', severity: 'urgent' }, { id: 'auto-no-incident', message: 'Sin incidencias', severity: 'info' }], manual: [] },
} as unknown as TodaySummary)

describe('diagnóstico del diseño de cotización', () => {
  it('identifica el vehículo faltante en otro día sin inventar un error de tarifa', () => {
    const missing = { ...segment, localId: 'return', date: '2026-10-03', time: '19:00', vehicleClass: '' as const }
    expect(diagnoseSegments([segment, missing], ['p1'], tariff)).toEqual([
      { id: 'return:vehicleClass', segmentId: 'return', field: 'vehicleClass', message: 'Seleccione el tipo de vehículo.' },
    ])
  })
  it('retira el pendiente al completar el vehículo', () => {
    expect(diagnoseSegments([segment], ['p1'], tariff)).toEqual([])
  })
  it('distingue CORP sin seleccionar de una tarifa inexistente', () => {
    expect(diagnoseSegments([segment], ['p1'])[0]?.message).toContain('Seleccione el CORP')
    expect(diagnoseSegments([segment], ['p1'], { ...tariff, rates: [] })[0]?.message).toContain('no tiene una tarifa válida')
  })
  it('no exige CORP a Foráneo pero sí categoría y vehículo explícitos', () => {
    expect(diagnoseSegments([{ ...segment, category: 'foraneo' }], ['p1'])).toEqual([])
    expect(diagnoseSegments([{ ...segment, category: 'foraneo', vehicleClass: '' }], ['p1']).map(issue => issue.field)).toEqual(['vehicleClass'])
  })
  it('detecta pasajeros retirados y evita diagnósticos de tarifa en cascada', () => {
    expect(diagnoseSegments([{ ...segment, category: '', vehicleClass: '' }], [], tariff).map(issue => issue.field)).toEqual(['passengers', 'vehicleClass', 'category'])
  })
  it('identifica duración faltante en disposición y tarifas numéricamente inválidas', () => {
    expect(diagnoseSegments([{ ...segment, category: 'disposicion' }], ['p1'], tariff).map(issue => issue.field)).toEqual(['dispositionHours'])
    expect(diagnoseSegments([segment], ['p1'], { ...tariff, rates: [{ ...tariff.rates[0]!, amount: NaN }] })[0]?.field).toBe('tariff')
  })
  it('acepta una tarifa cero y detecta hora, ruta y manifiesto incompletos', () => {
    expect(diagnoseSegments([segment], ['p1'], { ...tariff, rates: [{ ...tariff.rates[0]!, amount: 0 }] })).toEqual([])
    expect(diagnoseSegments([{ ...segment, time: '25:00', pickup: '', dropoff: ' ', passengerKeys: [] }], ['p1'], tariff).map(issue => issue.field)).toEqual(['time', 'pickup', 'dropoff', 'passengers'])
  })
})

describe('asistencia según rol y estado real', () => {
  it.each(['admin', 'ops'] as const)('muestra cobros y facturación a %s', role => {
    const tasks = operationalTasks(actor(role), summary())
    expect(tasks.map(task => task.path)).toContain('/facturacion')
    expect(tasks.map(task => task.path)).toContain('/contabilidad')
  })
  it('no expone importes ni tareas financieras a Coordinación', () => {
    expect(operationalTasks(actor('coordinador'), summary(), [notification({ type: 'credit_limit_exceeded', message: 'Deuda privada' })])).toEqual([])
  })
  it.each(['client', 'driver'] as const)('no proporciona asistencia operativa a %s', role => {
    expect(operationalTasks(actor(role), summary(), [notification()])).toEqual([])
  })
  it('solo asigna pendientes de reservas activas y no cuenta mensajes de éxito', () => {
    const tasks = operationalTasks(actor('coordinador'), summary([
      { id: 'r1', folio: 'RSV-1', status: 'confirmed', driver: null, vehicle: null },
      { id: 'r2', status: 'completed', driver: null, vehicle: null },
      { id: 'r3', status: 'cancelled', driver: null, vehicle: null },
    ]))
    expect(tasks).toHaveLength(1)
    expect(tasks[0]?.detail).toBe('Falta asignar chofer y unidad.')
  })
  it('excluye resueltas y las gestiones de otro usuario salvo para Administración', () => {
    const notices = [notification({ status: 'resolved' }), notification({ id: 'other', claimedBy: { id: 'other-user', name: 'Otro operador' } }), notification({ id: 'mine', claimedBy: { id: 'self', name: 'Equipo' } })]
    expect(operationalTasks(actor('ops'), undefined, notices).map(task => task.id)).toEqual(['notification:mine'])
    expect(operationalTasks(actor('admin'), undefined, notices)).toHaveLength(2)
  })
  it('orienta según el estado de la propuesta y deja de reclamar las propuestas cerradas', () => {
    const quotes = ['draft', 'sent', 'expired', 'accepted', 'rejected'].map((state, i) => ({ id: `${i}`, folio: `COT-${i}`, state })) as QuotationSummary[]
    const tasks = operationalTasks(actor('ops'), undefined, [], quotes)
    expect(tasks.map(task => task.id)).toEqual(['quotation:0', 'quotation:1', 'quotation:2'])
    expect(tasks[1]?.detail).toContain('evidencia')
  })
})
