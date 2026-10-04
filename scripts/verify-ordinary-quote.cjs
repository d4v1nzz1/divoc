// Built OPS app with synthetic API responses; no real requests or payments.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const base = process.env.OPS_URL || 'http://127.0.0.1:5199';
const output = path.resolve(__dirname, '../.logs/ordinary-browser');
const id = '11111111-1111-4111-8111-111111111111';
const sid = '21111111-1111-4111-8111-111111111111';
function fixture(scenario, saved = false) {
  const legacy = scenario === 'legacy', night = scenario === 'night';
  const date = night ? '2030-01-10T08:00:00Z' : '2030-01-10T18:00:00Z';
  const total = legacy || !saved ? '1508.00' : night ? '1760.88' : '1531.20';
  const pricing = { baseTariffCost: '1000.00', servicePercent: '10.00', serviceAmount: legacy || !saved ? '100.00' : '120.00',
    serviceSubtotal: legacy || !saved ? '1100.00' : '1120.00', tolls: '0.00', floorFee: '0.00', pets: '0.00', additionalPurchases: '0.00',
    additionalCostsSubtotal: '1000.00', waitingTime: '200.00', preDiscountSubtotal: legacy || !saved ? '1300.00' : night ? '1518.00' : '1320.00',
    discount: { type: 'none', value: '0.00', reason: '', amount: '0.00' }, preTaxSubtotal: '1300.00', vatPercent: '16.00', vatAmount: '208.00', invoiceTotal: total,
    updatedAt: '2026-10-03T18:00:00Z', updatedByName: 'Operador de prueba',
    ...(saved ? { calculationVersion: 'ordinary-quote.v2', serviceBaseAmount: '1200.00', nightAmount: night ? '198.00' : '0.00', nightPercent: '15.00' } : {}),
  };
  const segment = { id: sid, folio: 'RSV-PRUEBA', sequence: 1, scheduledAt: date, status: 'completed', operationalStatus: 'completed',
    pickup: 'Origen', dropoff: 'Destino', passengers: 1, luggage: 0, category: 'local', paymentType: 'cxc', directPaymentMethod: null,
    budgetAmount: '1000.00', waitingCost: '200.00', adjustment: '0.00', finalAmount: '1200.00', isClosed: true,
    service: { fare: '1200.00', tip: '0.00', total, paidAt: null }, manifestComplete: true, passengerAllocations: [], stops: [], mergedInto: null, driver: null, vehicle: null };
  return { id, folio: 'ITN-PRUEBA', designStatus: 'in_design', customer: { clientId: null, company: 'Empresa de prueba', name: 'Cliente de prueba', email: '' },
    createdAt: date, segmentCount: 1, isMultiSegment: false, closedSegmentCount: 1, readyForFinalReceipt: false, eligibleForNote: false,
    noteBlockReason: null, note: null, notes: [], billingAllocations: [],
    quote: legacy ? { id: '41111111-1111-4111-8111-111111111111', folio: 'COT-ANTERIOR', status: 'accepted', budgetTotal: '1508.00', currency: 'MXN' } : null,
    quoteTermsAddendum: null, quoteContractTerms: { contractType: 'service_included', vatRate: 'standard_16', servicePercent: '10.00', vatPercent: '16.00', source: 'client_contract_live' },
    quoteContractTermsIssue: null, quotePricing: pricing, quoteHasUnpublishedChanges: false, manifestLocked: false, manifestComplete: true,
    passengerManifest: [], passengerTotals: [], mergedInto: null, activeMerge: null, nextPendingSegment: null,
    totals: { budgetTotal: '1000.00', waitingCostTotal: '200.00', adjustmentTotal: '0.00', fareTotal: '1200.00', tipTotal: '0.00', serviceTotal: '120.00', nightTotal: '0.00', vatTotal: '211.20', noteTotal: total, finalAmountAccumulated: total }, segments: [segment] };
}
(async () => {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const report = { cases: [], errors: [] };
  try {
    for (const width of [1440, 390]) for (const role of ['admin', 'ops', 'coordinador']) for (const scenario of ['day', 'night', 'legacy']) {
      const page = await browser.newPage({ viewport: { width, height: 1000 } });
      let saved = false, writes = 0;
      page.on('pageerror', e => report.errors.push(e.message));
      await page.addInitScript(role => {
        localStorage.setItem('divoc_token', 'synthetic');
        localStorage.setItem('divoc_user', JSON.stringify({ id: 'tester', name: 'Operador de prueba', email: 'test@example.test', role }));
      }, role);
      await page.routeWebSocket('**/*', socket => socket.close());
      await page.route('**/socket.io/**', route => route.abort());
      await page.route('**/api/**', async route => {
        const req = route.request(), url = new URL(req.url());
        if (url.pathname === '/api/quotations/' + id) return route.fulfill({ status: 404, json: { message: 'Itinerario anterior' } });
        if (url.pathname === '/api/itineraries/' + id + '/quote-pricing') {
          assert.equal(req.method(), 'PUT');
          assert.deepEqual(req.postDataJSON(), { servicePercent: 10, tolls: 0, floorFee: 0, pets: 0, additionalPurchases: 0, vatPercent: 16, discount: { type: 'none', value: 0, reason: '' } });
          saved = true; writes++;
          return route.fulfill({ json: { itinerary: fixture(scenario, true) } });
        }
        let json = { data: [], meta: { total: 0, page: 1, totalPages: 1 } };
        if (url.pathname === '/api/quotations/' + id + '/itinerary') json = { itinerary: fixture(scenario, saved) };
        if (url.pathname === '/api/dashboard/today') json = { afterHoursTrips: [], morningTrips: [], afternoonTrips: [], kpis: {}, alerts: { auto: [], manual: [] } };
        return route.fulfill({ json });
      });
      await page.goto(base + '/cotizaciones?open=' + id);
      const total = page.getByText('Total neto · Invoice', { exact: true }).locator('..');
      await total.waitFor();
      const expected = scenario === 'legacy' ? '1,508.00' : scenario === 'night' ? '1,760.88' : '1,531.20';
      await page.waitForFunction(({ expected }) => document.body.innerText.includes(expected), { expected });
      assert.ok((await total.innerText()).includes(expected));
      const button = page.getByRole('button', { name: 'Guardar cambios de cálculo' });
      if (scenario === 'legacy') assert.equal(await button.isDisabled(), true);
      else {
        assert.match(await page.locator('body').innerText(), /Recargo horario/);
        await button.click();
        await page.getByText('Esta vista previa incluye espera en el servicio', { exact: false }).waitFor({ state: 'hidden' });
        assert.equal(writes, 1);
        assert.ok((await total.innerText()).includes(expected));
      }
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
      assert.equal(overflow, false);
      if (role === 'admin' && scenario === 'night') await page.screenshot({ path: path.join(output, `night-${width}.png`), fullPage: true });
      report.cases.push({ width, role, scenario, expected, writes });
      await page.close();
    }
    assert.deepEqual(report.errors, []);
    fs.writeFileSync(path.join(output, 'verification.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ passed: report.cases.length, errors: report.errors }));
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
