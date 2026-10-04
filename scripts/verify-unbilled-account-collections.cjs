// Synthetic read/navigation checks against the built OPS artifact; no real writes.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { fixture } = require('./verify-account-overview.cjs');
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..'), dist = process.env.OPS_DIST || path.join(root, 'apps/divoc-ops/dist');
const origin = 'https://unbilled.example.test', out = path.join(root, '.logs/unbilled-browser');
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const report = { cases: [], writes: [], errors: [] };
  try {
    for (const width of [1440, 390]) for (const role of ['admin', 'ops', 'coordinador']) for (const scenario of ['partial', 'draft', 'undated', 'covered']) {
      const page = await browser.newPage({ viewport: { width, height: 1000 }, timezoneId: 'Asia/Tokyo' });
      page.setDefaultTimeout(15000);
      const data = fixture('credit'), id = data.account.itinerary.id, covered = scenario === 'covered';
      const total = scenario === 'partial' ? '580.00' : '870.00', date = '2025-09-15T18:00:00.000Z';
      Object.assign(data.invoice.totals, { paid: covered ? '1160.00' : '290.00', outstanding: covered ? '0.00' : '870.00' });
      Object.assign(data.invoice.rows[0], { paid: data.invoice.totals.paid, outstanding: data.invoice.totals.outstanding });
      data.account.unbilledCollections = covered ? [] : [{ id: data.invoice.rows[0].id, serviceId: 'service-test', itineraryId: id,
        folio: 'RSV-EXAMPLE-1', client: 'Cliente de ejemplo', total, scheduledCollectionAt: scenario === 'undated' ? null : date,
        collectionStatus: scenario === 'undated' ? 'undated' : 'overdue' }];
      data.account.invoices = role === 'coordinador' || !['partial', 'draft'].includes(scenario) ? [] : [{ id: 'invoice-test',
        folio: 'FAC-TEST', status: scenario === 'draft' ? 'draft' : 'emitted', documentType: 'invoice', purpose: 'standard',
        amount: '580.00', amountPaid: '290.00', currency: 'MXN', issuedAt: date, dueAt: date,
        collectionStatus: scenario === 'draft' ? 'draft' : 'overdue' }];
      const ranges = [];
      page.on('pageerror', error => report.errors.push(error.message));
      await page.addInitScript(role => {
        localStorage.setItem('divoc_token', 'synthetic');
        localStorage.setItem('divoc_user', JSON.stringify({ id: 'operator-test', role, name: 'Operador', email: 'test@example.test' }));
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
          else if (url.pathname === '/api/dashboard/today') json = { afterHoursTrips: [], morningTrips: [], afternoonTrips: [], kpis: {}, alerts: { auto: [], manual: [] } };
          else if (url.pathname === '/api/dashboard/kpis') json = { revenue: { today: '0', thisWeek: '0', thisMonth: '0' }, fleet: { inService: 0, total: 0, available: 0, maintenance: 0 },
            drivers: { available: 0, busy: 0, offDuty: 0 }, reservations: { pending: 0, confirmed: 0, assigned: 0, inProgress: 0, scheduledToday: 0, completedToday: 0, cancelledToday: 0, upcoming: [] } };
          else if (url.pathname === '/api/dashboard/calendar') {
            const range = { from: url.searchParams.get('from'), to: url.searchParams.get('to') }; ranges.push(range);
            json = { range, generatedAt: date, counts: { reservation: 0, invoice_due: 0, cxc_collection: 1, patrimonial: 0 }, events: [{
              id: 'cxc_collection:service-test', entityId: 'service-test', kind: 'cxc_collection', title: 'Cobro RSV-EXAMPLE-1', detail: 'Cliente de ejemplo',
              startAt: date, endAt: null, allDay: true, amount: total, currency: 'MXN', status: 'overdue', href: '/invoice?account=' + id }] };
            if (scenario === 'partial') {
              json.counts.invoice_due = 2;
              json.events.push(...[{ id: 'partial', amount: '290.00', currency: 'MXN', status: 'overdue' }, { id: 'usd', amount: '5.01', currency: 'USD', status: 'pending' }].map(doc => ({
                ...doc, id: 'invoice_due:' + doc.id, entityId: doc.id, kind: 'invoice_due', title: 'Factura ' + doc.id, detail: 'Documento completo',
                startAt: date, endAt: null, allDay: true, href: '/facturacion?invoice=' + doc.id,
              })));
            }
          }
          return route.fulfill({ json });
        }
        const file = url.pathname.startsWith('/assets/') ? url.pathname.slice(1) : 'index.html';
        return route.fulfill({ path: path.join(dist, file), contentType: file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : 'text/html' });
      });
      await page.goto(origin + '/invoice?account=' + id);
      const balance = page.locator('[data-testid="account-balance"]'); await balance.waitFor();
      assert.match(await balance.innerText(), covered ? /\$0\.00/ : /870\.00/);
      const panel = page.getByRole('region', { name: 'Cierres pendientes de cobro sin factura emitida' });
      await panel.waitFor();
      if (role === 'coordinador') assert.equal(await page.getByRole('region', { name: 'Cobros de facturas' }).count(), 0);
      if (covered) assert.ok((await panel.innerText()).includes('Sin saldos de cierre pendientes fuera de facturas emitidas.'));
      else {
        assert.ok((await panel.innerText()).includes(total));
        if (scenario === 'undated') {
          assert.ok((await panel.innerText()).includes('Sin fecha de cobro registrada'));
          assert.equal(await panel.getByRole('link').count(), 0);
        } else {
          assert.match(await panel.innerText(), /15.*sep.*2025/);
          if (scenario === 'partial' && role === 'admin') { await panel.scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(out, 'account-' + width + '.png') }); }
          await panel.getByRole('link', { name: 'Ver fecha en calendario' }).click();
          await page.locator('#business-calendar').waitFor();
          assert.ok(page.url().includes('calendarDate=2025-09-15#business-calendar'));
          const agenda = page.getByRole('complementary', { name: 'Agenda del día seleccionado' });
          await agenda.getByRole('button', { name: /Cobro RSV-EXAMPLE-1/ }).waitFor();
          assert.match(await agenda.getByRole('button', { name: /Cobro RSV-EXAMPLE-1/ }).innerText(), /MXN/);
          if (scenario === 'partial') {
            assert.match(await agenda.getByRole('button', { name: /Factura usd/ }).innerText(), /\$5\.01 USD/);
            assert.match(await agenda.getByRole('button', { name: /Factura usd/ }).innerText(), /Pendiente/);
            assert.match(await agenda.getByRole('button', { name: /Factura partial/ }).innerText(), /\$290\.00 MXN/);
            assert.match(await agenda.getByRole('button', { name: /Factura partial/ }).innerText(), /Vencida/);
          }
          assert.ok(ranges.some(r => r.from <= '2025-09-15' && r.to >= '2025-09-15'));
          if (scenario === 'partial' && role === 'admin') { await agenda.scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(out, 'calendar-' + width + '.png') }); }
          await agenda.getByRole('button', { name: /Cobro RSV-EXAMPLE-1/ }).click();
          await balance.waitFor(); assert.ok(page.url().includes('account=' + id));
          assert.match(await balance.innerText(), /870\.00/);
        }
      }
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      report.cases.push({ width, role, scenario, calendarReads: ranges.length });
      await page.close();
    }
    assert.deepEqual(report.errors, []); assert.deepEqual(report.writes, []);
    fs.writeFileSync(path.join(out, 'verification.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ passed: report.cases.length, writes: 0, errors: 0 }));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
