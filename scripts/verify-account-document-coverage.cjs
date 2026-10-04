const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { fixture } = require('./verify-account-overview.cjs');
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), { randomUUID } = require('node:crypto');
const root = path.resolve(__dirname, '..'), dist = process.env.OPS_DIST || path.join(root, 'apps/divoc-ops/dist');
const origin = 'https://document-coverage.example.test', out = path.join(root, '.logs/document-coverage-browser');
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const report = { cases: [], writes: [], errors: [] };
  try {
    for (const width of [1440, 390]) for (const role of ['admin', 'ops', 'coordinador']) {
      const page = await browser.newPage({ viewport: { width, height: 1000 } }); page.setDefaultTimeout(15000);
      const data = fixture('shared'), id = data.account.itinerary.id;
      const docs = ['draft', 'emitted', 'cancelled', 'legacy'].map(state => ({ id: randomUUID(), folio: 'FAC-' + state,
        uuid: state === 'draft' ? null : randomUUID(), status: state === 'legacy' ? 'emitted' : state,
        collectionStatus: state === 'draft' || state === 'cancelled' ? state : 'overdue',
        documentType: 'invoice', purpose: 'standard', billingScope: 'segment', recipientName: 'Receptor fiscal',
        amount: '1044.00', amountPaid: '100.00', currency: 'MXN', issuedAt: '2025-09-01T18:00:00Z', dueAt: '2025-09-15T18:00:00Z',
        lines: [], services: [], serviceNotes: [], payments: [], paymentApplications: [], reminders: [], notes: null, isOverdue: false,
        clientId: null, client: null, coverage: { billingScope: 'segment', subjectPassengerName: null, recipientName: 'Receptor fiscal',
          responsibleName: 'Responsable comercial', otherAccountCount: 1, accountLineAmount: state === 'legacy' ? null : '522.00',
          segments: [{ id: data.invoice.rows[0].id, folio: 'RSV-EXAMPLE-1' }], noteFolios: ['NOT-EXAMPLE'] } }));
      data.account.invoices = role === 'coordinador' ? [] : docs;
      const opened = [], missing = randomUUID();
      page.on('pageerror', error => report.errors.push(error.message));
      await page.addInitScript(role => {
        localStorage.setItem('divoc_token', 'synthetic');
        localStorage.setItem('divoc_user', JSON.stringify({ id: 'coverage-operator', role, name: 'Operador', email: 'test@example.test' }));
      }, role);
      await page.routeWebSocket('**/*', socket => socket.close());
      await page.route('**/*', async route => {
        const req = route.request(), url = new URL(req.url());
        if (url.origin !== origin || url.pathname.startsWith('/socket.io')) return route.abort();
        if (url.pathname.startsWith('/api/')) {
          if (url.pathname.endsWith('/invoice/preview')) return route.fulfill({ json: { invoice: data.invoice } });
          if (req.method() !== 'GET') report.writes.push(url.pathname);
          let json = { data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 1 } };
          if (url.pathname === '/api/invoice-accounts/' + id) json = data.account;
          else if (url.pathname === '/api/invoice-accounts/clients') json = { clients: [] };
          else if (url.pathname === '/api/invoice-accounts') json = { data: [], total: 0, page: 1, limit: 20, summary: [], viewCounts: { all: 0, operation: 0, closing: 0, collection: 0, reconciliation: 0 } };
          else if (url.pathname.startsWith('/api/invoices/')) {
            const docId = url.pathname.split('/').at(-1); opened.push(docId);
            if (docId === missing) return route.fulfill({ status: 404, json: { error: 'Factura de prueba no encontrada' } });
            const doc = docs.find(d => d.id === docId); assert.ok(doc); json = { invoice: doc };
          } else if (url.pathname === '/api/dashboard/today') json = { afterHoursTrips: [], morningTrips: [], afternoonTrips: [], kpis: {}, alerts: { auto: [], manual: [] } };
          return route.fulfill({ json });
        }
        const file = url.pathname.startsWith('/assets/') ? url.pathname.slice(1) : 'index.html';
        return route.fulfill({ path: path.join(dist, file), contentType: file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : 'text/html' });
      });
      await page.goto(origin + '/invoice?account=' + id);
      const balance = page.locator('[data-testid="account-balance"]'); await balance.waitFor(); assert.match(await balance.innerText(), /Por conciliar/);
      const cards = page.getByRole('region', { name: 'Cobros de facturas' });
      if (role === 'coordinador') {
        assert.equal(await cards.count(), 0); assert.equal(await page.getByText('Receptor fiscal', { exact: false }).count(), 0);
      } else {
        for (const state of ['draft', 'emitted', 'cancelled', 'legacy']) {
          const article = cards.locator('article').filter({ hasText: 'FAC-' + state }), scope = article.locator('[aria-label="Alcance del documento"]');
          const text = await scope.innerText(); assert.match(text, /Receptor fiscal/); assert.match(text, /Responsable comercial/);
          assert.match(text, /compartido con 1 otra cuenta/); assert.match(text, /RSV-EXAMPLE-1/); assert.match(text, /NOT-EXAMPLE/);
          assert.match(text, state === 'legacy' ? /Sin desglose suficiente/ : /522\.00/);
          if (state === 'draft') assert.match(text, /Importe en borrador/);
          if (state === 'cancelled') assert.match(text, /Importe histórico/);
        }
        await cards.locator('article').first().scrollIntoViewIfNeeded();
        if (role === 'admin') await page.screenshot({ path: path.join(out, 'coverage-' + width + '.png') });
        await cards.locator('article').filter({ hasText: 'FAC-emitted' }).getByRole('button', { name: 'Ver documento e historial' }).click();
        await page.getByRole('heading', { name: /FAC-emitted/ }).waitFor(); assert.ok(opened.includes(docs[1].id));
        // A document not present on the current list page must still open by its exact ID.
        await page.goto(origin + '/facturacion?keep=1&invoice=' + docs[0].id);
        await page.getByRole('heading', { name: /FAC-draft/ }).waitFor();
        await page.getByRole('dialog').getByRole('button', { name: 'Cerrar', exact: true }).click();
        assert.ok(page.url().includes('keep=1')); assert.ok(!page.url().includes('invoice='));
        await page.goto(origin + '/facturacion?invoice=' + docs[2].id);
        await page.getByRole('heading', { name: /FAC-cancelled/ }).waitFor();
        await page.goto(origin + '/facturacion?invoice=invalid');
        await page.getByRole('alert').filter({ hasText: 'El enlace no contiene una factura válida' }).waitFor();
        assert.ok(!opened.includes('invalid'));
        await page.goto(origin + '/facturacion?invoice=' + missing);
        await page.getByText('Factura de prueba no encontrada', { exact: true }).waitFor();
      }
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      report.cases.push({ width, role, coverageStates: role === 'coordinador' ? 0 : 4, exactDocumentReads: opened }); await page.close();
    }
    assert.deepEqual(report.errors, []); assert.deepEqual(report.writes, []);
    fs.writeFileSync(path.join(out, 'verification.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ passed: report.cases.length, coverageStates: 16, writes: 0, errors: 0 }));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
