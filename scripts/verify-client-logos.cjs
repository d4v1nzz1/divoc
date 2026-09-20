// UI checks with isolated API fixtures; does not modify client records.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const base = process.env.OPS_URL || 'http://localhost:5173';
const output = path.resolve(__dirname, '../.logs/client-logos');
fs.mkdirSync(output, { recursive: true });
const paginated = data => ({ data, meta: { page: 1, totalPages: 1, total: data.length, openCount: 0, reservationRequestOpenCount: 0 } });
const user = { id: 'test-admin', name: 'Admin Prueba', role: 'admin', email: 'admin@example.test' };
const group = { id: '11111111-1111-4111-8111-111111111111', name: 'CORP 1', systemKey: null, notes: null, _count: { clients: 1 }, rates: [] };

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    for (const width of [1440, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 1000 } });
      const errors = [], writes = [];
      page.on('pageerror', error => errors.push(error.message));
      const client = { id: 'client-1', name: 'Cliente Corporativo S.A. de C.V.', commercialName: 'ACME', rfc: 'ABC010101AAA', logo: null, active: true, creditDays: 30, creditLimit: '40000', tipAllowed: true, vatRate: 'standard_16', contractType: 'without_service', rateGroupId: group.id, rateGroup: group, receptionDays: null };
      const trip = () => ({ id: 'trip-1', folio: 'RSV-202609-000257', scheduledAt: '2026-09-20T19:55:00Z', scheduledEndAt: null, category: 'local', passengerName: 'Pasajero', passengers: 1, pickup: 'Aeropuerto Internacional', dropoff: 'Hotel', status: 'cancelled', operationalStatus: 'cancelled', driverConfirmedAt: null, client: { id: client.id, name: client.commercialName, logo: client.logo }, driver: { id: 'driver-1', name: 'Conductor Prueba' }, vehicle: { id: 'vehicle-1', plate: 'DIV123', brand: 'Kia', model: 'Forte' }, fare: '1400', payment: 'CXC', invoiceTreatment: 'unavailable', comments: null });
      const summary = () => ({ operationalDate: '2026-09-20', generatedAt: new Date().toISOString(), timeZone: 'America/Ciudad_Juarez', kpis: { totalServices: 1, afterHours: 0, morning: 0, afternoon: 1, cruce: 0, cruceExpress: 0, local: 1, localElPaso: 0, passengers: 1, directPaymentCount: 0, cxcCount: 1, courtesyCount: 0, prepaid50Count: 0, prepaid100Count: 0, completed: 0, active: 0, unitsInService: 0, incidents: 1, pendingCollectionCount: 0 }, financial: { totalRevenue: '1400', directPaymentRevenue: '0', cxcRevenue: '1400', courtesyRevenue: '0', prepaid50Revenue: '0', prepaid100Revenue: '0', pendingCollectionCount: 0, avgPerTrip: '1400', avgPerPassenger: '1400' }, afterHoursTrips: [], morningTrips: [], afternoonTrips: [trip(), { ...trip(), id: 'trip-2', folio: 'RSV-202609-000258', client: null }], revenueByCategory: [], revenueByVehicle: [], topClients: [], pendingInvoices: [], upcomingCollections: [], alerts: { auto: [], manual: [] } });
      await page.addInitScript(user => {
        localStorage.setItem('divoc_user', JSON.stringify(user));
        localStorage.setItem('divoc_token', 'test-fixture');
      }, user);
      await page.route('**/socket.io/**', route => route.abort());
      await page.routeWebSocket('**/*', ws => ws.close());
      await page.route('**/api/**', route => {
        const request = route.request(), pathname = new URL(request.url()).pathname;
        if (pathname === '/api/clients/client-1' && request.method() === 'PATCH') {
          const payload = request.postDataJSON();
          writes.push(payload);
          Object.assign(client, payload);
          return route.fulfill({ json: { client } });
        }
        if (pathname === '/api/clients' && request.method() === 'POST') {
          const payload = request.postDataJSON();
          writes.push(payload);
          return route.fulfill({ json: { client: { ...client, ...payload } } });
        }
        if (pathname === '/api/clients') return route.fulfill({ json: paginated([client]) });
        if (pathname === '/api/clients/client-1') return route.fulfill({ json: { client } });
        if (pathname === '/api/rate-groups') return route.fulfill({ json: paginated([group]) });
        if (pathname === '/api/dashboard/today') return route.fulfill({ json: summary() });
        if (pathname === '/api/dashboard/collections') return route.fulfill({ json: { collections: [] } });
        return route.fulfill({ json: paginated([]) });
      });
      await page.goto(`${base}/clientes`);
      const png = await page.evaluate(() => {
        const canvas = document.createElement('canvas'); canvas.width = 320; canvas.height = 120;
        const ctx = canvas.getContext('2d'); ctx.fillStyle = '#237ea3'; ctx.font = 'bold 80px sans-serif'; ctx.fillText('ACME', 22, 88);
        return canvas.toDataURL('image/png');
      });
      const file = { name: 'cliente.png', mimeType: 'image/png', buffer: Buffer.from(png.split(',')[1], 'base64') };
      const table = page.locator('table').filter({ has: page.getByRole('columnheader', { name: 'Contacto', exact: true }) });
      await table.locator('tbody tr').first().waitFor();
      assert.equal(await table.locator('thead th').first().getAttribute('colspan'), '2');
      assert.equal(await table.locator('tbody tr').first().locator('td').count(), 7);
      const open = async () => { await table.getByText(client.name, { exact: true }).click(); return page.getByRole('dialog'); };
      let dialog = await open();
      await dialog.locator('input[type=file]').setInputFiles(file);
      await dialog.getByRole('button', { name: 'Quitar logotipo' }).waitFor();
      await page.screenshot({ path: path.join(output, `information-${width}.png`), fullPage: true });
      await dialog.getByRole('button', { name: 'Guardar cambios', exact: true }).click();
      await dialog.waitFor({ state: 'hidden' });
      assert.match(writes.at(-1).logo, /^data:image\/(webp|png);base64,/);
      await table.locator('tbody tr').first().locator('td').first().getByRole('img', { name: 'Logotipo de ACME', exact: true }).waitFor();
      await page.screenshot({ path: path.join(output, `clients-${width}.png`), fullPage: true });
      dialog = await open();
      const savedLogo = writes.at(-1).logo;
      await dialog.locator('input[type=file]').setInputFiles({ name: 'invalid.txt', mimeType: 'text/plain', buffer: Buffer.from('invalid') });
      await dialog.getByRole('alert').filter({ hasText: 'Seleccione un logotipo' }).waitFor();
      assert.equal(await dialog.getByRole('img', { name: 'Logotipo de ACME', exact: true }).getAttribute('src'), savedLogo);
      await dialog.getByRole('button', { name: 'Guardar cambios', exact: true }).click();
      await dialog.waitFor({ state: 'hidden' });
      assert.equal('logo' in writes.at(-1), false, 'unrelated saves preserve the stored logo');
      await page.goto(`${base}/centro-control`);
      const operation = page.locator('table').filter({ has: page.getByRole('columnheader', { name: 'Folio', exact: true }) });
      await operation.getByRole('img', { name: 'Logotipo de ACME', exact: true }).waitFor();
      assert.deepEqual((await operation.locator('thead th').allTextContents()).slice(0, 4), ['Cliente', 'Folio', 'Hora', 'Tipo']);
      assert.equal(await operation.locator('thead th').first().getAttribute('colspan'), '2');
      const cells = operation.locator('tbody tr').first().locator('td');
      assert.equal(await cells.nth(1).innerText(), 'ACME');
      assert.match(await cells.nth(2).innerText(), /RSV-/);
      assert.equal(await cells.first().locator('img').evaluate(img => img.complete && img.naturalWidth > 0), true);
      await operation.scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(output, `operation-${width}.png`), fullPage: true });
      await page.goto(`${base}/clientes`);
      dialog = await open();
      await dialog.getByRole('button', { name: 'Quitar logotipo' }).click();
      await dialog.getByRole('button', { name: 'Guardar cambios', exact: true }).click();
      await dialog.waitFor({ state: 'hidden' });
      assert.equal(writes.at(-1).logo, null);
      await table.getByRole('img', { name: 'Sin logotipo de ACME', exact: true }).waitFor();
      await page.getByRole('button', { name: 'Nuevo cliente', exact: true }).click();
      dialog = page.getByRole('dialog');
      await dialog.getByLabel('RFC *', { exact: true }).fill('DEF010101AAA');
      await dialog.getByLabel('Nombre / Razón social *', { exact: true }).fill('Nuevo cliente');
      await dialog.getByLabel('Tarifario CORP *', { exact: true }).selectOption(group.id);
      await dialog.locator('input[type=file]').setInputFiles(file);
      await dialog.getByRole('button', { name: 'Quitar logotipo' }).waitFor();
      await dialog.getByRole('button', { name: 'Crear cliente', exact: true }).click();
      await dialog.waitFor({ state: 'hidden' });
      assert.match(writes.at(-1).logo, /^data:image\//);
      assert.deepEqual(errors, []);
      console.log(JSON.stringify({ width, upload: true, persistence: true, invalidFile: true, removal: true, creation: true, combinedHeader: true, columnOrder: true, browserErrors: errors.length }));
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
