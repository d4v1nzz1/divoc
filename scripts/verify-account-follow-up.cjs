const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { fixture } = require('./verify-account-overview.cjs');
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..'), dist = process.env.OPS_DIST || path.join(root, 'apps/divoc-ops/dist');
const origin = 'https://account-followup.example.test', out = path.join(root, '.logs/account-followup-browser');
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true }), report = { cases: [], writes: [], errors: [] };
  try {
    for (const width of [1440, 390]) for (const role of ['admin', 'ops', 'coordinador']) {
      const page = await browser.newPage({ viewport: { width, height: 1000 } }); page.setDefaultTimeout(20000);
      const data = fixture('shared'), id = data.account.itinerary.id, reads = [], opened = [];
      let fail = false;
      data.account.unbilledCollections = [{ id: data.invoice.rows[0].id, serviceId: 'unbilled-service', itineraryId: id,
        folio: 'RSV-UNBILLED', client: 'Cliente', total: '100.00', scheduledCollectionAt: null, collectionStatus: 'undated' }];
      if (role === 'coordinador') data.account.invoices = [];
      page.on('pageerror', e => report.errors.push(e.message));
      await page.addInitScript(role => {
        localStorage.setItem('divoc_token', 'synthetic');
        localStorage.setItem('divoc_user', JSON.stringify({ id: 'followup-operator', role, name: 'Operador', email: 'test@example.test' }));
        localStorage.setItem('divoc:invoice-filters:v1:followup-operator', JSON.stringify({ search: 'previous unrelated filter', view: 'closing' }));
      }, role);
      await page.routeWebSocket('**/*', socket => socket.close());
      await page.route('**/*', async route => {
        const req = route.request(), url = new URL(req.url()), p = url.pathname;
        if (url.origin !== origin || p.startsWith('/socket.io')) return route.abort();
        if (p.startsWith('/api/')) {
          if (p.endsWith('/invoice/preview')) return route.fulfill({ json: { invoice: data.invoice } });
          if (req.method() !== 'GET') report.writes.push(p);
          let json = { data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 1 } };
          if (p === '/api/invoice-accounts/' + id) { opened.push(id); json = data.account; }
          else if (p === '/api/invoice-accounts/clients') json = { clients: [] };
          else if (p === '/api/invoice-accounts') {
            reads.push(Object.fromEntries(url.searchParams));
            if (fail) return route.fulfill({ status: 503, json: { error: 'No se pudo consultar el seguimiento' } });
            json = { data: [{ id, folio: 'ACCOUNT-FOLLOWUP', customer: 'Cliente', quoteFolio: null, currency: 'MXN',
              clientId: null, openedAt: '2026-01-01T18:00:00Z', openedAtSource: 'financial_close',
              inOperation: false, pendingClosure: 0, unappliedAdvances: '58.00', needsCollection: true, needsReconciliation: true,
              unbilledCloses: 1, quoted: null, closed: '522.00', paid: '0.00', outstanding: '522.00', segmentCount: 3, closedCount: 3, requiredCount: 3, sharedPartialInvoices: 1 }],
              total: 1, page: 1, limit: 20, viewCounts: { all: 1, operation: 0, closing: 0, collection: 1, unbilled: 1, reconciliation: 1 },
              summary: [{ currency: 'MXN', closed: '522.00', paid: '0.00', outstanding: '522.00', unappliedAdvances: '58.00' }] };
          } else if (p === '/api/dashboard/today') json = { afterHoursTrips: [], morningTrips: [], afternoonTrips: [], kpis: {}, alerts: { auto: [], manual: [] } };
          return route.fulfill({ json });
        }
        const file = p.startsWith('/assets/') ? p.slice(1) : 'index.html';
        return route.fulfill({ path: path.join(dist, file), contentType: file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : 'text/html' });
      });
      if (role !== 'coordinador') {
        await page.goto(origin + '/facturacion');
        await page.getByRole('link', { name: 'Cierres sin factura emitida', exact: true }).click();
      } else await page.goto(origin + '/invoice?view=unbilled');
      const pending = page.getByRole('navigation', { name: 'Pendientes de cuentas' });
      await page.getByRole('button', { name: 'Revisar cierres sin factura', exact: true }).filter({ visible: true }).waitFor();
      assert.equal(await pending.getByRole('button', { name: /Sin factura emitida/ }).getAttribute('aria-pressed'), 'true');
      assert.equal(reads.at(-1).search, ''); assert.equal(reads.at(-1).view, 'unbilled');
      // Desktop and mobile use the same actions; hidden versions are excluded by Playwright.
      const visible = name => page.getByRole('button', { name, exact: true }).filter({ visible: true });
      await visible('Revisar cierres sin factura').click();
      const modal = page.getByRole('dialog'), tabs = modal.getByRole('navigation', { name: 'Administración de la cuenta' });
      await modal.getByRole('region', { name: 'Cierres pendientes de cobro sin factura emitida' }).waitFor();
      assert.equal(opened.at(-1), id);
      await modal.getByRole('button', { name: 'Todas las cuentas', exact: true }).click();
      await pending.getByRole('button', { name: /Por conciliar/ }).click();
      await visible('Revisar anticipos sin aplicar').click();
      await tabs.getByRole('button', { name: 'Anticipos', exact: true }).waitFor();
      assert.equal(await tabs.getByRole('button', { name: 'Anticipos', exact: true }).getAttribute('aria-current'), 'page');
      await modal.getByRole('button', { name: 'Todas las cuentas', exact: true }).click();
      await visible(role === 'coordinador' ? 'Consultar cuenta por conciliar' : 'Conciliar abonos compartidos').click();
      await tabs.waitFor();
      if (role === 'coordinador') assert.equal(await tabs.getByRole('button', { name: 'Facturas y pagos', exact: true }).count(), 0);
      else assert.equal(await tabs.getByRole('button', { name: 'Facturas y pagos', exact: true }).getAttribute('aria-current'), 'page');
      await modal.getByRole('button', { name: 'Todas las cuentas', exact: true }).click();
      await visible('Revisar anticipos sin aplicar').waitFor();
      assert.equal(await pending.getByRole('button', { name: /Por conciliar/ }).getAttribute('aria-pressed'), 'true');
      if (role === 'admin') await page.screenshot({ path: path.join(out, 'accounts-' + width + '.png'), fullPage: true });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      fail = true; await page.reload(); await page.getByRole('alert').filter({ hasText: 'No se pudo consultar el seguimiento' }).waitFor();
      assert.equal(await page.getByText('ACCOUNT-FOLLOWUP', { exact: true }).count(), 0);
      fail = false; await page.getByRole('button', { name: 'Actualizar cuentas', exact: true }).click(); await visible('Revisar cierres sin factura').waitFor();
      report.cases.push({ role, width, reads, opened }); await page.close();
    }
    assert.deepEqual(report.errors, []); assert.deepEqual(report.writes, []);
    fs.writeFileSync(path.join(out, 'verification.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ passed: report.cases.length, writes: 0, errors: 0 }));
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
