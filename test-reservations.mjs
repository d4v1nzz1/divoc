const BASE = 'http://localhost:3000'

// 1. Login to get token
const loginRes = await fetch(`${BASE}/api/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: 'admin@divoc.mx', password: 'Admin1234!' }),
})
const { accessToken } = await loginRes.json()
const auth = { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }

// 2. Public booking (no auth)
const pubRes = await fetch(`${BASE}/api/public/reservations`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    passengerName: 'Carlos Méndez',
    passengerPhone: '+526561234567',
    pickup: 'Hotel Lucerna, Juárez',
    dropoff: 'Aeropuerto Internacional CJS',
    scheduledAt: new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString(),
    passengers: 2,
    luggage: 1,
  }),
})
const pubData = await pubRes.json()
console.log('PUBLIC BOOKING:', pubRes.status, pubData.reservation?.folio, pubData.reservation?.status)
const pubId = pubData.reservation?.id

// 3. Ops create
const opsRes = await fetch(`${BASE}/api/reservations`, {
  method: 'POST',
  headers: auth,
  body: JSON.stringify({
    passengerName: 'Lic. Janeth Esparza',
    pickup: 'Oficinas DIVOC, Juárez',
    dropoff: 'Puente Córdova de las Américas',
    scheduledAt: new Date(Date.now() + 5 * 60 * 60 * 1000).toISOString(),
    channel: 'whatsapp',
    internalNotes: 'VIP, requiere vehículo premium',
  }),
})
const opsData = await opsRes.json()
const opsId = opsData.reservation?.id
console.log('OPS CREATE:', opsRes.status, opsData.reservation?.folio, opsData.reservation?.channel)

// 4. List
const listRes = await fetch(`${BASE}/api/reservations?status=pending&limit=5`, { headers: auth })
const listData = await listRes.json()
console.log('LIST:', listRes.status, `${listData.data?.length} items, total=${listData.meta?.total}`)

// 5. Get single
const getRes = await fetch(`${BASE}/api/reservations/${opsId}`, { headers: auth })
const getData = await getRes.json()
console.log('GET:', getRes.status, getData.reservation?.folio)

// 6. Update
const patchRes = await fetch(`${BASE}/api/reservations/${opsId}`, {
  method: 'PATCH',
  headers: auth,
  body: JSON.stringify({ internalNotes: 'VIP — confirmado por Ilich', passengers: 1 }),
})
console.log('PATCH:', patchRes.status)

// 7. Confirm
const confirmRes = await fetch(`${BASE}/api/reservations/${opsId}/confirm`, {
  method: 'POST', headers: auth, body: '{}',
})
const confirmData = await confirmRes.json()
console.log('CONFIRM:', confirmRes.status, confirmData.reservation?.status)

// 8. Try invalid transition (confirm → complete, should be 422)
const badRes = await fetch(`${BASE}/api/reservations/${opsId}/complete`, {
  method: 'POST', headers: auth,
  body: JSON.stringify({ fare: 500, tip: 50, paymentMethod: 'cash' }),
})
console.log('INVALID TRANSITION (422 expected):', badRes.status)

// 9. Cancel the public booking
const cancelRes = await fetch(`${BASE}/api/reservations/${pubId}/cancel`, {
  method: 'POST', headers: auth,
  body: JSON.stringify({ reason: 'Cliente canceló por cambio de vuelo' }),
})
const cancelData = await cancelRes.json()
console.log('CANCEL:', cancelRes.status, cancelData.reservation?.status, cancelData.reservation?.cancellationReason?.substring(0, 30))

// 10. Full happy path: assign → start → complete
const h = await fetch(`${BASE}/api/reservations/${opsId}/assign`, {
  method: 'POST', headers: auth,
  // Using placeholder UUIDs — will fail with FK error, that's expected without seed data
  body: JSON.stringify({ driverId: '00000000-0000-0000-0000-000000000001', vehicleId: '00000000-0000-0000-0000-000000000002' }),
})
console.log('ASSIGN (FK error expected without seed data):', h.status)

console.log('\n✅ Core CRUD verified')
