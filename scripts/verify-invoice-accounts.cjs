// All business requests are mocked, also when checking published production assets.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const fixture = JSON.parse(fs.readFileSync(path.join(root, '.logs/invoice-after.json')));
const base = process.env.OPS_URL || 'http://127.0.0.1:5194';
const output = path.join(root, '.logs/accounts-browser'); fs.mkdirSync(output, { recursive: true });
const own = fixture.itinerary;
const invoiceId = '11111111-1111-4111-8111-111111111112';
const requestId = '11111111-1111-4111-8111-111111111113';
const uuid = '11111111-1111-4111-8111-111111111114';

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    for (const width of [1440, 390]) for (const role of ['admin', 'ops', 'coordinador']) {
      console.log('Accounts', role, width);
      const page = await browser.newPage({ viewport: { width, height: 950 } });
      page.setDefaultTimeout(20000);
      const errors = [], writes = [], searches = [];
      let invoiceCreated = false, paid = 0, advancePaid = 0, issued = false;
      let releasePayment;
      const paymentGate = new Promise(resolve => { releasePayment = resolve; });
      const customer = { id: own.customer.clientId, name: 'Empresa de prueba', creditDays: 30 };
      const invoice = () => ({ id: invoiceId, folio: 'FACT-TEST', uuid, documentType: 'invoice', purpose: 'standard', billingScope: 'segment',
        clientId: customer.id, client: customer, recipientType: 'client', recipientName: customer.name,
        amount: own.billingAllocations[0].total, amountPaid: String(paid), currency: 'MXN', status: 'emitted',
        issuedAt: '2026-10-01T12:00:00Z', dueAt: '2031-01-01T12:00:00Z', createdAt: '2026-10-01T12:00:00Z',
        lines: [], services: [], serviceNotes: [], reminders: [], paymentApplications: [],
        payments: paid ? [{ id: 'pay', amount: String(paid), method: 'transfer', receivedAt: '2026-10-01T12:00:00Z' }] : [],
      });
      const request = () => ({ id: requestId, folio: 'ANT-TEST', reservationId: own.segments[0].id, version: 1, percentage: 50,
        baseAmount: '100', requiredAmount: '50', paidAmount: String(advancePaid), appliedAmount: '0', unappliedAmount: String(advancePaid), balance: String(50 - advancePaid),
        currency: 'MXN', dueAt: '2030-01-01T12:00:00Z', fiscalTreatment: 'partial_payment', status: advancePaid ? 'partially_paid' : 'pending', payments: [], fiscalDocuments: [], createdAt: '2026-10-01T12:00:00Z' });
      await page.addInitScript(role => {
        localStorage.setItem('divoc_token', 'fixture'); localStorage.setItem('divoc_user', JSON.stringify({ id: 'actor', name: 'Prueba', email: 'ops@example.test', role }));
      }, role);
      page.on('pageerror', e => { errors.push(e.message); console.log('Page error', e.message); });
      page.on('dialog', d => d.accept());
      await page.route('**/socket.io/**', r => r.abort()); await page.routeWebSocket('**/*', s => s.close());
      await page.route('**/api/**', async route => {
        const req = route.request(), url = new URL(req.url()), p = url.pathname;
        let json = { data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 1 } };
        if (p === '/api/auth/me') json = { user: { id: 'actor', name: 'Prueba', email: 'ops@example.test', role } };
        if (p === '/api/dashboard/today') json = { afterHoursTrips: [], morningTrips: [], afternoonTrips: [], kpis: {}, alerts: { auto: [], manual: [] } };
        if (p === '/api/invoice-accounts') {
          searches.push(url.search);
          json = { data: url.searchParams.get('search') === 'sin resultados' ? [] : [{ id: own.id, folio: own.folio, customer: customer.name,
            quoteFolio: own.quote.folio, currency: 'MXN', quoted: '696', closed: '522', paid: String(paid), outstanding: String(522 - paid),
            segmentCount: 6, closedCount: 3, requiredCount: 3, sharedPartialInvoices: 0,
            clientId: customer.id, openedAt: '2026-10-01T18:00:00Z', inOperation: false, pendingClosure: 0, needsCollection: true, needsReconciliation: false, unappliedAdvances: '0' }],
            total: url.searchParams.get('search') === 'sin resultados' ? 0 : 1, page: 1, limit: 20,
            viewCounts: { all: 1, operation: 0, closing: 0, collection: 1, reconciliation: 0 },
            summary: [{ currency: 'MXN', closed: '522', paid: String(paid), outstanding: String(522 - paid), unappliedAdvances: '0' }] };
          if (!json.total) { json.summary = []; json.viewCounts = { all: 0, operation: 0, closing: 0, collection: 0, reconciliation: 0 }; }
        }
        if (p === '/api/invoice-accounts/clients') json = { clients: [{ ...customer, commercialName: 'Empresa comercial' }] };
        if (p === '/api/invoice-accounts/' + own.id) {
          const itinerary = structuredClone(own);
          if (issued) itinerary.notes = [{ id: 'note', folio: 'NOT-TEST', billingScope: 'segment', total: '145', status: 'issued' }];
          json = { itinerary, invoices: invoiceCreated && role !== 'coordinador' ? [invoice()] : [], paymentRequests: [request()],
            history: [{ id: 'event', type: 'financial_closed', at: '2026-10-01T12:00:00Z', actor: 'Operaciones', reason: 'Corte aprobado', folio: own.segments[0].folio }], historyHasMore: false };
        }
        if (p.endsWith('/invoice/preview')) json = { invoice: fixture.partial };
        if (p === '/api/clients/' + customer.id) json = { client: customer };
        if (p.endsWith('/uninvoiced-notes')) json = { notes: [] };
        if (p.endsWith('/uninvoiced-services')) json = { services: [] };
        if (p.endsWith('/uninvoiced-allocations')) json = { allocations: own.billingAllocations };
        if (p.endsWith('/segment-availability')) json = { segments: [
          ...own.billingAllocations.map(a => ({ ...a, clientId: customer.id, passengerCount: 1, invoiceEligible: true, noteEligible: true })),
          { ...own.billingAllocations[0], serviceId: 'another-service', itineraryId: 'another-account', reservationFolio: 'OTHER-ACCOUNT', invoiceEligible: true },
        ] };
        if (p === '/api/invoices/' + invoiceId) json = { invoice: invoice() };
        if (req.method() !== 'GET' && !p.endsWith('/invoice/preview')) {
          const body = req.postDataJSON(); writes.push({ path: p, body });
          if (p === '/api/invoices') { invoiceCreated = true; json = { invoice: invoice() }; }
          else if (p === '/api/invoices/' + invoiceId + '/payments') { await paymentGate; paid += body.amount; json = { invoice: invoice() }; }
          else if (p === '/api/payment-requests/' + requestId + '/payments') { advancePaid += body.amount; json = { paymentRequest: request() }; }
          else if (p === '/api/itineraries/' + own.id + '/notes') { issued = true; json = { note: {} }; }
          else throw new Error('Unexpected mutation: ' + p);
        }
        await route.fulfill({ json });
      });
      try {
        await page.goto(base + '/invoice');
        const modal = page.getByRole('dialog', { name: 'Invoice · Administración de cuentas' });
        await page.getByRole('button', { name: new RegExp(own.folio) }).waitFor();
        assert.equal(await page.getByRole('dialog').count(), 0, 'Accounts are displayed directly in the page');
        assert.equal(await page.getByRole('button', { name: /Abrir Invoice/i }).count(), 0);
        if (role === 'admin') await page.screenshot({ path: path.join(output, 'list-' + width + '.png'), fullPage: true });
        assert.equal(await page.getByRole('link', { name: 'Invoice', exact: true }).count(), 1);
        await page.locator('summary').click();
        await page.getByLabel('Buscar cliente').fill('comercial');
        await page.getByRole('button', { name: 'Empresa de prueba Empresa comercial', exact: true }).click();
        if (width < 768) await page.getByRole('button', { name: 'Fechas, orden y cierres' }).click();
        await page.getByLabel('Alta desde', { exact: true }).fill('2026-10-01');
        await page.getByLabel('Alta hasta', { exact: true }).fill('2026-10-31');
        await page.getByLabel('Orden de cuentas').selectOption('oldest');
        await page.getByRole('navigation', { name: 'Pendientes de cuentas' }).getByRole('button', { name: /Por cobrar/ }).click();
        await page.getByRole('button', { name: 'Guardar vista', exact: true }).click();
        await page.getByLabel('Nombre de la vista').fill('Cliente · Octubre');
        await page.getByRole('button', { name: 'Guardar filtros', exact: true }).click();
        await page.getByRole('button', { name: 'Limpiar filtros', exact: true }).click();
        await page.reload();
        await page.getByLabel('Vistas guardadas').selectOption('Cliente · Octubre');
        if (width < 768) await page.getByRole('button', { name: 'Fechas, orden y cierres' }).click();
        await page.getByRole('button', { name: new RegExp(own.folio) }).waitFor();
        assert.equal(await page.getByLabel('Alta desde', { exact: true }).inputValue(), '2026-10-01');
        assert.equal(await page.getByLabel('Orden de cuentas').inputValue(), 'oldest');
        assert.match(await page.locator('summary').innerText(), /Empresa de prueba/);
        assert(searches.some(q => q.includes('clientId=' + customer.id) && q.includes('sort=oldest') && q.includes('view=collection') && q.includes('from=2026-10-01')));
        await page.getByLabel('Alta desde', { exact: true }).fill('2026-11-01');
        await page.getByRole('alert').filter({ hasText: 'Revisa el periodo' }).waitFor();
        assert.equal(await page.getByRole('button', { name: 'Guardar vista', exact: true }).isDisabled(), true);
        await page.getByLabel('Alta desde', { exact: true }).fill('2026-10-01');
        await page.getByLabel('Buscar cuentas').pressSequentially('sin resultados');
        await page.getByText('No hay cuentas para esta búsqueda.').waitFor();
        await page.getByLabel('Buscar cuentas').fill('');
        await page.getByLabel('Estado de cierres').selectOption('closed');
        await page.getByRole('button', { name: new RegExp(own.folio) }).waitFor();
        if (width < 768) await page.getByRole('button', { name: 'Ocultar filtros' }).click();
        if (role === 'admin') await page.screenshot({ path: path.join(output, 'filtered-' + width + '.png'), fullPage: true });
        await page.getByRole('button', { name: new RegExp(own.folio) }).click();
        await modal.getByRole('navigation', { name: 'Administración de la cuenta' }).waitFor();
        assert(searches.some(q => q.includes('state=closed')));
        await modal.getByRole('button', { name: 'Notas', exact: true }).click();
        await modal.getByRole('checkbox').first().check();
        await modal.getByRole('button', { name: 'Emitir Nota (1)', exact: true }).click();
        await modal.getByText('NOT-TEST', { exact: true }).waitFor();
        assert.equal(writes.at(-1).body.serviceIds[0], own.billingAllocations[0].serviceId);
        if (role !== 'coordinador') {
          await modal.getByRole('button', { name: 'Facturas y pagos', exact: true }).click();
          await modal.getByRole('button', { name: 'Registrar factura / CFDI', exact: true }).click();
          await modal.getByRole('checkbox').first().waitFor();
          assert.equal(await modal.getByText('OTHER-ACCOUNT').count(), 0);
          assert.equal(await modal.getByLabel('Empresa receptora o responsable').isDisabled(), true);
          await modal.getByRole('checkbox').first().check();
          await modal.getByLabel('UUID CFDI (opcional)').fill(uuid);
          assert.equal(await page.getByRole('dialog').count(), 1, 'Invoice creation stays in the same modal');
          await modal.getByRole('button', { name: 'Registrar CFDI emitido', exact: true }).click();
          await modal.getByRole('button', { name: /FACT-TEST/ }).click();
          await modal.getByRole('button', { name: 'Registrar pago', exact: true }).click();
          await modal.getByLabel('Importe *', { exact: true }).fill('25');
          await modal.getByRole('button', { name: /Guardar pago|Confirmar pago|Registrar pago/ }).last().click();
          await page.waitForFunction(() => [...document.querySelectorAll('button')].some(b => b.textContent.includes('Todas las cuentas') && b.disabled));
          assert.equal(paid, 0, 'The mock holds the write pending until the busy checks finish');
          await page.keyboard.press('Escape');
          assert.equal(await modal.isVisible(), true, 'Cannot close the account while a payment is pending');
          assert.equal(await modal.getByRole('button', { name: 'Todas las cuentas', exact: true }).isDisabled(), true);
          releasePayment();
          await page.waitForFunction(() => !document.querySelector('#invoice-payment-amount'));
          assert.equal(paid, 25);
          assert.equal(writes.find(w => w.path === '/api/invoices').body.serviceIds[0], own.billingAllocations[0].serviceId);
          assert.equal(await page.getByRole('dialog').count(), 1, 'Payments stay in the same modal');
        } else assert.equal(await modal.getByRole('button', { name: 'Facturas y pagos', exact: true }).count(), 0);
        await modal.getByRole('button', { name: 'Anticipos', exact: true }).click();
        await modal.getByRole('button', { name: 'Registrar anticipo recibido', exact: true }).click();
        await modal.getByLabel('Importe del anticipo').fill('10');
        await modal.getByRole('button', { name: 'Confirmar anticipo recibido', exact: true }).click();
        await modal.getByRole('status').filter({ hasText: 'Anticipo registrado' }).waitFor();
        assert.equal(advancePaid, 10);
        await modal.getByRole('button', { name: 'Historial', exact: true }).click();
        await modal.getByText('Corte aprobado').waitFor();
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
        await page.screenshot({ path: path.join(output, role + '-' + width + '.png'), fullPage: true });
        await page.keyboard.press('Escape'); await modal.waitFor({ state: 'detached' });
        await page.getByLabel('Buscar cuentas').waitFor();
        assert.equal(await page.getByLabel('Estado de cierres').inputValue(), 'closed');
        await page.getByRole('button', { name: new RegExp(own.folio) }).click();
        await modal.getByRole('button', { name: 'Todas las cuentas', exact: true }).click();
        await modal.waitFor({ state: 'detached' });
        await page.getByRole('link', { name: 'Invoice', exact: true }).click();
        await page.getByLabel('Buscar cuentas').waitFor();
        assert.equal(await page.getByRole('dialog').count(), 0, 'Menu revisit keeps the account list visible');
        assert.deepEqual(errors, []);
        console.log('PASS', role, width, 'menu, search, filter, notes, scoped invoices/payments, advances, history, one modal');
      } catch (error) { console.log(await page.locator('body').innerText()); await page.screenshot({ path: path.join(output, 'failure.png') }); throw error; }
      finally { await page.close(); }
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
