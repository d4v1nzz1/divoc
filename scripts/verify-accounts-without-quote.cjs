const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { fixture } = require('./verify-account-overview.cjs');
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..'), origin = 'https://d11.example.test';
const dist = process.env.OPS_DIST || path.join(root, 'apps/divoc-ops/dist');
const out = path.join(root, '.logs/d11-browser');
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const report = { cases: [], errors: [], writes: [] };
  try {
    for (const width of [1440, 390]) for (const role of ['admin', 'ops', 'coordinador']) for (const kind of ['historical', 'historical-paid', 'regularized']) {
      const page = await browser.newPage({ viewport: { width, height: 1000 }, timezoneId: 'Asia/Tokyo' });
      const { account, invoice } = fixture('credit', kind === 'historical-paid');
      if (kind === 'historical') {
        invoice.totals.paid = '290.00'; invoice.totals.outstanding = '870.00';
        invoice.rows.forEach(row => { row.paid = '290.00'; row.outstanding = '870.00'; });
      }
      const id = account.itinerary.id;
      account.itinerary.quote = null; invoice.quote = null;
      invoice.blocks = ['Se requiere una cotización aceptada.', 'No hay cierres pendientes en este corte.'];
      invoice.rows.forEach(row => { row.quoted = null; });
      account.itinerary.segments.forEach(row => { row.registrationMode = kind.startsWith('historical') ? 'historical' : 'regular'; row.manuallyRegularizedAt = kind === 'regularized' ? '2026-10-01T18:00:00Z' : null; });
      account.history = [{ id: 'history', type: kind === 'regularized' ? 'service_manually_regularized' : 'historical_registered', at: '2026-10-01T18:00:00Z', actor: 'Operador', reason: 'Captura documentada', folio: invoice.rows[0].folio }];
      const row = { id, folio: account.itinerary.folio, customer: 'Cliente con cierre previo', quoteFolio: null, quoted: null, currency: 'MXN', clientId: null,
        openedAt: '2026-10-01T05:59:59Z', openedAtSource: 'financial_close', inOperation: false, pendingClosure: 0,
        unappliedAdvances: '0.00', needsCollection: kind !== 'historical-paid', needsReconciliation: false,
        closed: invoice.totals.closed, paid: invoice.totals.paid, outstanding: invoice.totals.outstanding, segmentCount: 1, closedCount: 1, requiredCount: 1, sharedPartialInvoices: 0 };
      let failPreview = false;
      page.on('pageerror', e => report.errors.push(e.message));
      await page.addInitScript(role => {
        localStorage.setItem('divoc_token', 'synthetic');
        localStorage.setItem('divoc_user', JSON.stringify({ id: 'd11-user', name: 'Operador', email: 'd11@example.test', role }));
      }, role);
      await page.routeWebSocket('**/*', socket => socket.close());
      await page.route('**/*', async route => {
        const req = route.request(), url = new URL(req.url());
        if (url.origin !== origin || url.pathname.startsWith('/socket.io')) return route.abort();
        if (url.pathname.startsWith('/api/')) {
          if (url.pathname.endsWith('/invoice/preview')) return route.fulfill({ status: failPreview ? 503 : 200, json: failPreview ? { error: 'Consulta temporalmente no disponible' } : { invoice } });
          if (req.method() !== 'GET') report.writes.push({ method: req.method(), path: url.pathname });
          let json = { data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 1 } };
          if (url.pathname === '/api/invoice-accounts/clients') json = { clients: [] };
          else if (url.pathname === '/api/invoice-accounts/' + id) json = account;
          else if (url.pathname === '/api/invoice-accounts') json = { data: [row], total: 1, page: 1, limit: 20, summary: [{ currency: 'MXN', closed: row.closed, paid: row.paid, outstanding: row.outstanding, unappliedAdvances: '0.00' }], viewCounts: { all: 1, operation: 0, closing: 0, collection: row.needsCollection ? 1 : 0, reconciliation: 0 } };
          else if (url.pathname === '/api/dashboard/today') json = { afterHoursTrips: [], morningTrips: [], afternoonTrips: [], kpis: {}, alerts: { auto: [], manual: [] } };
          return route.fulfill({ json });
        }
        const file = url.pathname.startsWith('/assets/') ? url.pathname.slice(1) : 'index.html';
        return route.fulfill({ path: path.join(dist, file), contentType: file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : 'text/html' });
      });
      await page.goto(origin + '/invoice');
      const opener = page.getByRole('button', { name: 'Abrir cuenta ' + row.folio });
      await opener.waitFor();
      const container = width === 390 ? opener : opener.locator('..').locator('..');
      assert.match(await container.innerText(), /Sin cotización vinculada/);
      assert.match(await container.innerText(), /Captura del primer cierre/);
      assert.match(await container.innerText(), /30\/09\/2026/);
      if (width === 390) await page.getByRole('button', { name: 'Fechas, orden y cierres' }).click();
      assert.match(await page.getByRole('region', { name: 'Filtros de cuentas' }).innerText(), /No es fecha del servicio ni vencimiento/);
      await opener.click();
      const modal = page.getByRole('dialog');
      const overview = page.getByRole('region', { name: 'Resumen de la cuenta' });
      await overview.locator('[data-testid="account-balance"]').waitFor();
      if (kind === 'historical') assert.equal(await overview.locator('[data-testid="account-balance"]').innerText(), '$870.00');
      if (kind === 'historical-paid') assert.equal(await overview.locator('[data-testid="account-balance"]').innerText(), '$0.00');
      const metric = overview.locator('dl > div').filter({ has: page.locator('dt', { hasText: 'Cotizado aceptado' }) });
      assert.match(await metric.innerText(), /Sin cotización vinculada/);
      assert.doesNotMatch(await metric.innerText(), /\$0\.00/);
      assert.equal(await modal.getByRole('button', { name: 'Facturas y pagos', exact: true }).count(), role === 'coordinador' ? 0 : 1);
      await overview.getByRole('button', { name: 'Ver tramos y cierre' }).click();
      await modal.getByText('esta vista no modifica', { exact: false }).waitFor();
      assert.equal(await modal.getByRole('combobox', { name: 'Acción de cierre' }).count(), 0);
      assert.equal(await modal.getByRole('button', { name: 'Revisar cierre de tramos' }).count(), 0);
      assert.equal(await modal.getByText('Total de este corte', { exact: true }).count(), 0);
      const quoteMetric = modal.locator('div.rounded-xl').filter({ has: page.locator('p', { hasText: /^Cotizado original$/ }) });
      assert.match(await quoteMetric.innerText(), /Sin cotización vinculada/);
      assert.doesNotMatch(await quoteMetric.innerText(), /\$0\.00/);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      if (role === 'admin' && kind === 'historical') await page.screenshot({ path: path.join(out, 'close-' + width + '.png'), fullPage: true });
      failPreview = true;
      await modal.getByRole('button', { name: 'Actualizar', exact: true }).click();
      await modal.getByRole('alert').waitFor();
      assert.equal(await modal.getByText('Cotizado original', { exact: true }).count(), 0);
      failPreview = false;
      await modal.getByRole('button', { name: 'Actualizar', exact: true }).click();
      await modal.getByText('Cotizado original', { exact: true }).waitFor();
      report.cases.push({ width, role, kind }); await page.close();
    }
    assert.deepEqual(report.errors, []); assert.deepEqual(report.writes, []);
    fs.writeFileSync(path.join(out, 'verification.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ passed: report.cases.length, errors: report.errors.length, writes: report.writes.length }));
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
