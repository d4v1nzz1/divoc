// Browser contract checks. All APIs are intercepted, including on production.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const production = process.argv.includes('--production');
const origin = production ? 'https://ops.cdivoc.com' : 'https://consolidation.example.test';
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const candidates = [1, 3].map((pax, i) => ({ id: id(i + 1), folio: `RSV-${i ? 'B' : 'A'}`, clientId: id(10), clientName: 'Empresa de prueba', passengers: pax,
  pickup: `Hotel ${i + 1}`, dropoff: 'Aeropuerto', scheduledAt: '2026-09-25T18:00:00Z', budgetAmount: '2585.51', costCenter: i ? 'Producción' : 'Ventas',
  stops: [{ id: id(20 + i), address: `Hotel ${i + 1}`, plannedAt: '2026-09-25T18:00:00Z' }, { id: id(30 + i), address: 'Aeropuerto', plannedAt: '2026-09-25T19:00:00Z' }] }));
(async () => {
  fs.mkdirSync(path.join(root, '.logs/consolidation'), { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    for (const mobile of [false, true]) {
      const page = await browser.newPage({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 } });
      await page.clock.setFixedTime(new Date('2026-09-25T18:00:00Z'));
      const errors = [], confirms = []; let proposal, rows = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(() => {
        localStorage.setItem('divoc_token', 'synthetic');
        localStorage.setItem('divoc_user', JSON.stringify({ id: 'test', name: 'Admin de prueba', email: 'test@example.invalid', role: 'admin' }));
      });
      await page.route('**/socket.io/**', r => r.abort());
      await page.route(`${origin}/**`, async route => {
        const req = route.request(), p = new URL(req.url()).pathname;
        if (p === '/api/consolidations/candidates') return route.fulfill({ json: { data: candidates } });
        if (p === '/api/consolidations' && req.method() === 'GET') return route.fulfill({ json: { data: rows } });
        if (p === '/api/consolidations/preview') {
          proposal = req.postDataJSON();
          assert.equal(proposal.total, '2585.51'); assert.equal(proposal.reservationIds.length, 2); assert.equal(proposal.authorization.accepted, true);
          return route.fulfill({ json: { preview: { previewHash: 'a'.repeat(64), total: '2585.51', passengers: 4,
            financials: { baseAmount: '2228.89', serviceAmount: '0.00', nightAmount: '0.00', vatAmount: '356.62' },
            participants: candidates.map((c, i) => ({ reservationId: c.id, folio: c.folio, passengers: c.passengers, percentage: i ? '75.00' : '25.00', amount: i ? '1939.13' : '646.38', costCenter: c.costCenter })) } } });
        }
        if (p === '/api/consolidations' && req.method() === 'POST') {
          confirms.push(req.postDataJSON());
          if (confirms.length === 1) return route.fulfill({ status: 503, json: { error: 'Conexión interrumpida; reintente' } });
          assert.equal(confirms[0].idempotencyKey, confirms[1].idempotencyKey);
          rows = [{ id: id(40), status: 'active', total: '2585.51', createdAt: '2026-09-25T18:00:00Z', authorization: proposal.authorization,
            operation: { id: id(41), folio: 'CON-000001', status: 'completed', operationalStatus: 'completed', scheduledAt: '2026-09-25T18:00:00Z', passengers: 4, driver: { name: 'Chofer prueba' }, vehicle: { plate: 'TEST-01' } },
            participations: candidates.map((c, i) => ({ reservationId: c.id, passengers: c.passengers, amount: i ? '1939.13' : '646.38', costCenter: c.costCenter, reservation: { folio: c.folio } })) }];
          return route.fulfill({ json: { consolidation: rows[0] } });
        }
        if (p.endsWith('/close')) { assert.equal(req.postDataJSON().paymentMethod, 'transfer'); rows[0].status = 'closed'; return route.fulfill({ json: { consolidation: rows[0] } }); }
        if (p === '/api/drivers') return route.fulfill({ json: { data: [{ id: id(11), name: 'Chofer prueba', status: 'available' }] } });
        if (p === '/api/vehicles') return route.fulfill({ json: { data: [{ id: id(12), plate: 'TEST-01', capacity: 4, status: 'available' }] } });
        if (p.startsWith('/api/')) return route.fulfill({ json: { data: [], meta: { total: 0, totalPages: 1, openCount: 0, reservationRequestOpenCount: 0 } } });
        if (production) return route.continue();
        const file = p.startsWith('/assets/') || p.endsWith('.svg') ? p.slice(1) : 'index.html';
        return route.fulfill({ path: path.join(root, 'apps/divoc-ops/dist', file), contentType: file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.svg') ? 'image/svg+xml' : 'text/html' });
      });
      await page.goto(`${origin}/reservaciones/consolidaciones`);
      await page.getByRole('checkbox', { name: /RSV-A/ }).check();
      await page.getByRole('checkbox', { name: /RSV-B/ }).check();
      await page.getByLabel(/^Unidad/).selectOption(id(12));
      await page.getByLabel(/^Chofer/).selectOption(id(11));
      await page.getByLabel('Total final autorizado (MXN)').fill('2585.51');
      await page.getByLabel('Contacto que autoriza').fill('Contacto de Logística');
      await page.getByLabel('Evidencia o referencia verificable').fill('Correo de prueba: acepta horario, recorrido y reparto 25/75.');
      await page.getByRole('checkbox', { name: /El cliente autorizó/ }).check();
      await page.getByRole('button', { name: 'Validar consolidación', exact: true }).click();
      await page.getByText('Reparto validado', { exact: false }).waitFor();
      assert.match(await page.locator('table').first().innerText(), /646.38/);
      assert.match(await page.locator('table').first().innerText(), /1,939.13/);
      await page.screenshot({ path: path.join(root, `.logs/consolidation/${production ? 'published' : 'local'}-${mobile ? 'mobile' : 'desktop'}.png`), fullPage: true });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'No page-wide horizontal overflow');
      await page.getByRole('button', { name: 'Confirmar consolidación', exact: true }).click();
      await page.getByRole('alert').filter({ hasText: 'Conexión interrumpida' }).waitFor();
      await page.getByRole('button', { name: 'Confirmar consolidación', exact: true }).click();
      await page.getByRole('button', { name: 'Registrar cierre conjunto' }).click();
      await page.getByRole('button', { name: /Confirmar cierre por/ }).click();
      await page.getByText('Cierre registrado ·', { exact: false }).waitFor();
      assert.equal(confirms.length, 2); assert.deepEqual(errors, []);
      console.log(`${production ? 'Published' : 'Local'} ${mobile ? 'mobile' : 'desktop'}: allocation, evidence, retry, separate charges and close passed`);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
