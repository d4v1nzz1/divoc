// Build @divoc/drivers. Browser fixtures intercept every API call, including --production.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const origin = 'https://conductores.cdivoc.com';
const root = path.resolve(__dirname, '..');
const production = process.argv.includes('--production');
const trip = {
  id: '10000000-0000-4000-8000-000000000001', folio: 'RSV-202609-000252', passengerName: 'María Gamez', passengerPhone: null,
  pickup: 'Four Points by Sheraton Ciudad Juárez, Partido Díaz, Sicomoros, Juárez, Chih.',
  dropoff: 'Aeropuerto Internacional de El Paso (ELP), Convair Rd, El Paso, Texas, EE. UU.',
  scheduledAt: '2026-09-19T16:00:00Z', passengers: 1, luggage: 1, notes: null, status: 'assigned', operationalStatus: 'assigned', channel: 'b2b',
  startedAt: null, completedAt: null, paymentType: 'credit', tipAllowedSnapshot: true, contractTypeSnapshot: 'standard', vatRateSnapshot: 0.16,
  driverConfirmedAt: '2026-09-19T14:00:00Z', vehicle: { id: 'vehicle-1', brand: 'Kia', model: 'Forte', year: 2021, color: 'Blanca', plate: 'DUN195C', capacity: 3 },
  client: { id: 'client-1', name: 'Cliente de prueba', commercialName: null, phone: null, tipAllowed: true }, service: null,
  waitingTimeSessionType: null, waitingTimeSessionStartedAt: null, waitingTimeMarksCount: 0, stops: [],
};

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const output = path.join(root, '.logs/driver-design', String(Date.now()));
  fs.mkdirSync(output, { recursive: true });
  const errors = [];
  try {
    async function setup({ trips = [structuredClone(trip)], initialPath = '/', failList = false, failDetail = false, failStatus = false, failContact = false, failConfirm = false, failStop = false } = {}) {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      await page.clock.setFixedTime(new Date('2026-09-19T15:44:00Z'));
      page.setDefaultTimeout(10000);
      page.setDefaultNavigationTimeout(30000);
      page.on('pageerror', error => errors.push(error.message));
      await page.addInitScript(() => {
        localStorage.setItem('divoc_driver_token', 'synthetic');
        Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition: (_ok, fail) => fail({ code: 1 }), watchPosition: () => 1, clearWatch: () => {} } });
      });
      await page.routeWebSocket('**/socket.io/**', socket => {
        socket.send('0' + JSON.stringify({ sid: 'synthetic-engine', upgrades: [], pingInterval: 60000, pingTimeout: 60000 }));
        socket.onMessage(message => { if (String(message).startsWith('40/driver,')) socket.send('40/driver,' + JSON.stringify({ sid: 'synthetic-driver' })); });
      });
      const calls = { status: [], contacts: 0, confirms: 0, stops: 0 };
      let listFailures = failList ? 100 : 0, detailFailures = failDetail ? 100 : 0;
      let statusFailures = failStatus ? 1 : 0, contactFailures = failContact ? 1 : 0, confirmFailures = failConfirm ? 1 : 0, stopFailures = failStop ? 1 : 0;
      await page.route(`${origin}/**`, async request => {
        const pathname = new URL(request.request().url()).pathname;
        const method = request.request().method();
        if (pathname === '/api/auth/me') return request.fulfill({ json: { user: { id: 'driver-test', name: 'Fernando Cano', role: 'driver', email: 'test@example.invalid' } } });
        if (pathname === '/api/driver/me/trips') {
          if (listFailures-- > 0) return request.fulfill({ status: 503, json: { error: 'Synthetic list failure' } });
          return request.fulfill({ json: { trips } });
        }
        if (pathname === '/api/driver/me/profile') return request.fulfill({ json: { profile: { id: 'driver-test', name: 'Fernando Cano', phone: null, email: 'test@example.invalid', license: 'DEMO', licenseExpiry: null, status: 'available', modality: 'commission', rating: null, documents: null } } });
        if (pathname.startsWith('/api/driver/me/trips/')) {
          const current = trips.find(value => pathname.split('/')[5] === value.id);
          if (!current) return request.fulfill({ status: 404, json: { error: 'Not found' } });
          if (method === 'GET') {
            if (detailFailures-- > 0) return request.fulfill({ status: 503, json: { error: 'Synthetic detail failure' } });
            return request.fulfill({ json: { trip: current } });
          }
          if (pathname.endsWith('/status')) {
            const body = request.request().postDataJSON(); calls.status.push(body);
            if (statusFailures-- > 0) return request.fulfill({ status: 503, json: { error: 'Synthetic status failure' } });
            current.operationalStatus = body.status;
            current.status = body.status === 'completed' ? 'completed' : 'in_progress';
            current.waitingTimeSessionType = body.status === 'waiting' ? 'in_transit' : null;
            current.waitingTimeSessionStartedAt = body.status === 'waiting' ? '2026-09-19T15:43:00Z' : null;
            current.waitingTimeMarksCount = body.status === 'waiting' ? 2 : 0;
          } else if (pathname.endsWith('/contact')) {
            calls.contacts++;
            if (contactFailures-- > 0) return request.fulfill({ status: 503, json: { error: 'Synthetic contact failure' } });
            return request.fulfill({ json: { event: { id: 'synthetic', createdAt: '2026-09-19T15:44:00Z' } } });
          } else if (pathname.endsWith('/confirm')) {
            calls.confirms++;
            if (confirmFailures-- > 0) return request.fulfill({ status: 503, json: { error: 'Synthetic confirm failure' } });
            current.driverConfirmedAt = '2026-09-19T15:44:00Z';
          } else if (pathname.includes('/stops/')) {
            calls.stops++;
            if (stopFailures-- > 0) return request.fulfill({ status: 503, json: { error: 'Synthetic stop failure' } });
            current.stops.find(stop => stop.id === pathname.split('/').at(-1)).status = request.request().postDataJSON().status;
          } else throw new Error(`Unexpected mutation: ${pathname}`);
          return request.fulfill({ json: { trip: current } });
        }
        if (pathname.startsWith('/api/')) return request.fulfill({ json: {} });
        if (production) return request.continue();
        const file = pathname.startsWith('/assets/') || pathname.endsWith('.svg') ? pathname.slice(1) : 'index.html';
        const local = path.join(root, 'apps/divoc-drivers/dist', file);
        return request.fulfill({ path: local, contentType: file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.svg') ? 'image/svg+xml' : 'text/html' });
      });
      await page.goto(origin + initialPath);
      return { page, calls, trips, recover: () => { listFailures = 0; detailFailures = 0; } };
    }
    async function fit(page) {
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) {
        console.log(await page.evaluate(() => [...document.querySelectorAll('body *')].filter(node => node.getBoundingClientRect().right > innerWidth + 1).map(node => ({ tag: node.tagName, class: node.className, right: node.getBoundingClientRect().right, text: node.textContent.slice(0, 80) })).slice(-12)));
        await page.screenshot({ path: path.join(output, 'overflow.png'), fullPage: true });
      }
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'Content must fit viewport');
    }
    const main = await setup({ failStatus: true, failContact: true });
    const page = main.page;
    await page.getByText('1 servicio programado', { exact: true }).waitFor();
    await page.getByText('En vivo', { exact: true }).waitFor();
    assert.equal(await page.locator('.upcoming-count').innerText(), '0');
    assert.equal(new URL(await page.getByRole('link', { name: 'Abrir navegación' }).getAttribute('href')).searchParams.get('q'), trip.pickup);
    for (const width of [320, 390, 430, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 }); await fit(page);
      if ([390, 1280].includes(width)) { await page.setViewportSize({ width, height: 1200 }); await fit(page); await page.screenshot({ path: path.join(output, `hoy-${width}.png`), fullPage: true }); }
    }
    await page.getByRole('link', { name: 'Ver servicio', exact: true }).click();
    await page.getByRole('heading', { name: trip.passengerName, exact: true }).waitFor();
    await page.getByText('En vivo', { exact: true }).waitFor();
    assert.equal(await page.locator('.trip-progress [aria-current=step]').innerText(), 'Asignado');
    assert.equal(await page.getByText('Disponible para iniciar', { exact: false }).count(), 0);
    assert.equal(await page.getByText('Tiempo de espera', { exact: true }).count(), 0);
    for (const width of [320, 390, 430, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 }); await fit(page);
      if ([390, 1280].includes(width)) { await page.setViewportSize({ width, height: 1200 }); await fit(page); await page.evaluate(() => scrollTo(0, 0)); await page.screenshot({ path: path.join(output, `tramo-${width}.png`), fullPage: true }); }
    }
    await page.getByRole('button', { name: 'Registrar contacto con pasajero', exact: true }).click();
    await page.getByRole('alert').filter({ hasText: 'No se pudo registrar el contacto' }).waitFor();
    await page.getByRole('button', { name: 'Registrar contacto con pasajero', exact: true }).click();
    await page.getByRole('button', { name: 'Registrar contacto con pasajero', exact: true }).waitFor({ state: 'detached' });
    assert.equal(main.calls.contacts, 2);
    await page.getByRole('button', { name: 'En camino al punto', exact: true }).click();
    await page.getByRole('alert').filter({ hasText: 'El estado sigue como estaba' }).waitFor();
    assert.equal(await page.locator('.trip-progress [aria-current=step]').innerText(), 'Asignado');
    await page.getByRole('button', { name: 'Reintentar', exact: true }).click();
    await page.getByRole('button', { name: 'En Punto', exact: true }).click();
    await page.getByRole('button', { name: 'Pasajero a bordo', exact: true }).click();
    await page.getByRole('button', { name: 'Iniciar tránsito', exact: true }).click();
    await page.getByRole('button', { name: 'Iniciar parada / Waiting Time', exact: true }).click();
    await page.getByLabel('Concepto del Waiting Time').fill('Parada solicitada por pasajero');
    await page.getByRole('button', { name: 'Iniciar Waiting Time', exact: true }).click();
    await page.getByText('2 marcas registradas en bitácora', { exact: true }).waitFor();
    assert.equal(main.calls.status.at(-1).reason, 'Parada solicitada por pasajero');
    await page.getByRole('button', { name: 'Reanudar tránsito', exact: true }).click();
    await page.getByRole('button', { name: 'Finalizar recorrido', exact: true }).click();
    await page.getByRole('button', { name: 'Completar servicio', exact: true }).click();
    await page.getByText('Servicio completado', { exact: true }).waitFor();
    assert.equal(await page.locator('.trip-progress [aria-current=step]').innerText(), 'Finalizado');
    assert.equal(await page.locator('.trip-action-dock').count(), 0);
    await page.close();

    const confirm = await setup({ trips: [{ ...trip, driverConfirmedAt: null }], failConfirm: true });
    await confirm.page.getByRole('button', { name: 'Confirmar', exact: true }).click();
    await confirm.page.getByRole('alert').waitFor();
    assert.equal(new URL(confirm.page.url()).pathname, '/');
    await confirm.page.getByRole('button', { name: 'Reintentar', exact: true }).click();
    await confirm.page.getByRole('button', { name: 'Confirmar', exact: true }).waitFor({ state: 'detached' });
    assert.equal(confirm.calls.confirms, 2);
    await confirm.page.close();

    for (const scenario of [{ trips: [] }, { failList: true }, { failDetail: true, initialPath: `/viaje/${trip.id}` }]) {
      const { page, recover } = await setup(scenario);
      if (!scenario.failList && !scenario.failDetail) await page.getByText('Sin viajes por hoy', { exact: true }).waitFor();
      else { await page.getByRole('button', { name: 'Reintentar', exact: true }).waitFor(); recover(); await page.getByRole('button', { name: 'Reintentar', exact: true }).click(); await page.getByText(trip.passengerName, { exact: true }).first().waitFor(); }
      await fit(page); await page.close();
    }
    const multiple = await setup({ trips: [
      { ...trip, id: 'pending', scheduledAt: '2026-09-19T17:00:00Z' },
      { ...trip, id: 'active', passengerName: 'Pasajero activo', operationalStatus: 'in_transit', status: 'in_progress' },
      { ...trip, id: 'tomorrow', scheduledAt: '2026-09-20T17:00:00Z' },
      { ...trip, id: 'closed', status: 'completed', operationalStatus: 'completed' },
      { ...trip, id: 'cancelled', status: 'cancelled', operationalStatus: 'cancelled' },
    ] });
    await multiple.page.locator('.trip-featured').waitFor();
    assert((await multiple.page.locator('.trip-featured').innerText()).includes('Pasajero activo'));
    assert.equal(await multiple.page.locator('.upcoming-count').innerText(), '1');
    assert.equal(await multiple.page.locator('.trip-card').count(), 4);
    await multiple.page.getByRole('link', { name: /Próximos servicios/ }).click();
    await multiple.page.getByRole('heading', { name: 'Próximos viajes', exact: true }).waitFor();
    await fit(multiple.page); await multiple.page.close();

    for (const data of [
      { ...trip, vehicle: null, passengerName: 'NombreMuyLargoSinEspaciosParaValidarLaPantalla', passengerPhone: '+16505550123', notes: 'Nota existente del servicio', client: { ...trip.client, tipAllowed: false } },
      { ...trip, operationalStatus: 'finishing', status: 'in_progress', paymentType: 'direct', directCollectionDeferred: false },
      { ...trip, operationalStatus: 'finishing', status: 'in_progress', paymentType: 'direct', directCollectionDeferred: true },
      { ...trip, operationalStatus: 'cancelled', status: 'cancelled' },
    ]) {
      const { page } = await setup({ trips: [data], initialPath: `/viaje/${trip.id}` });
      await page.getByRole('heading', { name: data.passengerName, exact: true }).waitFor();
      await page.setViewportSize({ width: 320, height: 800 }); await fit(page);
      if (!data.vehicle) { assert.equal(await page.locator('.service-vehicle').count(), 0); await page.getByText('Este cliente no permite propina', { exact: true }).waitFor(); assert.equal(await page.getByRole('link', { name: data.passengerPhone }).getAttribute('href'), `tel:${data.passengerPhone}`); }
      if (data.operationalStatus === 'finishing') await page.getByRole('button', { name: data.directCollectionDeferred ? 'Completar tramo y continuar' : 'Registrar Cobro', exact: true }).waitFor();
      if (data.operationalStatus === 'cancelled') assert.equal(await page.locator('.trip-action-dock').count(), 0);
      await page.close();
    }
    const stops = [0, 1, 2].map(index => ({ id: `stop-${index}`, sequence: index + 1, address: `Parada de prueba ${index + 1}`, plannedAt: trip.scheduledAt, status: 'planned', pickups: [], dropoffs: [] }));
    const multiStop = await setup({ trips: [{ ...trip, operationalStatus: 'in_transit', status: 'in_progress', stops }], initialPath: `/viaje/${trip.id}`, failStop: true });
    await multiStop.page.getByRole('button', { name: 'Llegué a la parada', exact: true }).click();
    await multiStop.page.getByRole('alert').filter({ hasText: 'parada 1' }).waitFor();
    await multiStop.page.getByRole('button', { name: 'Reintentar', exact: true }).click();
    await multiStop.page.getByRole('button', { name: 'Completar parada', exact: true }).click();
    assert.equal(multiStop.calls.stops, 3);
    await multiStop.page.close();
    assert.deepEqual(errors, []);
    console.log('PASS: Hoy ordering/counts, 320–1280px, live connection across navigation, existing trip fields, contact/confirm/status/stop failures and retries, waiting sessions, completion and collection actions.');
    console.log(`Visual evidence: ${output}`);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
