const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { fixture } = require('./verify-account-overview.cjs');
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..'), origin = 'https://account-access.example.test';
const out = path.join(root, '.logs/account-access-browser'), dist = process.env.OPS_DIST;
const id = '11111111-1111-4111-8111-111111111111', sid = '21111111-1111-4111-8111-111111111111';
function data() {
  const { account, invoice } = fixture('credit');
  const itinerary = account.itinerary;
  itinerary.quote = { ...itinerary.quote, status: 'published', version: 1, validUntil: '2030-12-01T18:00:00Z', publishedAt: '2026-10-01T18:00:00Z', deliveries: [] };
  itinerary.customer.email = 'contact@example.test';
  const res = { id: sid, folio: 'RSV-ACCESS', passengerName: 'Pasajero prueba', passengers: 1, luggage: 0, channel: 'phone',
    paymentType: 'cxc', pickup: 'Hotel', dropoff: 'Aeropuerto', category: 'local', budgetAmount: '1000',
    scheduledAt: '2026-10-03T18:00:00Z', originalScheduledAt: '2026-10-03T18:00:00Z', originalScheduleSource: 'captured',
    actualServiceAt: '2026-10-03T18:00:00Z', startedAt: '2026-10-03T18:00:00Z', updatedAt: '2026-10-03T20:00:00Z',
    status: 'completed', operationalStatus: 'completed', completedAt: null, creditAgreement: null,
    driver: null, vehicle: null, client: { id, name: 'Cliente prueba', creditDays: 30 }, service: null,
    itinerary: { id, folio: itinerary.folio, segmentCount: 1, directCollectionMode: 'per_segment' }, itinerarySequence: 1,
    requestDraft: false, waitingTimeMarksCount: 0, waitingTimeTotalMarksCount: 0, stops: [], passengerAssignments: [], createdAt: '2026-10-01T18:00:00Z' };
  const draft = { clientId: null, customerName: 'Contacto prueba', customerCompany: '', customerEmail: 'contact@example.test', customerPhone: '', channel: 'whatsapp',
    paymentType: 'direct', paymentMethod: 'transfer', validUntil: '2030-12-01T18:00:00Z',
    segments: [{ key: sid, pickup: 'Hotel', dropoff: 'Aeropuerto', scheduledAt: res.scheduledAt, passengers: 1, vehicleClass: 'sedan', amount: 1000 }],
    servicePercent: 0, vatPercent: 16, tolls: 0, floorFee: 0, pets: 0, additionalPurchases: 0,
    discount: { type: 'none', value: 0, reason: '' }, inclusions: '', exclusions: '', paymentConditions: '' };
  const pricing = { servicePercent: '0', serviceAmount: '0', discount: { amount: '0' }, vatPercent: '16', vatAmount: '160', invoiceTotal: '1160' };
  const quotation = { id, folio: 'COT-ACCESS', revision: 1, state: 'published', customerName: draft.customerName, draft, pricing, quote: itinerary.quote, history: [] };
  return { account, invoice, itinerary, res, quotation, pricing };
}
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true }), report = { runs: [], writes: [], errors: [] };
  try {
    for (const width of [1440, 390]) for (const role of ['admin', 'ops', 'coordinador']) for (const source of ['quotation', 'legacy', 'reservation']) {
      const page = await browser.newPage({ viewport: { width, height: 1050 } }); page.setDefaultTimeout(15000);
      const d = data(); let access = 'absent', detailError = true, detailReads = 0;
      page.on('pageerror', e => { report.errors.push(e.message); console.error(e.stack); });
      await page.addInitScript(role => { localStorage.setItem('divoc_token', 'synthetic'); localStorage.setItem('divoc_user', JSON.stringify({ id: 'test-user', name: 'Prueba', email: 'test@example.test', role })); }, role);
      await page.routeWebSocket('**/*', socket => socket.close());
      await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.fallback() : route.abort());
      await page.route(`${origin}/**`, async route => {
        const req = route.request(), p = new URL(req.url()).pathname;
        if (p.endsWith('/invoice/preview')) return route.fulfill({ json: { invoice: d.invoice } });
        if (p.endsWith('/calculate')) return route.fulfill({ json: { pricing: d.pricing } });
        if (req.method() !== 'GET') report.writes.push({ source, path: p, method: req.method() });
        if (p === `/api/invoice-accounts/${id}/access`) return route.fulfill({ status: access === 'error' ? 503 : 200, json: access === 'error' ? { error: 'Error temporal' } : { accountId: access === 'absent' ? null : id } });
        if (p === `/api/invoice-accounts/${id}`) { detailReads++; return route.fulfill({ status: detailError ? 503 : 200, json: detailError ? { error: 'Cuenta temporalmente no disponible' } : d.account }); }
        if (p === `/api/quotations/${id}`) return route.fulfill({ status: source === 'legacy' ? 404 : 200, json: source === 'legacy' ? { error: 'Anterior' } : { quotation: d.quotation } });
        if (p === `/api/quotations/${id}/itinerary` || p === `/api/reservations/${sid}/itinerary`) return route.fulfill({ json: { itinerary: d.itinerary } });
        if (p.includes('/pdf')) return route.fulfill({ status: 503, json: { error: 'PDF sintético no disponible' } });
        if (p === `/api/reservations/${sid}`) return route.fulfill({ json: { reservation: d.res } });
        if (p === `/api/reservations/${sid}/events`) return route.fulfill({ json: { events: [] } });
        if (p === `/api/reservations/${sid}/payment-request`) return route.fulfill({ json: { paymentRequest: null } });
        if (p === '/api/reservations') return route.fulfill({ json: { data: [d.res], meta: { total: 1, page: 1, totalPages: 1 } } });
        if (p === '/api/dashboard/today') return route.fulfill({ json: { afterHoursTrips: [], morningTrips: [], afternoonTrips: [], kpis: {}, alerts: { auto: [], manual: [] } } });
        if (p.startsWith('/api/')) return route.fulfill({ json: { data: [], meta: { total: 0, totalPages: 1 }, notifications: [], unreadCount: 0 } });
        const file = p.startsWith('/assets/') || p.endsWith('.svg') ? p.slice(1) : 'index.html';
        return route.fulfill({ path: path.join(dist, file), contentType: file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.svg') ? 'image/svg+xml' : 'text/html' });
      });
      const url = `${origin}/${source === 'reservation' ? 'reservaciones?open=' + sid : 'cotizaciones?open=' + id}`;
      const open = page.getByRole('button', { name: 'Abrir cuenta del servicio', exact: true });
      await page.goto(url);
      await page.getByText('Sin cuenta disponible:', { exact: false }).waitFor(); assert.equal(await open.count(), 0); assert.equal(detailReads, 0);
      access = 'error'; await page.goto(url);
      await page.getByRole('button', { name: 'Reintentar acceso a cuenta' }).waitFor().catch(async e => { console.error({source,role,width,body:await page.locator('body').innerText()});throw e; }); assert.equal(await open.count(), 0);
      access = 'ready'; await page.getByRole('button', { name: 'Reintentar acceso a cuenta' }).click(); await open.waitFor();
      let draftField;
      if (source === 'quotation') draftField = page.getByLabel('Condiciones particulares de pago');
      else if (source === 'legacy') draftField = page.getByLabel('Evidencia de aceptación por WhatsApp');
      else {
        const panel = page.getByRole('region', { name: 'Crédito y evidencia de realización' });
        await panel.getByRole('button', { name: 'Registrar fecha pactada', exact: true }).click();
        draftField = panel.getByLabel('Motivo', { exact: false });
      }
      await draftField.fill('Captura local conservada');
      const sourceUrl = page.url();
      await open.click();
      const account = page.getByRole('dialog', { name: 'Invoice · Administración de cuentas', exact: true });
      await account.getByRole('alert').waitFor(); assert.equal(await page.getByRole('dialog').count(), 1);
      assert.equal(await page.getByTestId('account-balance').count(), 0);
      detailError = false; await account.getByRole('button', { name: 'Actualizar cuenta', exact: true }).click();
      await account.getByTestId('account-balance').waitFor();
      assert.equal(await account.getByRole('button', { name: 'Facturas y pagos', exact: true }).count(), role === 'coordinador' ? 0 : 1);
      assert.equal(page.url(), sourceUrl);
      if (role === 'admin') await page.screenshot({ path: path.join(out, `${source}-${width}.png`), fullPage: true });
      await account.getByRole('button', { name: source === 'reservation' ? 'Volver a reservación' : 'Volver a cotización', exact: true }).click();
      assert.equal(await draftField.inputValue(), 'Captura local conservada');
      await open.click(); await account.getByTestId('account-balance').waitFor(); await page.keyboard.press('Escape');
      await account.waitFor({ state: 'hidden' }); assert.equal(await draftField.inputValue(), 'Captura local conservada');
      await open.click(); await account.getByTestId('account-balance').waitFor(); await account.getByRole('button', { name: 'Cerrar', exact: true }).click();
      assert.equal(await draftField.inputValue(), 'Captura local conservada');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      report.runs.push({ width, role, source, detailReads, returnButton: true, escape: true, close: true, unsavedPreserved: true, unavailableAndRetry: true });
      console.log('PASS', width, role, source); await page.close();
    }
    assert.deepEqual(report.errors, []); assert.deepEqual(report.writes, []);
    fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
