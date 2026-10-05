import { businessDateTimeToInstant, publicReservationRequestSchema, type PublicReservationRequestPayload } from '@divoc/shared-types'
import { serviceTitle, type ServiceSelection } from './services'

export interface ReservationForm {
  regreso: string; regresoOrigen: string; regresoDestino: string; regresoFecha: string; regresoHora: string
  origen: string; destino: string; fecha: string; hora: string
  pasajeros: string; maletas: string; nombre: string; telefono: string; email: string
  vuelo: string; empresa: string; notas: string
}
export type ReservationField = keyof ReservationForm
export type ReservationErrors = Partial<Record<ReservationField, string>>
export const emptyReservation = (): ReservationForm => ({
  origen: '', destino: '', fecha: '', hora: '', pasajeros: '1', maletas: '0',
  regreso: '', regresoOrigen: '', regresoDestino: '', regresoFecha: '', regresoHora: '',
  nombre: '', telefono: '', email: '', vuelo: '', empresa: '', notas: '',
})
export const tripFields: ReservationField[] = ['origen', 'destino', 'fecha', 'hora', 'pasajeros', 'maletas', 'vuelo', 'notas', 'regreso', 'regresoOrigen', 'regresoDestino', 'regresoFecha', 'regresoHora']

const schemaFields: Record<string, [ReservationField, string]> = {
  passengerName: ['nombre', 'Indique su nombre completo (entre 2 y 100 caracteres).'],
  passengerPhone: ['telefono', 'Indique un teléfono válido de 7 a 20 caracteres.'],
  passengerEmail: ['email', 'Indique un correo electrónico válido.'],
  pickup: ['origen', 'Indique el punto de recogida (mínimo 3 caracteres).'],
  dropoff: ['destino', 'Indique el destino (mínimo 3 caracteres).'],
  scheduledAt: ['fecha', 'Seleccione una fecha y hora futuras.'],
  passengers: ['pasajeros', 'Indique un número de pasajeros entre 1 y 20.'],
  luggage: ['maletas', 'Indique un número de maletas entre 0 y 20.'],
  notes: ['notas', 'Las notas no pueden exceder 1,000 caracteres.'],
  flightNumber: ['vuelo', 'El número de vuelo no puede exceder 30 caracteres.'],
  company: ['empresa', 'La empresa no puede exceder 200 caracteres.'],
}

function preferenceNotes(preferredVehicle: string, preferredService: ServiceSelection): string[] {
  return [
    preferredService ? 'Servicio solicitado: ' + serviceTitle(preferredService) : '',
    preferredVehicle ? 'Unidad de preferencia: ' + preferredVehicle : '',
  ].filter(Boolean)
}

export function reservationNoteLimit(preferredVehicle: string, preferredService: ServiceSelection = ''): number {
  const prefix = preferenceNotes(preferredVehicle, preferredService).join('\n')
  return Math.max(0, 1000 - (prefix ? prefix.length + 1 : 0))
}

export function reservationNotes(form: ReservationForm, preferredVehicle: string, preferredService: ServiceSelection = ''): string {
  return [...preferenceNotes(preferredVehicle, preferredService), form.notas.trim()].filter(Boolean).join('\n')
}

export function validateReservation(
  form: ReservationForm, preferredVehicle: string, locale: string, submissionId: string,
  preferredService: ServiceSelection = '',
): { errors: ReservationErrors; payload?: PublicReservationRequestPayload } {
  const errors: ReservationErrors = {}
  let scheduledAt: string | undefined
  if (!form.fecha) errors.fecha = 'Seleccione una fecha.'
  if (!form.hora) errors.hora = 'Seleccione una hora.'
  if (form.fecha && form.hora) {
    try {
      const date = businessDateTimeToInstant(form.fecha, form.hora)
      if (date.getTime() <= Date.now()) errors.fecha = 'Seleccione una fecha y hora futuras.'
      else scheduledAt = date.toISOString()
    } catch {
      errors.hora = 'La fecha y hora capturadas no son válidas.'
    }
  }
  let returnAt: string | undefined
  if (form.regreso) {
    if (form.regresoOrigen.trim().length < 3) errors.regresoOrigen = 'Indique el punto de recogida (mínimo 3 caracteres).'
    if (form.regresoDestino.trim().length < 3) errors.regresoDestino = 'Indique el destino (mínimo 3 caracteres).'
    if (!form.regresoFecha) errors.regresoFecha = 'Seleccione una fecha.'
    if (!form.regresoHora) errors.regresoHora = 'Seleccione una hora.'
    if (form.regresoFecha && form.regresoHora) {
      try {
        const date = businessDateTimeToInstant(form.regresoFecha, form.regresoHora)
        if (date.getTime() <= Date.now() || (scheduledAt && date.getTime() <= Date.parse(scheduledAt))) errors.regresoFecha = 'El regreso debe ser posterior a la salida.'
        else returnAt = date.toISOString()
      } catch { errors.regresoHora = 'La fecha y hora capturadas no son válidas.' }
    }
  }
  const result = publicReservationRequestSchema.safeParse({
    submissionId, locale,
    passengerName: form.nombre, passengerPhone: form.telefono, passengerEmail: form.email,
    pickup: form.origen, dropoff: form.destino, scheduledAt,
    passengers: form.pasajeros.trim() ? Number(form.pasajeros) : NaN,
    luggage: form.maletas.trim() ? Number(form.maletas) : NaN,
    flightNumber: form.vuelo.trim() || undefined,
    company: form.empresa.trim() || undefined,
    notes: reservationNotes(form, preferredVehicle, preferredService) || undefined,
    ...(form.regreso && scheduledAt && returnAt ? { segments: [
      { pickup: form.origen, dropoff: form.destino, scheduledAt, passengers: Number(form.pasajeros), luggage: Number(form.maletas) },
      { pickup: form.regresoOrigen, dropoff: form.regresoDestino, scheduledAt: returnAt, passengers: Number(form.pasajeros), luggage: Number(form.maletas) },
    ] } : {}),
  })
  if (!result.success) {
    for (const issue of result.error.issues) {
      const segmentFields: Record<string, ReservationField> = issue.path[1] === 1
        ? { pickup: 'regresoOrigen', dropoff: 'regresoDestino', scheduledAt: 'regresoFecha', passengers: 'pasajeros', luggage: 'maletas' }
        : { pickup: 'origen', dropoff: 'destino', scheduledAt: 'fecha', passengers: 'pasajeros', luggage: 'maletas' }
      const base = schemaFields[String(issue.path[0] === 'segments' ? issue.path[2] : issue.path[0])]
      const mapped: [ReservationField, string] | undefined = base && issue.path[0] === 'segments' ? [segmentFields[String(issue.path[2])], base[1]] : base
      if (mapped && !errors[mapped[0]] && !(issue.path[0] === 'scheduledAt' && (errors.fecha || errors.hora))) {
        errors[mapped[0]] = mapped[1]
      }
    }
  }
  return { errors, payload: result.success && !Object.keys(errors).length ? result.data : undefined }
}

export function reservationDay(value: string, locale: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const date = new Date(value + 'T12:00:00Z')
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat(locale, { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(date)
}
