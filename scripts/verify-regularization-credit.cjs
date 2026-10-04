// Built OPS with synthetic API; no external traffic or business writes.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const root = path.resolve(__dirname, '..'), out = path.join(root, '.logs/regularization-credit-browser');
const origin = 'https://regularization-credit.example.test';
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const report = { runs: [], errors: [] };
  try {
    for (const width of [1440, 390]) for (const scenario of ['automatic', 'agreement', 'stored', 'stored-null']) {
      const page = await browser.newPage({ viewport: { width, height: 1050 }, timezoneId: 'Asia/Tokyo' });
      const id = randomUUID(), actor = randomUUID(), hasClose = scenario.startsWith('stored');
      const stored = scenario === 'stored' ? '2025-08-09T17:32:43.123Z' : '';
      const proposal = { driverId: randomUUID(), vehicleId: randomUUID(), clientId: randomUUID(),
        startedAt: '', completedAt: '', pickup: 'Hotel real', dropoff: 'Aeropuerto real', category: 'local',
        passengers: [{ name: 'Pasajero real' }], fare: 100, waitingMinutes: 0, waitingAmount: 0, extraKm: 0,
        extraKmAmount: 0, extras: [], servicePercent: 0, nightPercent: 0, commissionPercent: 30,
        dueAt: stored, dueDateBasis: hasClose ? 'stored' : 'completedAt', reason: '', notes: '', evidenceIds: [] };
      let submitted, confirmed = false, previewCount = 0;
      page.on('pageerror', e => { report.errors.push(e.message); console.error(e.stack); });
      await page.addInitScript(actor => { localStorage.setItem('divoc_token', 'synthetic'); localStorage.setItem('divoc_user', JSON.stringify({ id: actor, name: 'Prueba', email: 'test@example.test', role: 'admin' })); }, actor);
      await page.routeWebSocket('**/*', socket => socket.close());
      await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.fallback() : route.abort());
      await page.route(`${origin}/**`, async route => {
        const req = route.request(), p = new URL(req.url()).pathname;
        if (p.endsWith('/regularization/preview')) {
          submitted = req.postDataJSON(); previewCount++;
          assert.equal(submitted.completedAt, '2025-10-03T18:00:00.000Z');
          assert.equal(submitted.dueDateBasis, hasClose ? 'stored' : scenario === 'agreement' ? 'agreement' : 'completedAt');
          assert.equal(submitted.dueAt, hasClose ? stored : scenario === 'agreement' ? '2025-11-10T19:45:00.000Z' : '');
          const dueAt = hasClose ? stored || null : scenario === 'agreement' ? submitted.dueAt : '2025-11-03T06:59:59.999Z';
          return route.fulfill({ json: { previewHash: 'a'.repeat(64), reservationId: id, folio: 'RSV-TEST', previousStatus: 'cancelled',
            total: '116.00', paid: '0.00', balance: '116.00', fare: '100.00', vatAmount: '16.00', serviceAmount: '0.00', nightAmount: '0.00',
            commissionBase: '100.00', commissionPercent: 30, commissionPotential: '30.00', dueAt, dueDateBasis: submitted.dueDateBasis, creditDays: 30,
            changes: [{ field: 'Vencimiento del saldo', before: stored || 'Sin registrar', after: dueAt || 'Sin registrar' }] } });
        }
        if (p === `/api/reservations/${id}/regularization`) {
          if (req.method() === 'POST') { assert.deepEqual(req.postDataJSON().proposal, submitted); confirmed = true; return route.fulfill({ json: { reservationId: id, folio: 'RSV-TEST', regularizationId: randomUUID() } }); }
          return route.fulfill({ json: { reservation: { id, folio: 'RSV-TEST', status: confirmed ? 'completed' : 'cancelled', paymentType: 'cxc',
            clientName: 'Cliente de prueba', driverName: 'Chofer de prueba', vehicleName: 'DIV-101', scheduledAt: '2025-08-01T15:00:00Z', vatRate: 'standard_16', stops: [], hasClose,
            total: hasClose || confirmed ? '116.00' : null, paid: '0.00', balance: '116.00', invoiced: false }, proposal, issue: null,
            regularization: confirmed ? { id: randomUUID(), actorName: 'ADMIN prueba', createdAt: new Date().toISOString(), reason: submitted.reason, notes: '', proposal: submitted, evidence: [] } : null } });
        }
        if (p === '/api/dashboard/today') return route.fulfill({ json: { afterHoursTrips: [], morningTrips: [], afternoonTrips: [], kpis: {}, alerts: { auto: [], manual: [] } } });
        if (p.startsWith('/api/')) return route.fulfill({ json: { data: [], meta: { total: 0, totalPages: 1, openCount: 0, reservationRequestOpenCount: 0 } } });
        const file = p.startsWith('/assets/') || p.endsWith('.svg') ? p.slice(1) : 'index.html';
        return route.fulfill({ path: path.join(root, 'apps/divoc-ops/dist', file), contentType: file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.svg') ? 'image/svg+xml' : 'text/html' });
      });
      await page.goto(`${origin}/reservaciones/${id}/regularizar`, { waitUntil: 'domcontentloaded' });
      try { await page.getByLabel('Inicio real', { exact: true }).waitFor(); }
      catch (error) { console.error(await page.locator('body').innerText()); throw error; }
      assert.equal(await page.getByLabel('Inicio real', { exact: true }).inputValue(), '');
      assert.equal(await page.getByLabel('Término real', { exact: true }).inputValue(), '');
      await page.getByLabel('Inicio real', { exact: true }).fill('2025-10-03T10:00');
      await page.getByLabel('Término real', { exact: true }).fill('2025-10-03T12:00');
      if (scenario === 'agreement') {
        await page.getByRole('combobox', { name: /Vencimiento del saldo/ }).selectOption('agreement');
        await page.getByLabel('Fecha y hora pactadas').fill('2025-11-10T12:45');
      }
      if (hasClose) assert.equal(await page.getByRole('combobox', { name: /Vencimiento del saldo/ }).count(), 0);
      await page.getByLabel('Motivo obligatorio').fill('Evidencia de realización y acuerdo verificados');
      await page.getByRole('button', { name: 'Revisar regularización', exact: true }).click();
      await page.getByText('Comisión: 30%', { exact: false }).waitFor();
      assert.equal(previewCount, 1);
      if (scenario === 'automatic') await page.getByText('30 días desde el término real', { exact: false }).waitFor();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      assert.equal(await page.locator('main').first().evaluate(el => el.scrollWidth > el.clientWidth), false);
      await page.getByRole('button', { name: 'Confirmar regularización', exact: true }).scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(out, `${scenario}-${width}.png`) });
      await page.getByRole('checkbox').check();
      await page.getByRole('button', { name: 'Confirmar regularización', exact: true }).click();
      await page.getByRole('heading', { name: 'Realizado – regularización manual', exact: true }).waitFor();
      assert.equal(confirmed, true);
      report.runs.push({ width, scenario, previewCount, confirmed }); await page.close();
    }
    assert.deepEqual(report.errors, []);
    fs.writeFileSync(path.join(out, 'verification.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report));
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
