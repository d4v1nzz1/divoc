const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { randomUUID } = require('node:crypto');
const root = path.resolve(__dirname, '..'), origin = 'https://payment-allocation.example.test', out = path.join(root, '.logs/payment-allocation-browser');
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true }), report = { runs: [], errors: [] };
  try {
    for (const width of [1440, 390]) for (const role of ['admin', 'ops']) for (const scenario of ['proportional-stale', 'custom', 'retry', 'legacy']) {
      const page = await browser.newPage({ viewport: { width, height: 1050 }, timezoneId: 'Asia/Tokyo' });
      const id = randomUUID(), clientId = randomUUID(), ids = [randomUUID(), randomUUID()], calls = [];
      let hash = 'a'.repeat(64), first = true, saved = false;
      const lines = ids.map((passengerChargeId, i) => ({ id: randomUUID(), passengerChargeId, serviceId: randomUUID(), allocationId: randomUUID(),
        reservationId: randomUUID(), reservationFolio: `RSV-${i + 1}`, itineraryFolio: `ITN-${i + 1}`, scheduledAt: '2026-09-20T18:00:00Z',
        passengerName: `Pasajero ${i + 1}`, pickup: 'Origen', dropoff: 'Destino', total: '522.00', fare: '450.00', tip: '0.00', serviceAmount: '0.00',
        nightAmount: '0.00', vatAmount: '72.00', quoteSubtotal: '450.00', waitingAmount: '0.00', adjustmentAmount: '0.00', foraneoPricing: null }));
      const invoice = { id, folio: 'FAC-TEST', uuid: randomUUID(), documentType: 'invoice', purpose: 'standard', billingScope: 'segment', status: 'emitted',
        clientId, client: { id: clientId, name: 'Cliente prueba' }, recipientName: 'Cliente prueba', recipientType: 'client', currency: 'MXN',
        issuedAt: '2026-09-20T18:00:00Z', dueAt: '2026-11-03T06:59:59.999Z', amount: '1044.00', amountPaid: '0.00', isOverdue: false,
        updatedAt: '2026-09-20T18:00:00Z', lines, services: [], serviceNotes: [], payments: [], paymentApplications: [], reminders: [], notes: null };
      if (scenario === 'legacy') {
        const payment = { id: randomUUID(), kind: 'invoice', amount: '100.00', method: 'cash', receivedAt: '2026-09-20T18:00:00Z', notes: null };
        invoice.amountPaid = '100.00'; invoice.payments.push(payment); invoice.paymentApplications.push({ id: randomUUID(), passengerChargeId: null, amount: '100.00', payment });
      }
      page.on('pageerror', e => { report.errors.push(e.message); console.error(e.stack); });
      await page.addInitScript(role => { localStorage.setItem('divoc_token', 'synthetic'); localStorage.setItem('divoc_user', JSON.stringify({ id: 'test-user', name: 'Prueba', email: 'test@example.test', role })); }, role);
      await page.routeWebSocket('**/*', socket => socket.close());
      await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.fallback() : route.abort());
      await page.route(`${origin}/**`, async route => {
        const req = route.request(), p = new URL(req.url()).pathname;
        if (p === `/api/invoices/${id}/payments/preview`) {
          const data = req.postDataJSON(); assert.equal(data.amount, 100);
          return route.fulfill({ json: { version: 'invoice-payment-allocation.v1', previewHash: hash, amount: '100.00', balance: '1044.00',
            lines: lines.map(l => { const amount = data.allocations?.find(a => a.passengerChargeId === l.passengerChargeId)?.amount ?? 50;
              return { ...l, balance: '522.00', amount: amount.toFixed(2), remaining: (522 - amount).toFixed(2) }; }) } });
        }
        if (p === `/api/invoices/${id}/payments`) {
          const data = req.postDataJSON(); calls.push(data);
          if (scenario === 'legacy') {
            assert.equal(data.allocationReview, undefined); assert.equal(data.amount, 100);
            invoice.payments.push({ id: randomUUID(), amount: '100.00', method: data.method, receivedAt: data.receivedAt, reference: data.reference }); invoice.amountPaid = '200.00';
            return route.fulfill({ json: { invoice } });
          }
          assert.equal(data.notes, 'Reparto revisado con el cliente');
          assert.equal(data.allocationReview.allocations.reduce((n, a) => n + a.amount, 0), 100);
          assert.deepEqual(data.allocationReview.allocations.map(a => a.amount), scenario === 'custom' ? [80, 20] : [50, 50]);
          if (scenario === 'proportional-stale' && first) { first = false; hash = 'b'.repeat(64); return route.fulfill({ status: 409, json: { error: 'Los saldos cambiaron. Revise de nuevo el reparto antes de confirmar.' } }); }
          assert.equal(data.allocationReview.previewHash, hash);
          if (!saved) {
            saved = true; invoice.amountPaid = '100.00';
            const payment = { id: randomUUID(), kind: 'invoice', amount: '100.00', method: data.method, receivedAt: data.receivedAt, reference: data.reference, notes: null };
            invoice.payments.push(payment); invoice.paymentApplications = data.allocationReview.allocations.map(a => ({ id: randomUUID(), passengerChargeId: a.passengerChargeId, amount: a.amount.toFixed(2), payment }));
            if (scenario === 'retry') return route.abort('failed');
          }
          return route.fulfill({ json: { invoice } });
        }
        if (p === `/api/invoices/${id}`) return route.fulfill({ json: { invoice } });
        if (p === '/api/invoices') return route.fulfill({ json: { data: [invoice], meta: { total: 1, page: 1, totalPages: 1 } } });
        if (p === '/api/dashboard/today') return route.fulfill({ json: { afterHoursTrips: [], morningTrips: [], afternoonTrips: [], kpis: {}, alerts: { auto: [], manual: [] } } });
        if (p.startsWith('/api/')) return route.fulfill({ json: { data: [], meta: { total: 0, totalPages: 1, openCount: 0, reservationRequestOpenCount: 0 } } });
        const file = p.startsWith('/assets/') || p.endsWith('.svg') ? p.slice(1) : 'index.html';
        return route.fulfill({ path: path.join(root, 'apps/divoc-ops/dist', file), contentType: file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.svg') ? 'image/svg+xml' : 'text/html' });
      });
      async function openPayment() { await page.getByRole('cell', { name: 'FAC-TEST', exact: true }).click(); await page.getByRole('button', { name: 'Registrar pago', exact: true }).click(); }
      await page.goto(`${origin}/facturacion`, { waitUntil: 'domcontentloaded' }); await openPayment();
      if (scenario === 'legacy') {
        await page.getByText('El pago se registrará en la factura sin repartirlo entre cuentas.', { exact: false }).waitFor();
        await page.locator('#invoice-payment-amount').fill('100'); await page.locator('#invoice-payment-reference').fill('NEW-LEGACY-RECEIPT');
        await page.getByRole('button', { name: 'Confirmar pago sin reparto', exact: true }).click();
        await page.getByText('NEW-LEGACY-RECEIPT', { exact: true }).waitFor();
        assert.equal(calls.length, 1); assert.equal(invoice.payments.length, 2);
        report.runs.push({ width, role, scenario, calls: 1, receipts: 1, historicalUnchanged: true }); await page.close(); continue;
      }
      await page.getByLabel('Importe recibido').fill('100'); await page.getByLabel('Fecha recibida').fill('2026-09-21');
      await page.getByLabel('Notas', { exact: true }).fill('Reparto revisado con el cliente');
      assert.equal(await page.getByRole('button', { name: 'Confirmar pago y reparto', exact: true }).isDisabled(), true);
      await page.getByRole('button', { name: 'Proponer reparto', exact: true }).click();
      await page.getByLabel('Aplicar a RSV-1').waitFor();
      if (scenario === 'custom') {
        await page.getByLabel('Aplicar a RSV-1').fill('80'); await page.getByLabel('Aplicar a RSV-2').fill('20');
        assert.equal(await page.getByRole('button', { name: 'Confirmar pago y reparto', exact: true }).isDisabled(), true);
        await page.getByRole('button', { name: 'Revisar ajustes', exact: true }).click();
      }
      await page.getByRole('button', { name: 'Confirmar pago y reparto', exact: true }).scrollIntoViewIfNeeded();
      if (role === 'admin' && scenario === 'custom') await page.screenshot({ path: path.join(out, `custom-${width}.png`) });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      await page.getByRole('button', { name: 'Confirmar pago y reparto', exact: true }).click();
      if (scenario === 'proportional-stale') {
        await page.getByRole('button', { name: 'Volver a revisar con la misma clave' }).click();
        await page.getByRole('button', { name: 'Proponer reparto', exact: true }).click();
        await page.getByRole('button', { name: 'Confirmar pago y reparto', exact: true }).click();
        assert.equal(calls[0].idempotencyKey, calls[1].idempotencyKey);
      }
      if (scenario === 'retry') {
        await page.getByRole('alert').waitFor(); await page.reload({ waitUntil: 'domcontentloaded' }); await openPayment();
        assert.equal(await page.getByLabel('Importe recibido').isDisabled(), true);
        await page.getByRole('button', { name: 'Verificar pago registrado' }).click();
        await page.getByText('Aplicado a RSV-1', { exact: false }).waitFor();
        assert.deepEqual(calls[0], calls[1]);
      }
      await page.getByText('Aplicado a RSV-1', { exact: false }).waitFor(); assert.equal(invoice.payments.length, 1);
      report.runs.push({ width, role, scenario, calls: calls.length, receipts: invoice.payments.length }); await page.close();
    }
    assert.deepEqual(report.errors, []); fs.writeFileSync(path.join(out, 'verification.json'), JSON.stringify(report, null, 2)); console.log(JSON.stringify(report));
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
