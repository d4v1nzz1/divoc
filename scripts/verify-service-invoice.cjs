// All API/socket requests are intercepted, including when checking published assets.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const base = process.env.OPS_URL || 'http://127.0.0.1:5194';
const surface = process.env.INVOICE_SURFACE || 'cotizaciones';
const root = path.resolve(__dirname, '..');
const before = JSON.parse(fs.readFileSync(path.join(root, '.logs/invoice-before.json')));
const after = JSON.parse(fs.readFileSync(path.join(root, '.logs/invoice-after.json')));
const output = path.join(root, '.logs/invoice-browser');
fs.mkdirSync(output, { recursive: true });

(async () => {
  console.log('Launching invoice browser checks');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    for (const width of [1440, 390]) {
      for (const role of ['admin', 'ops', 'coordinador']) {
        const page = await browser.newPage({ viewport: { width, height: 950 } });
        page.setDefaultTimeout(15000);
        console.log('Checking', role, width);
        const errors = [], writes = [];
        let closed = false, failClose = false, direct = false;
        page.on('pageerror', error => { errors.push(error.message); console.log('Page error:', error.message); });
        await page.addInitScript(role => {
          localStorage.setItem('divoc_token', 'fixture');
          localStorage.setItem('divoc_user', JSON.stringify({ id: 'actor', name: 'Equipo de prueba', email: 'ops@example.test', role }));
        }, role);
        await page.route('**/socket.io/**', route => route.abort());
        await page.routeWebSocket('**/*', socket => socket.close());
        await page.route('**/api/**', async route => {
          const request = route.request(), url = new URL(request.url());
          const fixture = closed ? after : before;
          const paged = { data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 1 } };
          let json = paged;
          if (url.pathname === '/api/dashboard/today') json = { afterHoursTrips: [], morningTrips: [], afternoonTrips: [], kpis: { pendingCollectionCount: 0 }, alerts: { auto: [], manual: [] } };
          if (url.pathname === '/api/auth/me') json = { user: { id: 'actor', name: 'Equipo de prueba', email: 'ops@example.test', role } };
          if (url.pathname === '/api/quotations/' + before.itinerary.id) return route.fulfill({ status: 404, json: { error: 'Use legacy itinerary' } });
          if (url.pathname === '/api/invoice-accounts/' + before.itinerary.id) json = { itinerary: fixture.itinerary, paymentRequests: [], invoices: [], history: [], historyHasMore: false };
          if (url.pathname.endsWith('/itinerary')) json = { itinerary: fixture.itinerary };
          if (url.pathname === '/api/reservations/' + before.reservation.id) json = { reservation: fixture.reservation };
          if (url.pathname.endsWith('/events')) json = { events: [] };
          if (url.pathname.endsWith('/payment-request')) json = { paymentRequest: null };
          if (url.pathname.endsWith('/invoice/preview')) {
            const body = request.postDataJSON();
            json = { invoice: structuredClone(body.mode === 'early' ? fixture.early : fixture.partial) };
            if (direct && !closed) {
              json.invoice.directPaymentTotal = '522.00';
              json.invoice.rows.forEach(row => row.paymentMethod = 'cash');
            }
          } else if (request.method() !== 'GET') {
            writes.push({ path: url.pathname, body: request.postDataJSON() });
            if (!url.pathname.endsWith('/invoice/close')) throw new Error('Unexpected mutation: ' + url.pathname);
            if (failClose) return route.fulfill({ status: 409, json: { error: 'La cuenta cambió. Actualice la vista previa antes de confirmar.' } });
            closed = true;
            json = { replayed: false, closedIds: before.early.closeIds, cancelledIds: before.early.cancelIds };
          }
          await route.fulfill({ json });
        });
        await page.goto(base + '/' + surface + '?open=' + (surface === 'reservaciones' ? before.reservation.id : before.itinerary.id));
        if (surface === 'reservaciones') await page.getByRole('button', { name: 'Cierre y documentos', exact: true }).click();
        console.log('Quotation loaded');
        const card = page.getByRole('button', { name: /Invoice/ });
        await card.waitFor().catch(async error => { console.log(await page.locator('body').innerText()); await page.screenshot({ path: path.join(output, 'failure.png') }); throw error; });
        assert.equal(writes.length, 0);
        await card.click();
        let dialog = page.getByRole('dialog', { name: 'Invoice · Administración de cuentas', exact: true });
        await dialog.waitFor();
        await dialog.getByLabel('Acción de cierre').selectOption('early');
        await dialog.getByText('3 nuevos cierres · 3 tramos por cancelar').waitFor();
        assert.equal(await dialog.getByRole('cell', { name: 'Se cancelará', exact: true }).count(), 3);
        await dialog.getByLabel('Motivo del corte').pressSequentially('El cliente ya no requiere el servicio restante.');
        assert.equal(await dialog.getByLabel('Motivo del corte').inputValue(), 'El cliente ya no requiere el servicio restante.');
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
        await page.screenshot({ path: path.join(output, surface + '-' + role + '-' + width + '.png'), fullPage: true });
        // Escape closes only the nested invoice; quotation remains open and focus returns.
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'detached' });
        assert.equal(await page.getByRole('dialog').count(), surface === 'reservaciones' ? 0 : 1);
        await card.waitFor();
        await card.click();
        dialog = page.getByRole('dialog', { name: 'Invoice · Administración de cuentas', exact: true });
        direct = true;
        await dialog.getByLabel('Acción de cierre').selectOption('early');
        await dialog.getByRole('button', { name: 'Actualizar', exact: true }).click();
        await dialog.getByLabel('Motivo del corte').fill('Cliente solicita terminar aquí');
        const review = dialog.getByRole('button', { name: 'Revisar terminación anticipada' });
        await dialog.getByText(/Confirmo que se recibió el cobro directo/).waitFor();
        assert.equal(await review.isDisabled(), true);
        await dialog.getByRole('checkbox').check();
        await review.click();
        assert.equal(writes.length, 0, 'Review never commits');
        failClose = true;
        await dialog.getByRole('button', { name: 'Confirmar cierre', exact: true }).click();
        await dialog.getByText(/La cuenta cambió/).waitFor();
        assert.equal(closed, false);
        assert.equal(writes.length, 1);
        failClose = false;
        await dialog.getByRole('checkbox').check();
        await review.click();
        await dialog.getByRole('button', { name: 'Confirmar cierre', exact: true }).click();
        await dialog.getByRole('status').filter({ hasText: /Servicio terminado anticipadamente/ }).waitFor();
        assert.equal(writes.length, 2);
        const command = writes[1].body;
        assert.equal(command.mode, 'early');
        assert.equal(command.throughReservationId, before.early.throughReservationId);
        assert.equal(command.confirmDirectPayment, true);
        assert.equal(command.expectedVersion, before.early.version);
        assert.equal(command.reason, 'Cliente solicita terminar aquí');
        await dialog.getByRole('cell', { name: 'Cancelado', exact: true }).first().waitFor();
        assert.equal(await dialog.getByRole('cell', { name: 'Cancelado', exact: true }).count(), 3);
        assert.deepEqual(errors, []);
        console.log('PASS', role, width, 'preview, reason typing, nested focus, direct acknowledgment, conflict, early close');
        await page.close();
      }
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
