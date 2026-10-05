import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { prisma } from '../packages/db/src/index'
import { emptyReservation, validateReservation } from '../apps/cdivoc-web/src/lib/reservation-request'
import { createReservationRequest } from '../apps/divoc-api/src/services/reservation-requests.service'
import { createVehicle, updateVehicle } from '../apps/divoc-api/src/services/vehicles.service'
import { listPublicFleet } from '../apps/divoc-api/src/services/public-fleet.service'
import { reservationRequestEmailSnapshotSchema, renderReservationRequestEmail } from '../apps/divoc-api/src/services/microsoft-graph-email.service'
import { updateVehicleSchema } from '../packages/shared-types/src/index'

async function main() {
  const url = new URL(process.env.DATABASE_URL ?? '')
  assert.equal(url.hostname, '127.0.0.1')
  assert.equal(url.port, '5549')
  assert.equal(url.pathname, '/public_release_test', 'Only the disposable test database is allowed')
  process.env.RESERVATION_EMAIL_WORKER_ENABLED = 'false'
  const departure = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10)
  const returnDate = new Date(Date.now() + 12 * 86400000).toISOString().slice(0, 10)
  const form = { ...emptyReservation(), origen: 'Hotel de prueba', destino: 'Aeropuerto de prueba', fecha: departure, hora: '09:00',
    pasajeros: '3', maletas: '2', nombre: 'Prueba sintética', telefono: '+526565550100', email: 'test@example.invalid',
    regreso: 'yes', regresoOrigen: 'Aeropuerto regreso', regresoDestino: 'Hotel regreso', regresoFecha: returnDate, regresoHora: '18:00', notas: 'Parada solicitada: oficina de prueba.' }
  assert.ok(validateReservation({ ...form, regresoFecha: departure, regresoHora: '08:00' }, '', 'es-MX', randomUUID()).errors.regresoFecha)
  assert.ok(validateReservation({ ...form, regresoOrigen: 'x' }, '', 'es-MX', randomUUID()).errors.regresoOrigen)
  assert.ok(validateReservation({ ...form, regresoHora: '' }, '', 'es-MX', randomUUID()).errors.regresoHora)
  assert.deepEqual(validateReservation({ ...form, regreso: '', regresoFecha: '' }, '', 'es-MX', randomUUID()).errors, {})
  const id = randomUUID()
  const result = validateReservation(form, 'Chevrolet Suburban · 2026 · Gris', 'es-MX', id, 'cross-border')
  assert.deepEqual(result.errors, {})
  assert.equal(result.payload?.segments?.length, 2)
  assert.equal(result.payload?.segments?.[1].dropoff, 'Hotel regreso')
  const beforeReservations = await prisma.reservation.count()
  const [first, retry] = await Promise.all([createReservationRequest(result.payload!, null), createReservationRequest(result.payload!, null)])
  assert.equal(first.request.id, retry.request.id, 'Concurrent retries must return one folio')
  assert.equal(first.request.status, 'received')
  assert.equal(await prisma.reservation.count(), beforeReservations, 'Receiving must not create confirmed reservations')
  const stored = await prisma.reservationRequest.findUniqueOrThrow({ where: { id: first.request.id }, include: { segments: true, emailDeliveries: true } })
  assert.equal(stored.segments.length, 2)
  assert.equal(stored.emailDeliveries.length, 2, 'Queue exactly one operations notice and one acknowledgement')
  assert.ok(stored.emailDeliveries.every(item => item.status === 'queued'), 'No real messages may be sent in this test')
  for (const delivery of stored.emailDeliveries) {
    const snapshot = reservationRequestEmailSnapshotSchema.parse(delivery.payload)
    assert.equal(snapshot.segments?.length, 2)
    const mail = renderReservationRequestEmail(delivery.purpose, snapshot, 'America/Ciudad_Juarez')
    assert.ok(mail.html.includes('Hotel regreso'))
    assert.ok(mail.html.includes('Aeropuerto regreso'))
  }
  const user = await prisma.user.create({ data: { email: 'public-test-' + randomUUID() + '@example.invalid', name: 'Public release test', passwordHash: 'not-a-login', role: 'admin' } })
  const vehicle = await createVehicle({ plate: 'T-' + randomUUID().slice(0,8), brand: 'Chevrolet', model: 'Suburban Shark', capacity: 6, year: 2026 }, user.id, null)
  assert.equal(vehicle.luggageCapacity, null)
  const data = updateVehicleSchema.parse({ publicName: 'Chevrolet Suburban', publicSize: 'full_size', luggageCapacity: 0 })
  await updateVehicle(vehicle.id, data, user.id, null)
  const published = (await listPublicFleet()).find(item => item.id === vehicle.id)
  assert.equal(published?.luggageCapacity, 0)
  assert.equal(published?.publicName, 'Chevrolet Suburban')
  assert.equal(published?.publicSize, 'full_size')
  await updateVehicle(vehicle.id, { publicName: null, publicSize: null, luggageCapacity: null }, user.id, null)
  assert.equal((await listPublicFleet()).find(item => item.id === vehicle.id)?.luggageCapacity, null)
  assert.equal(updateVehicleSchema.safeParse({ luggageCapacity: -1 }).success, false)
  assert.equal(updateVehicleSchema.safeParse({ luggageCapacity: 2.5 }).success, false)
  assert.equal(updateVehicleSchema.safeParse({ publicSize: 'invented' }).success, false)
  console.log('PASS: real disposable database; round trip, dates, single folio under concurrent retry, received status, two queued emails with both legs, no confirmed reservation, editable nullable fleet fields and validation.')
}
main().finally(() => prisma.$disconnect()).catch(error => { console.error(error); process.exitCode = 1 })
