// Synthetic requests only; actual persistence is covered by isolated PostgreSQL tests.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const output = path.resolve(__dirname, '../.logs/credit-browser');
const clientId = '11111111-1111-4111-8111-111111111111';
const base = process.env.OPS_URL || 'http://127.0.0.1:5199';
function segments(scenario) {
  return [1, 2].map(n => ({ serviceId: `21111111-1111-4111-8111-11111111111${n}`, reservationId: `r${n}`, reservationFolio: `RSV-${n}`,
    itineraryId: 'itinerary', itineraryFolio: 'ITN-PRUEBA', sequence: n, scheduledAt: '2026-10-01T18:00:00Z', pickup: 'Origen', dropoff: 'Destino',
    clientId, paymentType: 'cxc', paidAt: null, passengerCount: 1, total: '1160.00', notePending: '1160.00', invoicePending: '1160.00', noteEligible: true, invoiceEligible: true,
    scheduledCollectionAt: scenario === 'unknown' ? null : scenario === 'mixed' && n === 2 ? '2026-11-04T06:59:59.999Z' : '2026-11-03T06:59:59.999Z',
  }));
}
(async () => {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const report = { cases: [], errors: [] };
  try {
    for (const width of [1440, 390]) for (const role of ['admin', 'ops']) for (const scenario of ['same', 'mixed', 'unknown', 'override']) {
      const page = await browser.newPage({ viewport: { width, height: 1050 }, timezoneId: 'Asia/Tokyo' });
      const requests = [];
      page.on('pageerror', error => report.errors.push(error.message));
      await page.addInitScript(role => {
        localStorage.setItem('divoc_token', 'synthetic');
        localStorage.setItem('divoc_user', JSON.stringify({ id: 'tester', name: 'Operador', email: 'test@example.test', role }));
      }, role);
      await page.routeWebSocket('**/*', socket => socket.close());
      await page.route('**/socket.io/**', route => route.abort());
      await page.route('**/api/**', async route => {
        const request = route.request(), url = new URL(request.url());
        let json = { data: [], meta: { total: 0, page: 1, totalPages: 1 } };
        if (url.pathname === '/api/invoices' && request.method() === 'POST') {
          requests.push(request.postDataJSON()); return route.fulfill({ json: { invoice: { id: 'saved' } } });
        }
        if (url.pathname === '/api/clients') json.data = [{ id: clientId, name: 'Cliente de prueba', creditDays: 30 }];
        if (url.pathname === '/api/invoices/segment-availability') json = { segments: segments(scenario) };
        if (url.pathname === '/api/invoices/uninvoiced-notes') json = { notes: [] };
        if (url.pathname === '/api/invoices/uninvoiced-services') json = { services: [] };
        if (url.pathname === '/api/invoices/uninvoiced-allocations') json = { allocations: [] };
        if (url.pathname === '/api/dashboard/today') json = { afterHoursTrips: [], morningTrips: [], afternoonTrips: [], kpis: {}, alerts: { auto: [], manual: [] } };
        return route.fulfill({ json });
      });
      await page.goto(base + '/facturacion');
      await page.getByRole('button', { name: 'Nueva factura' }).click();
      await page.locator('#invoice-client').selectOption(clientId);
      await page.getByRole('checkbox').nth(0).check();
      if (scenario === 'mixed') await page.getByRole('checkbox').nth(1).check();
      const due = page.locator('#invoice-due-at');
      await page.waitForFunction(({ expected }) => document.querySelector('#invoice-due-at')?.value === expected, { expected: ['mixed', 'unknown'].includes(scenario) ? '' : '2026-11-02' });
      await page.locator('#invoice-issued-at').fill('2026-12-10');
      assert.equal(await due.inputValue(), ['mixed', 'unknown'].includes(scenario) ? '' : '2026-11-02');
      if (scenario !== 'same') {
        await due.fill('2026-11-15');
        await page.getByRole('button', { name: 'Guardar borrador', exact: true }).click();
        assert.equal(requests.length, 0);
        await page.getByText('Defina la fecha límite de pago y, si no coincide con los cargos, el motivo o acuerdo.', { exact: true }).waitFor();
        await page.locator('#invoice-due-reason').fill('Convenio confirmado con el cliente');
      }
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
      if (role === 'admin' && scenario === 'mixed') await page.screenshot({ path: path.join(output, `mixed-${width}.png`), fullPage: true });
      await page.getByRole('button', { name: 'Guardar borrador', exact: true }).click();
      await page.getByRole('heading', { name: 'Registrar factura / CFDI' }).waitFor({ state: 'hidden' });
      assert.equal(requests.length, 1);
      assert.equal(requests[0].dueAt, scenario === 'same' ? '2026-11-03T06:59:59.999Z' : '2026-11-16T06:59:59.999Z');
      assert.equal(requests[0].dueDateReason, scenario === 'same' ? undefined : 'Convenio confirmado con el cliente');
      report.cases.push({ width, role, scenario, dueAt: requests[0].dueAt, writes: requests.length });
      await page.close();
    }
    assert.deepEqual(report.errors, []);
    fs.writeFileSync(path.join(output, 'verification.json'), JSON.stringify(report, null, 2));
    process.stdout.write(JSON.stringify({ passed: report.cases.length, errors: report.errors }) + '\n');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
