// Isolated browser regression: all API and socket traffic is intercepted.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const base = process.env.OPS_URL || 'http://127.0.0.1:5186';
const output = path.resolve(__dirname, '../.logs/ops-assistant');
fs.mkdirSync(output, { recursive: true });
const quoteId = '11111111-1111-4111-8111-111111111111';
const passengerId = '22222222-2222-4222-8222-222222222222';
const corpId = '33333333-3333-4333-8333-333333333333';
const tripId = '44444444-4444-4444-8444-444444444444';
const paged = data => ({ data, meta: { page: 1, limit: 100, total: data.length, totalPages: 1, openCount: 0, reservationRequestOpenCount: 0 } });
const group = { id: corpId, name: 'CORP DEMO', systemKey: null, rates: [{ vehicleClass: 'sedan', serviceType: 'local_cd_juarez', currency: 'MXN', amount: '900' }] };
const reservations = [
  { scheduledAt: '2026-10-02T14:00:00.000Z', requestedVehicleClass: 'sedan' },
  { scheduledAt: '2026-10-04T01:00:00.000Z', requestedVehicleClass: '' },
].map(row => ({ ...row, pickup: 'Hotel de prueba, Ciudad Juárez', dropoff: 'Planta de prueba, Ciudad Juárez', passengerKeys: [passengerId], passengers: 1, luggage: 0, category: 'local', waitingHours: 0, paymentType: 'direct' }));
const draft = { clientId: null, customerName: 'Contacto de prueba', customerEmail: 'contacto@example.test', customerPhone: '6561234567', customerCompany: '', channel: 'phone', paymentType: 'direct', paymentMethod: 'transfer', validUntil: '2026-10-09T18:00:00.000Z', servicePercent: 0, vatPercent: 16, inclusions: '', exclusions: '', paymentConditions: '', discount: { type: 'none', value: 0, reason: '' }, tolls: 0, pets: 0, floorFee: 0, additionalPurchases: 0,
  segments: reservations.map((row, i) => ({ key: i ? tripId : quoteId, pickup: row.pickup, dropoff: row.dropoff, scheduledAt: row.scheduledAt, passengers: 1, vehicleClass: 'sedan', amount: 900 })),
  serviceDesign: { passengers: [{ key: passengerId, name: 'Pasajero de prueba' }], reservations, rateGroupId: corpId, directCollectionMode: 'per_segment' },
};
const quotation = { id: quoteId, folio: 'COT-PRUEBA', revision: 1, state: 'draft', draft, history: [] };
const today = { afterHoursTrips: [], morningTrips: [{ id: tripId, folio: 'RSV-PRUEBA', status: 'confirmed', driver: null, vehicle: null }], afternoonTrips: [], kpis: { pendingCollectionCount: 1 }, alerts: { auto: [{ id: 'auto-invoices-overdue', message: 'Factura pendiente $500', severity: 'urgent' }], manual: [] } };

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    for (const width of [1440, 390]) {
      for (const role of ['admin', 'ops', 'coordinador']) {
        const page = await browser.newPage({ viewport: { width, height: 1000 } });
        page.setDefaultTimeout(20000);
        console.log(`START ${role} ${width}px`);
        const errors = [], writes = [];
        let failSources = false;
        page.on('pageerror', error => errors.push(error.message));
        await page.addInitScript(role => {
          localStorage.setItem('divoc_token', 'fixture');
          localStorage.setItem('divoc_user', JSON.stringify({ id: 'actor', name: 'Equipo de prueba', email: 'ops@example.test', role }));
        }, role);
        await page.route('**/socket.io/**', route => route.abort());
        await page.routeWebSocket('**/*', socket => socket.close());
        await page.route('**/api/**', async route => {
          const request = route.request(), url = new URL(request.url());
          if (request.method() !== 'GET') writes.push({ path: url.pathname, body: request.postDataJSON() });
          let json = paged([]);
          if (url.pathname === '/api/auth/me') json = { user: { id: 'actor', name: 'Equipo de prueba', email: 'ops@example.test', role } };
          if (url.pathname === '/api/dashboard/today') {
            if (failSources) return route.fulfill({ status: 503, json: { error: 'Fallo de prueba' } });
            json = today;
          }
          if (url.pathname === '/api/rate-groups') json = paged([group]);
          if (url.pathname === `/api/rate-groups/${corpId}`) json = { group };
          if (url.pathname === `/api/quotations/${quoteId}`) json = { quotation };
          if (url.pathname === '/api/quotations' && request.method() === 'GET') json = paged([{ id: quoteId, folio: 'COT-PRUEBA', state: 'draft' }]);
          if (url.pathname === '/api/quotations' && request.method() === 'POST') return route.fulfill({ status: 503, json: { error: 'Guardado interceptado para prueba' } });
          return route.fulfill({ json });
        });
        await page.goto(`${base}/cotizaciones/nueva?edit=${quoteId}`);
        const pending = page.getByRole('region', { name: 'Pendientes del itinerario' });
        await pending.waitFor();
        assert.match(await pending.innerText(), /19:00/);
        assert.match(await pending.innerText(), /tipo de vehículo/);
        assert.equal(await pending.getByRole('button', { name: 'Completar tramo' }).count(), 1);
        await page.getByRole('button', { name: /Abrir Asistente DIVOC/ }).click();
        let dialog = page.getByRole('dialog', { name: 'Asistente DIVOC' });
        await dialog.waitFor();
        assert.match(await dialog.innerText(), /Seleccione el tipo de vehículo/);
        await page.screenshot({ path: path.join(output, `${role}-${width}-assistant.png`) });
        await dialog.getByRole('button', { name: 'Completar tramo' }).click();
        await page.locator('#segment-vehicleClass').waitFor();
        console.log('Opened missing vehicle');
        assert.equal(await page.locator('#segment-vehicleClass').evaluate(element => element === document.activeElement), true);
        await page.getByRole('button', { name: 'Guardar tramo', exact: true }).click();
        assert.equal(await page.locator('#segment-vehicleClass').count(), 1, 'Missing vehicle must keep the editor open');
        await page.locator('#segment-vehicleClass').selectOption('sedan');
        await page.getByRole('button', { name: 'Guardar tramo', exact: true }).click();
        await pending.waitFor({ state: 'detached' });
        console.log('Corrected segment');
        // Completing a local field performs no API mutation.
        assert.deepEqual(writes, []);
        await page.getByRole('button', { name: 'Guardar diseño y cotizar' }).click();
        await page.getByText('Guardado interceptado para prueba', { exact: true }).waitFor();
        console.log('Verified save guard');
        assert.equal(writes.length, 1);
        assert.equal(writes[0].body.draft.serviceDesign.reservations[1].requestedVehicleClass, 'sedan');
        assert.equal(writes[0].body.draft.segments[1].amount, 900);
        await page.getByRole('button', { name: /Abrir Asistente DIVOC/ }).click();
        dialog = page.getByRole('dialog', { name: 'Asistente DIVOC' });
        await dialog.getByRole('button', { name: /Mis pendientes/ }).click();
        await dialog.getByText('Falta asignar chofer y unidad.', { exact: true }).waitFor();
        assert.equal((await dialog.innerText()).includes('Factura pendiente $500'), role !== 'coordinador');
        assert.equal((await dialog.innerText()).includes('Cobros pendientes'), role !== 'coordinador');
        assert.match(await dialog.innerText(), /COT-PRUEBA/);
        // Navigate through the real menu: the old design must unregister its tasks.
        await page.keyboard.press('Escape');
        await page.getByRole('link', { name: 'Cotizaciones', exact: true }).click();
        await page.getByRole('button', { name: /Abrir Asistente DIVOC/ }).click();
        dialog = page.getByRole('dialog', { name: 'Asistente DIVOC' });
        await dialog.getByRole('button', { name: /¿Qué falta aquí/ }).click();
        assert.match(await dialog.innerText(), /revisión de campos está disponible/);
        await dialog.getByRole('button', { name: /Mis pendientes/ }).click();
        failSources = true;
        await dialog.getByRole('button', { name: 'Actualizar pendientes' }).click();
        await dialog.getByRole('alert').waitFor();
        assert.match(await dialog.getByRole('alert').innerText(), /incompleta/);
        assert.deepEqual(errors, []);
        console.log(`PASS ${role} ${width}px: missing field, focus, correction, save payload, permissions, cleanup, source failure`);
        await page.close();
      }
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
