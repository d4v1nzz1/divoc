// Build @divoc/drivers first. All HTTP and websocket calls use isolated browser fixtures.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const production = process.env.VERIFY_DRIVER_PAYMENT_PRODUCTION === '1';
const origin = production ? 'https://conductores.cdivoc.com' : 'https://driver-payment.example.test';
const root = path.resolve(__dirname, '..');
const output = path.join(root, '.logs/driver-payment');
const tripId = '10000000-0000-4000-8000-000000000001';
const trip = {
  id: tripId, folio: 'DEMO-COBRO', passengerName: 'Pasajero de prueba', passengerPhone: null,
  pickup: 'Hotel', dropoff: 'Aeropuerto', scheduledAt: '2026-09-24T18:00:00Z', passengers: 1, luggage: 0,
  status: 'in_progress', operationalStatus: 'finishing', channel: 'phone', paymentType: 'direct',
  contractTypeSnapshot: 'without_service', vatRateSnapshot: 'standard_16', tipAllowedSnapshot: true,
  driverConfirmedAt: '2026-09-24T17:00:00Z', vehicle: null, client: null, service: null,
  stops: [], waitingTimeSessionType: null, waitingTimeSessionStartedAt: null, waitingTimeMarksCount: 0,
  directCollection: { quoteId: 'quote', quoteFolio: 'COT-DEMO', quotedAmount: '1000', waitingAmount: '0',
    waitingMarks: 0, subtotal: '1000', paymentMethod: 'cash', totalsByTipPercent: { 0: '1160', 10: '1276', 15: '1334', 20: '1392' } },
};

(async () => {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const errors = [];
  try {
    async function setup({ grouped = false, early = false, uncertain = false, completed = false } = {}) {
      const current = structuredClone(trip);
      if (grouped || early) Object.assign(current.directCollection, {
        segmentCount: 2,
        paymentBreakdown: [
          { paymentMethod: 'cash', totalsByTipPercent: { 0: '580' } },
          { paymentMethod: 'card_zettle', totalsByTipPercent: { 0: '580' } },
        ],
        segments: [1, 2].map(sequence => ({ id: String(sequence), folio: `TRAMO-${sequence}`, sequence, quotedAmount: '500', waitingAmount: '0' })),
      });
      if (early) current.earlyClosure = { remainingSegments: [{ id: '3', folio: 'TRAMO-3', sequence: 3 }] };
      if (completed) {
        current.service = { paidAt: '2026-09-24T18:00:00Z', paymentMethod: 'transfer', total: '1160' };
        current.operationalStatus = 'completed'; current.status = 'completed'; current.directCollection = null;
      }
      const calls = [];
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      page.on('pageerror', error => errors.push(error.message));
      page.setDefaultTimeout(10000);
      await page.addInitScript(() => {
        localStorage.setItem('divoc_driver_token', 'fixture');
        Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition: (_ok, fail) => fail({ code: 1 }), watchPosition: () => 1, clearWatch: () => {} } });
      });
      await page.routeWebSocket('**/socket.io/**', socket => {
        socket.send('0' + JSON.stringify({ sid: 'fixture', upgrades: [], pingInterval: 60000, pingTimeout: 60000 }));
        socket.onMessage(message => { if (String(message).startsWith('40/driver,')) socket.send('40/driver,' + JSON.stringify({ sid: 'driver' })); });
      });
      await page.route(`${origin}/**`, async route => {
        const pathname = new URL(route.request().url()).pathname;
        if (pathname === '/api/auth/me') return route.fulfill({ json: { user: { id: 'driver', name: 'Demo', role: 'driver', email: 'demo@example.test' } } });
        if (pathname.endsWith('/collect-payment')) {
          const payload = route.request().postDataJSON(); calls.push(payload);
          if (uncertain && calls.length === 1) return route.abort('failed');
          current.service = { paymentMethod: payload.paymentMethod || 'cash', paidAt: '2026-09-24T18:00:00Z', total: '1160' };
          current.operationalStatus = 'completed'; current.status = 'completed'; current.directCollection = null;
          return route.fulfill({ status: 201, json: { trip: current } });
        }
        if (pathname === '/api/driver/me/trips') return route.fulfill({ json: { trips: [current] } });
        if (pathname.startsWith('/api/driver/me/trips/')) return route.fulfill({ json: { trip: current } });
        if (pathname.startsWith('/api/')) return route.fulfill({ json: {} });
        if (production) return route.continue();
        const file = pathname.startsWith('/assets/') || pathname.endsWith('.svg') ? pathname.slice(1) : 'index.html';
        return route.fulfill({ path: path.join(root, 'apps/divoc-drivers/dist', file),
          contentType: file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.svg') ? 'image/svg+xml' : 'text/html' });
      });
      await page.goto(`${origin}/viaje/${tripId}/cobro${early ? '?cierre=anticipado' : ''}`);
      await page.getByRole('heading', { name: early ? 'Finalizar servicio' : 'Registrar Cobro' }).waitFor();
      return { page, calls };
    }
    async function choose(page, name) {
      await page.getByRole('button', { name: 'Cambiar', exact: true }).click();
      await page.getByRole('radio', { name, exact: true }).check();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    }
    async function confirm(page) {
      await page.getByRole('button', { name: /^Confirmar cobro/ }).click();
      await page.waitForURL(`${origin}/viaje/${tripId}`);
    }

    const changed = await setup();
    await choose(changed.page, 'Tarjeta (Zettle)');
    await changed.page.getByText('Cobrar con: Tarjeta (Zettle)', { exact: true }).waitFor();
    assert.equal(changed.calls.length, 0, 'Selecting a method must not persist a payment');
    await changed.page.screenshot({ path: path.join(output, 'change-method-mobile.png'), fullPage: true });
    await confirm(changed.page);
    assert.equal(changed.calls[0].paymentMethod, 'card_zettle');
    assert.equal(changed.calls[0].paymentMethodChangeReason, 'Solicitud del pasajero');

    const unchanged = await setup();
    await choose(unchanged.page, 'Transferencia');
    await unchanged.page.getByRole('button', { name: 'Conservar lo pactado' }).click();
    await confirm(unchanged.page);
    assert.equal(unchanged.calls[0].paymentMethod, undefined);

    const grouped = await setup({ grouped: true });
    await choose(grouped.page, 'Transferencia');
    await grouped.page.getByText('Seleccione el método para todo este cobro (2 tramos).', { exact: true }).waitFor();
    await confirm(grouped.page);
    assert.equal(grouped.calls[0].paymentMethod, 'transfer');

    const early = await setup({ early: true });
    await choose(early.page, 'Efectivo');
    assert.equal(await early.page.getByRole('button', { name: /^Confirmar cobro/ }).isDisabled(), true);
    await early.page.getByLabel('Motivo del cierre anticipado').fill('El pasajero solicita finalizar');
    await early.page.getByRole('checkbox').check();
    await confirm(early.page);
    assert.equal(early.calls[0].paymentMethod, 'cash');
    assert.equal(early.calls[0].earlyClosureReason, 'El pasajero solicita finalizar');

    const retry = await setup({ uncertain: true });
    await choose(retry.page, 'Transferencia');
    await retry.page.getByRole('button', { name: /^Confirmar cobro/ }).click();
    await retry.page.getByRole('alert').waitFor();
    assert.equal(await retry.page.getByRole('radio', { name: 'Efectivo', exact: true }).isDisabled(), true);
    await retry.page.getByRole('button', { name: 'Verificar cobro registrado' }).click();
    await retry.page.waitForURL(`${origin}/viaje/${tripId}`);
    assert.deepEqual(retry.calls[0], retry.calls[1]);

    const closed = await setup({ completed: true });
    await closed.page.getByText('Cobro registrado', { exact: true }).waitFor();
    assert.equal(await closed.page.getByRole('button', { name: 'Cambiar', exact: true }).count(), 0);
    assert.deepEqual(errors, []);
    console.log('PASS: change, revert, all segments, early closure, uncertain retry, and closed receipt (mobile).');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
