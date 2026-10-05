// Actual published UI, synthetic data only. Every API call is intercepted.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'docs/recursos/manuales-operativos');
function definitions(file, names) {
  const source = fs.readFileSync(path.join(__dirname, file), 'utf8').split('(async () =>')[0];
  return new Function('require', 'process', '__dirname', source + `\nreturn {${names}};`)(require, process, __dirname);
}
const gantt = definitions('verify-operations-gantt.cjs', 'snapshot,detail');
const driverFixture = definitions('verify-driver-design.cjs', 'trip').trip;
const paymentFixture = definitions('verify-driver-payment.cjs', 'trip').trip;
const date = '2026-10-05T16:00:00Z', qid = '11111111-1111-4111-8111-111111111111';
const actor = { id: 'training-actor', name: 'Operador de ejemplo', email: 'operador@example.invalid', role: 'admin' };
const request = { id: 'request-demo', folio: 'SOL-EJEMPLO-01', origin: 'cdivoc_web', status: 'received', passengerName: 'Ana Ejemplo', passengerEmail: 'ana@example.invalid', passengerPhone: null,
  receivedAt: date, pickup: 'Hotel de ejemplo', dropoff: 'Aeropuerto CJS', _count: { segments: 1, resultReservations: 0 }, aliases: [], auditTrail: [], notifications: [{ id: 'notification-demo', status: 'pending' }], resultReservations: [],
  segments: [{ id: 'segment-demo', sequence: 1, scheduledAt: date, pickup: 'Hotel de ejemplo', dropoff: 'Aeropuerto CJS' }] };
const draft = { clientId: null, customerName: 'Ana Ejemplo', customerCompany: 'Empresa de ejemplo', customerEmail: 'ana@example.invalid', customerPhone: '+526560000000', channel: 'whatsapp', paymentType: 'direct', paymentMethod: 'cash', validUntil: '2026-10-12T18:00:00Z', segments: [{ key: 'segment-demo', pickup: 'Hotel de ejemplo', dropoff: 'Aeropuerto CJS', scheduledAt: date, passengers: 1, vehicleClass: 'sedan', amount: 1000 }], servicePercent: 0, vatPercent: 16, tolls: 0, floorFee: 0, pets: 0, additionalPurchases: 0, discount: { type: 'none', value: 0, reason: '' }, inclusions: 'Traslado hotel a aeropuerto para una persona.', exclusions: 'Paradas y esperas adicionales no acordadas.', paymentConditions: 'Pago directo en efectivo al finalizar.' };
const pricing = { baseTariffCost: '1000.00', servicePercent: '0.00', serviceAmount: '0.00', serviceSubtotal: '1000.00', tolls: '0.00', floorFee: '0.00', pets: '0.00', additionalPurchases: '0.00', additionalCostsSubtotal: '1000.00', waitingTime: '0.00', preDiscountSubtotal: '1000.00', discount: { type: 'none', value: '0.00', reason: '', amount: '0.00' }, preTaxSubtotal: '1000.00', vatPercent: '16.00', vatAmount: '160.00', invoiceTotal: '1160.00', calculationVersion: 'ordinary-quote.v2', serviceBaseAmount: '1000.00', nightAmount: '0.00', nightPercent: '15.00' };
const quotation = { id: qid, folio: 'COT-EJEMPLO-01', revision: 1, state: 'published', customerName: draft.customerName, customerCompany: draft.customerCompany, clientName: null, scheduledAt: date, route: 'Hotel de ejemplo → Aeropuerto CJS', segmentCount: 1, total: '1160.00', validUntil: draft.validUntil, updatedAt: date, reservationId: null, draft, rejectionReason: null, pricing, quote: { id: 'quote-demo', folio: 'COT-EJEMPLO-01', version: 1, status: 'published', total: '1160.00', budgetTotal: '1160.00', currency: 'MXN', publishedAt: date }, history: [] };
const snapshot = JSON.parse(JSON.stringify(gantt.snapshot).replaceAll('2026-09-25', '2026-10-05').replaceAll('2026-09-26', '2026-10-06'));
snapshot.drivers = snapshot.drivers.slice(0, 3).map((item, i) => ({ ...item, name: ['Carlos Ejemplo', 'Laura Ejemplo', 'Luis Ejemplo'][i] }));
snapshot.vehicles = snapshot.vehicles.slice(0, 3).map(item => ({ ...item, capacity: 4 }));
Object.assign(snapshot.vehicles[0], { plate: 'DEMO-001', brand: 'Kia', model: 'Forte', capacity: 3 });
snapshot.trips = snapshot.trips.filter(item => ['d0', 'd1', 'd2', null].includes(item.driverId)).map(item => ({ ...item, passengerName: 'Ana Ejemplo', clientName: 'Empresa de ejemplo', pickup: 'Hotel de ejemplo', dropoff: 'Aeropuerto CJS' }));
let reservation = { ...gantt.detail, id: 'reservation-demo', folio: 'RSV-EJEMPLO-01', passengerName: 'Ana Ejemplo', status: 'confirmed', operationalStatus: null, scheduledAt: date, pickup: 'Hotel de ejemplo', dropoff: 'Aeropuerto CJS', paymentType: 'direct', directPaymentMethod: 'cash', category: 'local' };
Object.assign(reservation, { budgetAmount: '1000.00', passengers: 1, scheduledEndAt: '2026-10-05T17:00:00Z', originalScheduledAt: date });
let trip = { ...driverFixture, folio: 'RSV-EJEMPLO-01', passengerName: 'Ana Ejemplo', pickup: 'Hotel de ejemplo', dropoff: 'Aeropuerto CJS', scheduledAt: date, driverConfirmedAt: null, vehicle: { ...driverFixture.vehicle, plate: 'DEMO-001' }, client: { ...driverFixture.client, name: 'Empresa de ejemplo' } };
function today() {
  const row = { ...reservation, scheduledEndAt: '2026-10-05T17:00:00Z', client: { id: 'client-demo', name: 'Empresa de ejemplo', logo: null }, driverConfirmedAt: null, fare: '1000.00', invoiceTreatment: 'pending', payment: 'PAGO DIRECTO', comments: 'Confirmar asignación antes de la salida.' };
  return { generatedAt: '2026-10-05T15:00:00Z', operationalDate: '2026-10-05', timeZone: 'America/Ciudad_Juarez',
    kpis: { totalServices: 1, afterHours: 0, morning: 1, afternoon: 0, cruce: 0, cruceExpress: 0, local: 1, localElPaso: 0, passengers: 1, directPaymentCount: 1, cxcCount: 0, courtesyCount: 0, prepaid50Count: 0, prepaid100Count: 0, completed: 0, active: 1, unitsInService: 0, incidents: 0, pendingCollectionCount: 0 },
    financial: { totalRevenue: '0', directPaymentRevenue: '0', cxcRevenue: '0', courtesyRevenue: '0', prepaid50Revenue: '0', prepaid100Revenue: '0', pendingCollectionCount: 0, avgPerTrip: '0', avgPerPassenger: '0' },
    afterHoursTrips: [], morningTrips: [row], afternoonTrips: [], revenueByCategory: [], revenueByVehicle: [], topClients: [], pendingInvoices: [], upcomingCollections: [], alerts: { auto: [{ id: 'alert-demo', message: 'RSV-EJEMPLO-01 pendiente de asignar chofer y unidad.', severity: 'warning' }], manual: [] } };
}
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const report = { captures: [], errors: [], interceptedCommands: [] };
  let pdf;
  try {
    const pdfPage = await browser.newPage();
    await pdfPage.setContent('<h1>DIVOC · Cotización de ejemplo</h1><p>COT-EJEMPLO-01 · Ana Ejemplo</p><p>Hotel de ejemplo → Aeropuerto CJS</p><p>Tarifa $1,000.00 + IVA $160.00</p><h2>Total: $1,160.00 MXN</h2><p>Documento ilustrativo para capacitación.</p>');
    pdf = await pdfPage.pdf({ format: 'A4' }); await pdfPage.close();
    async function setup(driver = false) {
      const page = await browser.newPage({ viewport: driver ? { width: 430, height: 1000 } : { width: 1440, height: 1000 } });
      page.setDefaultTimeout(12000);
      await page.clock.setFixedTime(new Date('2026-10-05T15:00:00Z'));
      page.on('pageerror', error => { report.errors.push(error.message); console.error('UI error: ' + error.message) });
      await page.addInitScript(({ driver, actor }) => {
        localStorage.setItem(driver ? 'divoc_driver_token' : 'divoc_token', 'synthetic');
        if (!driver) localStorage.setItem('divoc_user', JSON.stringify(actor));
        Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition: (_ok, fail) => fail({ code: 1 }), watchPosition: () => 1, clearWatch: () => {} } });
      }, { driver, actor });
      await page.routeWebSocket('**/socket.io/**', socket => {
        socket.send('0' + JSON.stringify({ sid: 'training', upgrades: [], pingInterval: 60000, pingTimeout: 60000 }));
        socket.onMessage(message => { if (String(message).startsWith(`40/${driver ? 'driver' : 'ops'},`)) socket.send(`40/${driver ? 'driver' : 'ops'},` + JSON.stringify({ sid: 'training' })); });
      });
      await page.route('**/*', async route => {
        const req = route.request(), url = new URL(req.url()), p = url.pathname;
        if (p.startsWith('/socket.io/')) return route.abort();
        if (!p.startsWith('/api/')) {
          if (['ops.cdivoc.com', 'conductores.cdivoc.com'].includes(url.hostname)) return route.continue();
          return route.abort();
        }
        if (req.method() !== 'GET') report.interceptedCommands.push(p);
        let json = { data: [], meta: { total: 0, page: 1, totalPages: 1, openCount: 0, reservationRequestOpenCount: 0 } };
        if (p === '/api/auth/me') json = { user: driver ? { ...actor, name: 'Carlos Ejemplo', role: 'driver' } : actor };
        else if (p === '/api/dashboard/today') json = today();
        else if (p.includes('operations-gantt')) json = snapshot;
        else if (p.includes('calendar')) json = { events: [] };
        else if (p.includes('collections')) json = { collections: [] };
        else if (p === '/api/reservation-requests') json = { data: [request], meta: { total: 1, totalPages: 1 } };
        else if (p === '/api/reservation-requests/request-demo') json = { request };
        else if (p.endsWith('/notification-demo/claim')) { request.status = 'in_review'; request.notifications[0].status = 'in_progress'; json = { notification: request.notifications[0] }; }
        else if (p === '/api/quotations') json = { data: [quotation], meta: { total: 1, totalPages: 1 } };
        else if (p === '/api/quotations/calculate') json = { pricing };
        else if (p.endsWith('/pdf') || p.endsWith('/preview-pdf')) return route.fulfill({ contentType: 'application/pdf', body: pdf });
        else if (p === '/api/quotations/' + qid) json = { quotation };
        else if (p.endsWith('/access')) json = { accountId: null };
        else if (p === '/api/drivers') json = { data: snapshot.drivers, meta: { total: 3, totalPages: 1 } };
        else if (p === '/api/vehicles') json = { data: snapshot.vehicles, meta: { total: 3, totalPages: 1 } };
        else if (p === '/api/reservations') json = { data: [reservation], meta: { total: 1, totalPages: 1 } };
        else if (p.endsWith('/events')) json = { events: [] };
        else if (p.startsWith('/api/reservations/')) json = { reservation };
        else if (p === '/api/driver/me/trips') json = { trips: [trip] };
        else if (p === '/api/driver/me/profile') json = { profile: { id: 'driver-demo', name: 'Carlos Ejemplo', email: 'conductor@example.invalid', phone: null, license: 'EJEMPLO', licenseExpiry: '2027-12-31', status: 'available', modality: 'commission', rating: null, documents: null } };
        else if (p.startsWith('/api/driver/me/trips/')) {
          if (p.endsWith('/confirm')) trip.driverConfirmedAt = date;
          if (p.endsWith('/status')) { trip.operationalStatus = req.postDataJSON().status; trip.status = 'in_progress'; }
          json = { trip };
        }
        return route.fulfill({ json });
      });
      return page;
    }
    async function capture(page, name, region) {
      await page.evaluate(() => document.fonts.ready);
      assert(!/\$NaN|undefined/.test(await page.locator('body').innerText()), 'Invalid example data');
      if (region) await region.screenshot({ path: path.join(out, name + '.png') });
      else await page.screenshot({ path: path.join(out, name + '.png'), fullPage: true });
      report.captures.push({ name, route: new URL(page.url()).pathname, synthetic: true });
      console.log('Captured ' + name);
    }
    const page = await setup();
    await page.goto('https://ops.cdivoc.com/centro-control');
    await page.getByText('RSV-EJEMPLO-01', { exact: false }).first().waitFor();
    await capture(page, 'operacion-centro');
    await page.goto('https://ops.cdivoc.com/operaciones?view=gantt');
    await page.getByRole('region', { name: 'Gantt de operaciones' }).getByText('Carlos Ejemplo', { exact: true }).waitFor();
    await capture(page, 'operacion-gantt');
    await page.goto('https://ops.cdivoc.com/reservaciones?open=reservation-demo');
    await page.getByRole('button', { name: 'Asignar', exact: true }).click().catch(async error => { console.log((await page.locator('body').innerText()).slice(-10000)); throw error });
    await page.getByLabel('Chofer disponible', { exact: true }).selectOption('d0');
    await page.getByLabel('Unidad disponible', { exact: true }).selectOption('v0');
    await capture(page, 'operacion-asignacion', page.getByText('Asignar chofer y unidad', { exact: true }).locator('..'));
    await page.goto('https://ops.cdivoc.com/solicitudes');
    await page.getByRole('button').filter({ hasText: request.folio }).click();
    await page.getByRole('button', { name: 'Tomar solicitud', exact: true }).waitFor();
    await capture(page, 'comercial-solicitud');
    await page.getByRole('button', { name: 'Tomar solicitud', exact: true }).click();
    await page.getByRole('button', { name: 'Diseñar y cotizar', exact: true }).waitFor();
    await capture(page, 'comercial-en-revision');
    await page.goto('https://ops.cdivoc.com/cotizaciones/nueva');
    await page.getByLabel('Nombre del pasajero', { exact: false }).fill('Ana Ejemplo');
    await page.getByRole('button', { name: 'Agregar pasajero al servicio', exact: true }).click();
    await page.getByLabel('Empresa / cliente', { exact: true }).fill('Empresa de ejemplo');
    await capture(page, 'comercial-diseno');
    await page.goto('https://ops.cdivoc.com/cotizaciones?open=' + qid);
    await page.getByRole('button', { name: '2. Importes', exact: true }).click();
    await page.getByText('1,160.00', { exact: false }).first().waitFor();
    await capture(page, 'comercial-importes');
    await page.getByRole('button', { name: '3. Condiciones y envío', exact: true }).click();
    await capture(page, 'comercial-envio');
    await capture(page, 'comercial-publicar', page.getByRole('button', { name: 'Publicar PDF', exact: true }).locator('..'));
    await page.getByRole('button', { name: 'Registrar aceptación', exact: true }).click();
    await page.getByLabel('Evidencia de aceptación', { exact: false }).fill('Ana Ejemplo confirmó por WhatsApp la versión COT-EJEMPLO-01 por $1,160.00 MXN. Ejemplo de capacitación.');
    await capture(page, 'comercial-aceptacion', page.getByText('Registrar aceptación y generar reservación', { exact: true }).locator('..'));
    await page.close();
    const driver = await setup(true);
    await driver.goto('https://conductores.cdivoc.com/');
    await driver.getByRole('link', { name: 'Ver servicio', exact: true }).waitFor();
    await capture(driver, 'conductor-hoy');
    await driver.getByRole('link', { name: 'Ver servicio', exact: true }).click();
    await driver.getByRole('button', { name: 'Confirmar viaje', exact: true }).waitFor();
    await capture(driver, 'conductor-confirmar');
    trip.driverConfirmedAt = date; trip.operationalStatus = 'in_transit'; trip.status = 'in_progress';
    await driver.reload();
    await driver.getByRole('button', { name: 'Iniciar parada / Waiting Time', exact: true }).click();
    await driver.getByLabel('Concepto del Waiting Time', { exact: true }).fill('Parada solicitada por el pasajero');
    await capture(driver, 'conductor-espera');
    trip = { ...trip, operationalStatus: 'finishing', paymentType: 'credit' };
    await driver.reload();
    await driver.getByRole('button', { name: 'Completar servicio', exact: true }).waitFor();
    await capture(driver, 'conductor-completar');
    trip = { ...trip, paymentType: 'direct', directCollection: paymentFixture.directCollection };
    await driver.goto(`https://conductores.cdivoc.com/viaje/${trip.id}/cobro`);
    await driver.getByRole('heading', { name: 'Registrar Cobro', exact: true }).waitFor();
    await capture(driver, 'conductor-cobro');
    await driver.getByRole('button', { name: 'Cambiar', exact: true }).click();
    await driver.getByRole('radio', { name: 'Transferencia', exact: true }).check();
    await capture(driver, 'conductor-metodo');
    await driver.goto('https://conductores.cdivoc.com/perfil');
    await driver.getByRole('heading', { name: 'Mi perfil', exact: true }).waitFor();
    await driver.getByText('EJEMPLO', { exact: true }).waitFor();
    await capture(driver, 'conductor-perfil');
    await driver.close();
    assert.deepEqual(report.errors, []);
    fs.writeFileSync(path.join(out, 'capturas.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
