const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { fixture } = require('./verify-account-overview.cjs');
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), { randomUUID } = require('node:crypto');
const root = path.resolve(__dirname, '..'), dist = process.env.OPS_DIST || path.join(root, 'apps/divoc-ops/dist');
const origin = 'https://document-deadlines.example.test', out = path.join(root, '.logs/document-deadlines-browser');
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const report = { cases: [], writes: [], errors: [] };
  try {
    for (const width of [1440, 390]) for (const role of ['admin', 'ops', 'coordinador']) {
      const page = await browser.newPage({ viewport: { width, height: 1000 }, timezoneId: 'Asia/Tokyo' });
      page.setDefaultTimeout(15000);
      const data = fixture('credit'), id = data.account.itinerary.id;
      const docs = ['draft', 'overdue', 'pending', 'paid', 'cancelled', 'undated', 'credit', 'advance'].map((state, i) => ({
        id: randomUUID(), folio: 'FAC-' + state, uuid: state === 'draft' ? null : randomUUID(),
        status: ['draft', 'paid', 'cancelled'].includes(state) ? state : 'emitted',
        collectionStatus: ['credit', 'advance'].includes(state) ? 'other' : state,
        documentType: state === 'credit' ? 'credit_note' : 'invoice', purpose: state === 'advance' ? 'advance' : 'standard',
        amount: '1160.00', amountPaid: state === 'paid' ? '1160.00' : '0.00', currency: 'MXN',
        issuedAt: '2025-09-01T18:00:00.000Z', dueAt: ['undated', 'credit'].includes(state) ? null : state === 'pending' ? '2031-01-01T00:30:00.000Z' : '2025-09-15T18:00:00.000Z',
        lines: [], services: [], serviceNotes: [], payments: [], paymentApplications: [], reminders: [], notes: null,
        isOverdue: state === 'overdue', clientId: null, client: null,
      }));
      data.account.invoices = role === 'coordinador' ? [] : docs;
      const opened = [];
      page.on('pageerror', error => report.errors.push(error.message));
      await page.addInitScript(role => {
        localStorage.setItem('divoc_token', 'synthetic');
        localStorage.setItem('divoc_user', JSON.stringify({ id: 'deadline-operator', role, name: 'Operador', email: 'test@example.test' }));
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
          else if (url.pathname.startsWith('/api/invoices/')) { const doc = docs.find(d => d.id === url.pathname.split('/').at(-1)); assert.ok(doc); opened.push(doc.id); json = { invoice: doc }; }
          else if (url.pathname === '/api/dashboard/today') json = { afterHoursTrips: [], morningTrips: [], afternoonTrips: [], kpis: {}, alerts: { auto: [], manual: [] } };
          return route.fulfill({ json });
        }
        const file = url.pathname.startsWith('/assets/') ? url.pathname.slice(1) : 'index.html';
        return route.fulfill({ path: path.join(dist, file), contentType: file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : 'text/html' });
      });
      await page.goto(origin + '/invoice?account=' + id);
      await page.locator('[data-testid="account-balance"]').waitFor();
      const cards = page.getByRole('region', { name: 'Cobros de facturas' });
      if (role === 'coordinador') {
        assert.equal(await cards.count(), 0); assert.equal(await page.getByText('FAC-pending', { exact: false }).count(), 0);
      } else {
        const article = state => cards.locator('article').filter({ hasText: 'FAC-' + state });
        const expected = { draft: 'Borrador: revisar documento', overdue: 'Vencimiento rebasado: revisar cobro', pending: 'Por vencer',
          paid: 'Sin saldo documental pendiente', cancelled: 'Documento cancelado', undated: 'Sin vencimiento registrado: revisar documento', credit: 'Nota de crédito', advance: 'Consultar condiciones del documento' };
        for (const [state, message] of Object.entries(expected)) assert.ok((await article(state).innerText()).includes(message));
        assert.match(await article('pending').innerText(), /31.*dic.*2030/);
        assert.equal(await article('credit').getByText('Vencimiento registrado:', { exact: false }).count(), 0);
        assert.equal(await article('draft').getByRole('button', { name: 'Revisar cobro', exact: true }).count(), 0);
        assert.equal(await article('cancelled').getByRole('button', { name: 'Revisar cobro', exact: true }).count(), 0);
        assert.doesNotMatch(await article('paid').innerText(), /Vencimiento rebasado/);
        await article('draft').scrollIntoViewIfNeeded();
        if (role === 'admin') await page.screenshot({ path: path.join(out, 'documents-' + width + '.png') });
        await article('draft').getByRole('button', { name: 'Revisar borrador' }).click();
        await page.getByRole('heading', { name: /FAC-draft/ }).waitFor();
        await page.getByRole('button', { name: 'Volver a facturas y pagos' }).waitFor();
        assert.ok(opened.includes(docs[0].id), 'Open the exact selected document');
        assert.equal(await page.getByRole('dialog').count(), 1);
      }
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      report.cases.push({ width, role, documentStates: role === 'coordinador' ? 0 : docs.length, documentReads: opened.length });
      await page.close();
    }
    assert.deepEqual(report.errors, []); assert.deepEqual(report.writes, []);
    fs.writeFileSync(path.join(out, 'verification.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ passed: report.cases.length, documentStates: 32, writes: 0, errors: 0 }));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
