const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { fixture } = require('./verify-account-overview.cjs');
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..'), dist = process.env.OPS_DIST || path.join(root, 'apps/divoc-ops/dist');
const origin = 'https://account-costs.example.test', out = path.join(root, '.logs/account-costs-browser');
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true }), report = { cases: [], errors: [], writes: [] };
  try {
    for (const width of [1440, 390]) for (const role of ['admin', 'ops', 'coordinador']) {
      const page = await browser.newPage({ viewport: { width, height: 1000 } }); page.setDefaultTimeout(20000);
      const data = fixture('credit'), id = data.account.itinerary.id, reads = [];
      let fail = false, empty = false;
      const rows = Array.from({ length: 23 }, (_, i) => ({ id: 'fuel-' + i, segments: [{ id: 'segment-' + (i === 21 ? 2 : 1), folio: 'RSV-FUEL-' + i, status: i === 21 ? 'cancelled' : 'completed' }], shared: i === 22, needsReview: i === 22, vehiclePlate: 'UNIT-FUEL', filledAt: '2025-09-01T18:00:00Z', liters: '1.01', amount: i === 22 ? '900.00' : i === 21 ? '2.02' : '10.01' }));
      page.on('pageerror', e => report.errors.push(e.message));
      await page.addInitScript(role => { localStorage.setItem('divoc_token', 'synthetic'); localStorage.setItem('divoc_user', JSON.stringify({ id: 'cost-operator', role, name: 'Operador', email: 'test@example.test' })); }, role);
      await page.routeWebSocket('**/*', socket => socket.close());
      await page.route('**/*', async route => {
        const req = route.request(), url = new URL(req.url()), p = url.pathname;
        if (url.origin !== origin || p.startsWith('/socket.io')) return route.abort();
        if (p.startsWith('/api/')) {
          if (p.endsWith('/invoice/preview')) return route.fulfill({ json: { invoice: data.invoice } });
          if (req.method() !== 'GET') report.writes.push(p);
          let json = { data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 1 } };
          if (p === '/api/invoice-accounts/' + id + '/costs') {
            const current = Number(url.searchParams.get('page')); reads.push(current);
            if (fail) return route.fulfill({ status: 503, json: { error: 'Unavailable costs' } });
            json = { data: empty ? [] : rows.slice((current - 1) * 20, current * 20), total: empty ? 0 : 23, page: current, limit: 20,
              summary: { amount: empty ? '0.00' : '212.23', currency: 'MXN', totalSegments: 2, linkedSegments: empty ? 0 : 2, sharedRecords: empty ? 0 : 1, reviewRecords: empty ? 0 : 1, exclusiveRecords: empty ? 0 : 22 } };
          } else if (p === '/api/invoice-accounts/' + id) json = data.account;
          else if (p === '/api/invoice-accounts/clients') json = { clients: [] };
          else if (p === '/api/invoice-accounts') json = { data: [], total: 0, page: 1, limit: 20, viewCounts: {}, summary: [] };
          else if (p === '/api/dashboard/today') json = { afterHoursTrips: [], morningTrips: [], afternoonTrips: [], kpis: {}, alerts: { auto: [], manual: [] } };
          return route.fulfill({ json });
        }
        const file = p.startsWith('/assets/') ? p.slice(1) : 'index.html';
        return route.fulfill({ path: path.join(dist, file), contentType: file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : 'text/html' });
      });
      await page.goto(origin + '/invoice?account=' + id);
      const modal = page.getByRole('dialog'); await modal.getByRole('button', { name: 'Costos vinculados', exact: true }).click();
      const panel = modal.getByRole('region', { name: 'Costos vinculados a la cuenta' }), total = panel.getByTestId('account-fuel-total');
      await total.waitFor(); assert.equal(await total.innerText(), '$212.23 MXN');
      assert.equal(await panel.getByRole('listitem').count(), 20);
      await panel.getByRole('button', { name: 'Siguiente', exact: true }).click(); await panel.getByText('RSV-FUEL-21', { exact: true }).waitFor();
      assert.equal(await panel.getByRole('listitem').count(), 3); assert.equal(await total.innerText(), '$212.23 MXN');
      await panel.getByText('Incluye un tramo cancelado, sin presentación o fusionado; la carga registrada se conserva.', { exact: true }).waitFor();
      assert.match(await panel.innerText(), /no equivale a costo cero/); await panel.getByText('Compra compartida: importe completo como referencia, fuera del subtotal y sin reparto.', { exact: true }).waitFor();
      if (role === 'admin') await page.screenshot({ path: path.join(out, 'costs-' + width + '.png') });
      fail = true; await panel.getByRole('button', { name: 'Actualizar costos', exact: true }).click(); await panel.getByRole('alert').waitFor();
      assert.equal(await total.count(), 0); assert.equal(await panel.getByRole('listitem').count(), 0);
      fail = false; await panel.getByRole('button', { name: 'Reintentar costos', exact: true }).click(); await total.waitFor();
      empty = true; await panel.getByRole('button', { name: 'Actualizar costos', exact: true }).click();
      await panel.getByText('Página 1 de 1', { exact: true }).waitFor(); assert.equal(await total.innerText(), 'Sin importe atribuible');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      report.cases.push({ role, width, reads }); await page.close();
    }
    assert.deepEqual(report.errors, []); assert.deepEqual(report.writes, []);
    fs.writeFileSync(path.join(out, 'verification.json'), JSON.stringify(report, null, 2)); console.log(JSON.stringify({ passed: report.cases.length, errors: 0, writes: 0 }));
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
