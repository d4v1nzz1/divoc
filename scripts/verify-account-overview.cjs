// Verify the built OPS app against synthetic responses. No real API or database.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const base = process.env.OPS_URL || 'http://127.0.0.1:5198';
const output = path.resolve(__dirname, '../.logs/account-overview-browser');
const id = '11111111-1111-4111-8111-111111111111';
const segmentId = '21111111-1111-4111-8111-111111111111';
const date = '2026-10-03T18:00:00Z';

function fixture(scenario, updated = false) {
  const partial = scenario === 'partial', advance = scenario === 'advance', shared = scenario === 'shared';
  const cancelled = scenario === 'cancelledAdvance', empty = scenario === 'empty';
  const total = shared ? '522.00' : '1160.00';
  const closed = advance || cancelled || empty ? '0.00' : total;
  const paid = partial ? '1160.00' : updated ? '1160.00' : '0.00';
  const balance = partial || updated || advance || cancelled || empty ? '0.00' : total;
  const segment = { id: segmentId, folio: 'RSV-EXAMPLE-1', sequence: 1, scheduledAt: date,
    status: advance ? 'assigned' : cancelled ? 'cancelled' : 'completed', operationalStatus: advance ? 'assigned' : 'completed',
    pickup: 'Aeropuerto', dropoff: 'Hotel', passengers: 1, luggage: 1, category: 'transfer',
    paymentType: scenario === 'direct' ? 'direct' : advance ? 'prepaid_50' : 'credit', directPaymentMethod: 'cash',
    budgetAmount: '1000.00', waitingCost: '0.00', adjustment: '0.00', finalAmount: '1000.00',
    isClosed: !advance && !cancelled, service: advance || cancelled ? null : { fare: '1000.00', tip: '0.00', total, paidAt: partial || updated ? date : null },
    manifestComplete: true, passengerAllocations: [], stops: [], mergedInto: null, driver: null, vehicle: null };
  const row = { id: segment.id, folio: segment.folio, sequence: 1, scheduledAt: date, status: segment.status,
    pickup: segment.pickup, dropoff: segment.dropoff, closed: segment.isClosed, selected: false, cancel: false,
    quoted: '1000.00', waiting: '0.00', adjustment: '0.00', tip: '0.00', serviceAmount: '0.00', nightAmount: '0.00',
    vat: '160.00', total: segment.isClosed ? total : null, paid, outstanding: balance, paymentMethod: 'transfer', note: 'Pendiente', invoice: 'Pendiente', block: null };
  const segments = empty ? [] : [segment];
  const rows = empty ? [] : [row];
  if (partial) {
    segments.push({ ...segment, id: '31111111-1111-4111-8111-111111111111', folio: 'RSV-EXAMPLE-2', sequence: 2, status: 'assigned', operationalStatus: 'assigned', isClosed: false, service: null });
    rows.push({ ...row, ...{ id: segments[1].id, folio: segments[1].folio, sequence: 2, status: 'assigned', closed: false, total: '999999.00', paid: '0.00', outstanding: '0.00' } });
  }
  const currency = scenario === 'currency' ? 'USD' : 'MXN';
  const quote = empty ? null : { id: '41111111-1111-4111-8111-111111111111', folio: 'COT-EXAMPLE', total, budgetTotal: total, currency, status: 'accepted' };
  const request = { id: '51111111-1111-4111-8111-111111111111', folio: 'ANT-EXAMPLE', reservationId: segmentId, version: 1,
    percentage: 50, baseAmount: '1160.00', requiredAmount: '580.00', paidAmount: cancelled ? '580.00' : '290.00',
    appliedAmount: '0.00', unappliedAmount: cancelled ? '580.00' : '290.00', balance: cancelled ? '0.00' : '290.00',
    currency, dueAt: date, fiscalTreatment: 'partial_payment', status: cancelled ? 'cancelled' : 'partially_paid', payments: [], fiscalDocuments: [], createdAt: date };
  const invoice = { itineraryId: id, folio: 'SER-EXAMPLE', quote, version: 'a'.repeat(64), throughReservationId: segmentId,
    terminatedEarly: cancelled, blocks: [], closeIds: [], cancelIds: [], directPaymentTotal: '0.00', rows,
    totals: { closed, selected: '0.00', waiting: '0.00', paid, outstanding: balance, unappliedAdvances: cancelled ? '580.00' : advance ? '290.00' : '0.00', invoicePayments: '0.00', sharedPartialInvoices: shared ? 1 : 0 } };
  const itinerary = { id, folio: 'SER-EXAMPLE', designStatus: 'accepted', customer: { clientId: null, company: 'Empresa de ejemplo', name: 'Cliente de ejemplo' },
    createdAt: date, segmentCount: segments.length, isMultiSegment: partial, closedSegmentCount: rows.filter(r => r.closed).length,
    readyForFinalReceipt: !partial && !advance, eligibleForNote: true, noteBlockReason: null, note: null, notes: [], billingAllocations: [], quote,
    quoteTermsAddendum: null, quoteContractTerms: null, quoteContractTermsIssue: null, quotePricing: null, quoteHasUnpublishedChanges: false,
    manifestLocked: true, manifestComplete: true, passengerManifest: [], passengerTotals: [], mergedInto: null, activeMerge: null, nextPendingSegment: null,
    totals: { budgetTotal: total, waitingCostTotal: '0.00', adjustmentTotal: '0.00', fareTotal: '1000.00', tipTotal: '0.00', serviceTotal: '0.00', nightTotal: '0.00', vatTotal: '160.00', noteTotal: closed, finalAmountAccumulated: closed }, segments };
  return { invoice, account: { overview: invoice, itinerary, paymentRequests: advance || cancelled || scenario === 'currency' ? [request] : [], invoices: [], history: [], historyHasMore: false } };
}

module.exports = { fixture };
if (require.main === module) (async () => {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const report = { cases: [], writes: [], errors: [] };
  try {
    for (const width of [1440, 390]) for (const role of ['admin', 'ops', 'coordinador']) {
      const page = await browser.newPage({ viewport: { width, height: 1000 } });
      page.setDefaultTimeout(15000);
      let scenario = 'credit', updated = false, failDetail = false, detailGate = null, omitOverview = false;
      let details = 0, previews = 0;
      page.on('pageerror', error => report.errors.push(error.message));
      await page.addInitScript(role => {
        localStorage.setItem('divoc_token', 'synthetic');
        localStorage.setItem('divoc_user', JSON.stringify({ id: 'fixture-actor', name: 'Operador de ejemplo', email: 'ops@example.test', role }));
      }, role);
      await page.routeWebSocket('**/*', socket => socket.close());
      await page.route('**/socket.io/**', route => route.abort());
      if (process.env.OPS_DIST) await page.route('**/*', async route => {
        const pathname = new URL(route.request().url()).pathname;
        const file = pathname.startsWith('/assets/') ? pathname.slice(1) : 'index.html';
        return route.fulfill({ path: path.join(process.env.OPS_DIST, file), contentType: file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : 'text/html' });
      });
      await page.route('**/api/**', async route => {
        const req = route.request(), pathname = new URL(req.url()).pathname;
        const data = fixture(scenario, updated);
        if (omitOverview) delete data.account.overview;
        if (pathname.endsWith('/invoice/preview')) {
          previews++;
          return route.fulfill({ json: { invoice: { ...data.invoice, totals: { ...data.invoice.totals, outstanding: '999999.00' } } } });
        }
        if (req.method() !== 'GET') report.writes.push({ method: req.method(), pathname });
        let json = { data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 1 } };
        if (pathname === '/api/dashboard/today') json = { afterHoursTrips: [], morningTrips: [], afternoonTrips: [], kpis: {}, alerts: { auto: [], manual: [] } };
        if (pathname === '/api/invoice-accounts/' + id) { details++; if (detailGate) await detailGate; return route.fulfill({ status: failDetail ? 503 : 200, json: failDetail ? { message: 'Cuenta temporalmente no disponible' } : data.account }); }
        if (pathname === '/api/invoice-accounts/clients') json = { clients: [] };
        if (pathname === '/api/invoice-accounts') json = { data: [], total: 0, page: 1, limit: 20, summary: [], viewCounts: { all: 0, operation: 0, closing: 0, collection: 0, reconciliation: 0 } };
        await route.fulfill({ json });
      });
      const overview = page.getByRole('region', { name: 'Resumen de la cuenta' });
      const modal = page.getByRole('dialog');
      for (scenario of ['credit', 'partial', 'shared', 'advance', 'cancelledAdvance', 'currency', 'empty', 'direct']) {
        await page.goto(`${base}/invoice?account=${id}`);
        await overview.locator('[data-testid="account-balance"]').waitFor().catch(async error => {
          console.error({ width, role, scenario, errors: report.errors, body: await page.locator('body').innerText() });
          throw error;
        });
        assert.equal(await modal.getByRole('button', { name: 'Resumen', exact: true }).getAttribute('aria-current'), 'page');
        assert.equal(await overview.getByRole('button', { name: 'Ver facturas y pagos', exact: true }).count(), role === 'coordinador' ? 0 : 1);
        if (scenario === 'partial') {
          assert.match(await overview.innerText(), /Cerrado a la fecha cubierto/);
          assert.doesNotMatch(await overview.innerText(), /Importe definitivo|Cuenta liquidada|999,999/);
        }
        if (scenario === 'shared') assert.equal(await overview.locator('[data-testid="account-balance"]').innerText(), 'Por conciliar');
        if (scenario === 'advance') { assert.match(await overview.innerText(), /290\.00/); assert.doesNotMatch(await overview.innerText(), /Cuenta liquidada/); }
        if (scenario === 'cancelledAdvance') assert.match(await overview.innerText(), /Solicitud cancelada; revisar dinero conservado/);
        if (scenario === 'empty') { assert.match(await overview.innerText(), /Sin cotización|Sin tramos/); assert.doesNotMatch(await overview.innerText(), /Importe definitivo/); }
        if (scenario === 'currency') { assert.match(await overview.innerText(), /sin conversión/); assert.match(await overview.innerText(), /Ver por solicitud/); }
        if (scenario === 'direct') assert.match(await overview.innerText(), /Dar seguimiento al cobro directo/);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
        assert.equal(await overview.evaluate(el => el.scrollWidth > el.clientWidth), false);
        report.cases.push({ width, role, scenario });
      }
      scenario = 'credit';
      omitOverview = true;
      await page.goto(`${base}/invoice?account=${id}`);
      await overview.getByRole('alert').waitFor();
      assert.equal(await overview.locator('[data-testid="account-balance"]').count(), 0);
      assert.equal(previews, 0, 'A missing summary must not trigger a second financial read');
      omitOverview = false;
      await page.goto(`${base}/invoice?account=${id}`);
      await overview.locator('[data-testid="account-balance"]').waitFor();
      await page.screenshot({ path: path.join(output, `${role}-${width}.png`), fullPage: true });
      // Authoritative response changes on refresh; no monetary recalculation in UI.
      updated = true;
      await modal.getByRole('button', { name: 'Actualizar cuenta', exact: true }).click();
      await page.waitForFunction(() => document.querySelector('[data-testid="account-balance"]')?.textContent === '$0.00').catch(async error => {
        console.error({ width, role, details, previews, body: await modal.innerText() }); throw error;
      });
      failDetail = true;
      await modal.getByRole('button', { name: 'Actualizar cuenta', exact: true }).click();
      await modal.getByRole('alert').waitFor();
      assert.equal(await overview.locator('[data-testid="account-balance"]').count(), 0, 'Do not present cached amounts after failed refresh');
      failDetail = false;
      await modal.getByRole('button', { name: 'Actualizar cuenta', exact: true }).click();
      await overview.locator('[data-testid="account-balance"]').waitFor();
      await overview.getByRole('button', { name: 'Ver notas', exact: true }).click();
      assert.equal(await modal.getByRole('button', { name: 'Notas', exact: true }).getAttribute('aria-current'), 'page');
      await modal.getByRole('button', { name: 'Resumen', exact: true }).click();
      await overview.getByRole('button', { name: 'Consultar anticipos', exact: true }).click();
      assert.equal(await modal.getByRole('button', { name: 'Anticipos', exact: true }).getAttribute('aria-current'), 'page');
      if (role !== 'coordinador') {
        await modal.getByRole('button', { name: 'Resumen', exact: true }).click();
        await overview.getByRole('button', { name: 'Ver facturas y pagos', exact: true }).click();
        assert.equal(await modal.getByRole('button', { name: 'Facturas y pagos', exact: true }).getAttribute('aria-current'), 'page');
      }
      // Initial loading and retry, rather than a fabricated zero balance.
      let releaseDetail;
      detailGate = new Promise(resolve => { releaseDetail = resolve; });
      const previous = details;
      await page.goto(`${base}/invoice?account=${id}`);
      await modal.getByRole('status').waitFor();
      assert.equal(await overview.locator('[data-testid="account-balance"]').count(), 0);
      releaseDetail(); detailGate = null;
      await overview.locator('[data-testid="account-balance"]').waitFor();
      assert(details > previous); assert.equal(previews, 0);
      failDetail = true;
      await page.goto(`${base}/invoice?account=${id}`);
      await modal.getByRole('alert').waitFor();
      assert.equal(await overview.count(), 0);
      failDetail = false;
      await modal.getByRole('button', { name: 'Actualizar cuenta', exact: true }).click();
      await overview.locator('[data-testid="account-balance"]').waitFor();
      await page.keyboard.press('Escape');
      await modal.waitFor({ state: 'detached' });
      assert.equal(await page.getByRole('button', { name: 'Actualizar cuentas', exact: true }).isVisible(), true);
      console.log('PASS', role, width, '8 scenarios, navigation, refresh, loading, errors, no writes');
      await page.close();
    }
    assert.deepEqual(report.writes, []);
    assert.deepEqual(report.errors, []);
    report.result = 'passed';
    fs.writeFileSync(path.join(output, 'verification.json'), JSON.stringify(report, null, 2) + '\n');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
