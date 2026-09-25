// All API calls are intercepted. --production uses the published JS/CSS only.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const production = process.argv.includes('--production');
const origin = production ? 'https://ops.cdivoc.com' : 'https://gantt.example.test';
const root = path.resolve(__dirname, '..');
const out = path.join(root, '.logs/gantt');
const iso = hour => `2026-09-25T${hour}:00-06:00`;
const names = ['Federico', 'Franco', 'José Carlos', 'Alberto', 'Fernando', 'Edgar', 'Adilene', 'Isaac', 'Josafat', 'Ilich'];
const vehicles = names.map((_, i) => ({ id: `v${i}`, plate: `DIV-${100 + i}`, brand: ['Kia', 'Lexus', 'Nissan', 'Mercedes'][i % 4], model: ['Sorento', 'RX', 'Sentra', 'Sprinter'][i % 4], status: 'available', photoId: null }));
const trips = names.flatMap((name, i) => [0, 1, 2].map(j => ({
  id: `t${i}-${j}`, folio: `RSV-${i}-${j}`, passengerName: `${name} · Pasajero demo`, passengers: 2,
  pickup: ['Courtyard CJS', 'Marriott ELP', 'Hilton Garden'][j], dropoff: ['Cardinal Health', 'Flex B3', 'Aeropuerto CJS'][j],
  clientName: 'Empresa demo', driverId: `d${i}`, vehicleId: `v${i}`, status: 'assigned',
  operationalStatus: ['assigned', 'en_route_pickup', 'in_transit'][j], startAt: iso(`${String(5 + j * 3).padStart(2, '0')}:${i % 2 ? '30' : '00'}`),
  endAt: iso(`${String(6 + j * 3).padStart(2, '0')}:${i % 2 ? '30' : '00'}`), estimated: j === 2, startedAt: null, completedAt: null,
})));
trips.push({ ...trips[0], id: 'overlap', folio: 'RSV-CONFLICT', startAt: iso('05:30'), endAt: iso('06:30') });
trips.push({ ...trips[0], id: 'unassigned', folio: 'RSV-SIN-ASIGNAR', driverId: null, vehicleId: null, status: 'confirmed' });
const snapshot = { date: '2026-09-25', from: iso('00:00'), toExclusive: '2026-09-26T00:00:00-06:00', generatedAt: iso('08:00'),
  drivers: names.map((name, i) => ({ id: `d${i}`, name, status: 'available', licenseExpiry: null })), vehicles, trips,
  blocks: [{ id: 'p', label: 'Entrega · Taller', driverId: 'd2', vehicleId: null, startAt: iso('07:00'), endAt: iso('08:00') }],
};
const detail = { id: 't0-1', folio: 'RSV-0-1', passengerName: 'Pasajero demo', passengers: 2, luggage: 0, channel: 'phone',
  paymentType: 'credit', pickup: 'Marriott ELP', dropoff: 'Flex B3', scheduledAt: iso('08:00'), scheduledEndAt: iso('09:00'),
  status: 'assigned', operationalStatus: 'assigned', driver: null, vehicle: null, client: null, passenger: null,
  service: null, itinerary: { id: 'i', folio: 'ITN-1', segmentCount: 1 }, itinerarySequence: 1, requestDraft: false,
  waitingTimeMarksCount: 0, waitingTimeTotalMarksCount: 0, stops: [], passengerAssignments: [], createdAt: iso('00:00'),
};
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    for (const mobile of [false, true]) {
      const page = await browser.newPage({ viewport: mobile ? { width: 390, height: 844 } : { width: 1600, height: 1000 } });
      page.setDefaultTimeout(15000);
      await page.clock.setFixedTime(new Date(iso('08:00')));
      const errors = []; let requests = 0, fail = false, opsSocket;
      page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(() => {
        localStorage.setItem('divoc_token', 'synthetic');
        localStorage.setItem('divoc_user', JSON.stringify({ id: 'test', name: 'Admin demo', email: 'test@example.invalid', role: 'admin' }));
      });
      await page.route('**/socket.io/**', r => r.abort());
      await page.routeWebSocket('**/socket.io/**', socket => {
        opsSocket = socket;
        socket.send('0' + JSON.stringify({ sid: 'gantt-fixture', upgrades: [], pingInterval: 60000, pingTimeout: 60000 }));
        socket.onMessage(message => { if (String(message).startsWith('40/ops,')) socket.send('40/ops,' + JSON.stringify({ sid: 'ops-fixture' })); });
      });
      await page.route(`${origin}/**`, async route => {
        const url = new URL(route.request().url()), p = url.pathname;
        if (p === '/api/dashboard/operations-gantt') {
          requests++;
          if (fail) return route.fulfill({ status: 503, json: { error: 'Prueba de recuperación' } });
          const date = url.searchParams.get('date');
          return route.fulfill({ json: { ...snapshot, date, from: `${date}T00:00:00-06:00`, toExclusive: date === snapshot.date ? snapshot.toExclusive : '2026-09-27T00:00:00-06:00', trips: date === snapshot.date ? snapshot.trips : [] } });
        }
        if (p.endsWith('/events')) return route.fulfill({ json: { events: [] } });
        if (/^\/api\/reservations\//.test(p)) return route.fulfill({ json: { reservation: detail } });
        if (p.startsWith('/api/')) return route.fulfill({ json: { data: [], meta: { total: 0, totalPages: 1, openCount: 0, reservationRequestOpenCount: 0 } } });
        if (production) return route.continue();
        const file = p.startsWith('/assets/') || p.endsWith('.svg') ? p.slice(1) : 'index.html';
        return route.fulfill({ path: path.join(root, 'apps/divoc-ops/dist', file), contentType: file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.svg') ? 'image/svg+xml' : 'text/html' });
      });
      await page.goto(`${origin}/operaciones?view=gantt`);
      const gantt = page.getByRole('region', { name: 'Gantt de operaciones' });
      await gantt.getByText('Federico', { exact: true }).waitFor();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      await page.screenshot({ path: path.join(out, `${production ? 'published' : 'local'}-${mobile ? 'mobile' : 'desktop'}.png`), fullPage: true });
      await page.getByLabel('Buscar en Gantt').fill('Franco');
      assert.equal(await gantt.getByRole('button', { name: /^RSV-/ }).count(), 3);
      await page.getByLabel('Buscar en Gantt').fill('');
      await page.getByLabel('Estado del servicio').selectOption('conflict');
      assert.equal(await gantt.getByRole('button', { name: /^RSV-/ }).count(), 2);
      await page.getByLabel('Estado del servicio').selectOption('all');
      await page.getByLabel('Escala del Gantt').selectOption('15');
      await page.getByLabel('Escala del Gantt').selectOption('30');
      const scroller = page.getByLabel('Cronograma desplazable');
      await scroller.evaluate(el => { el.scrollLeft = 1000; });
      const before = await scroller.evaluate(el => el.scrollLeft);
      const nextResponse = page.waitForResponse(r => r.url().includes('/dashboard/operations-gantt'));
      await page.getByLabel('Actualizar Gantt', { exact: true }).click(); await nextResponse;
      assert.equal(await scroller.evaluate(el => el.scrollLeft), before);
      const liveResponse = page.waitForResponse(r => r.url().includes('/dashboard/operations-gantt'));
      opsSocket.send('42/ops,' + JSON.stringify(['entity:changed', { eventId: `gantt-${mobile}`, entity: 'reservation', entityId: 't0-1', operation: 'updated', topics: ['reservations', 'dashboard'], occurredAt: iso('08:00') }]));
      await liveResponse;
      assert.equal(await scroller.evaluate(el => el.scrollLeft), before);
      const btn = gantt.getByRole('button', { name: /^RSV-0-1 ·/ });
      await btn.evaluate(el => el.click());
      await page.getByRole('complementary', { name: 'Detalle del servicio' }).waitFor();
      await page.getByText('Pasajero demo', { exact: true }).first().waitFor();
      await page.keyboard.press('Escape');
      const nextDay = page.waitForResponse(r => r.url().includes('date=2026-09-26'));
      await page.getByRole('button', { name: 'Día siguiente' }).click();
      await nextDay;
      assert.equal(await gantt.getByRole('button', { name: /^RSV-/ }).count(), 0);
      await page.getByRole('button', { name: 'Hoy', exact: true }).click();
      await gantt.getByRole('button', { name: /^RSV-0-1 ·/ }).waitFor();
      fail = true;
      await page.getByLabel('Actualizar Gantt', { exact: true }).click();
      await page.getByRole('alert').filter({ hasText: 'No se pudo actualizar la agenda' }).waitFor({ timeout: 25000 });
      assert.equal(await gantt.getByRole('button', { name: /^RSV-/ }).count(), 32);
      fail = false;
      await page.getByRole('button', { name: 'Reintentar', exact: true }).click();
      await page.getByRole('alert').filter({ hasText: 'No se pudo actualizar la agenda' }).waitFor({ state: 'hidden' });
      assert.deepEqual(errors, []);
      await page.getByRole('button', { name: 'Cola operativa', exact: true }).click();
      await page.getByRole('region', { name: 'Cola operativa', exact: true, includeHidden: true }).waitFor({ state: 'attached' });
      await page.getByRole('button', { name: 'Gantt', exact: true }).click();
      await gantt.getByText('Federico', { exact: true }).waitFor();
      assert(requests >= 4);
      console.log(`PASS ${mobile ? 'mobile' : 'desktop'}: rendering, search, overlaps, scale, refresh, live update, detail, date, recovery, queue navigation`);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
