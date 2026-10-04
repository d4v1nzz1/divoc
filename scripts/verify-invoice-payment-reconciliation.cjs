const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { randomUUID } = require('node:crypto');
const root = path.resolve(__dirname, '..'), origin = 'https://reconciliation.example.test', out = path.join(root, '.logs/reconciliation-browser');
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true }), report = { runs: [], errors: [] };
  try {
    for (const width of [1440, 390]) for (const role of ['admin', 'ops']) for (const scenario of ['custom', 'stale', 'retry', 'paid', 'unsupported']) {
      const page = await browser.newPage({ viewport: { width, height: 1050 }, timezoneId: 'Asia/Tokyo' });
      const id = randomUUID(), clientId = randomUUID(), calls = [], reviews = [];
      let hash = 'a'.repeat(64), first = true, saved = false;
      const lines = [0, 1].map(i => ({ id: randomUUID(), passengerChargeId: randomUUID(), serviceId: randomUUID(), allocationId: randomUUID(),
        reservationId: randomUUID(), reservationFolio: `RSV-${i + 1}`, itineraryFolio: `ITN-${i + 1}`, scheduledAt: '2026-09-20T18:00:00Z',
        passengerName: `Pasajero ${i + 1}`, pickup: 'Origen', dropoff: 'Destino', total: '522.00', fare: '450.00', tip: '0.00', serviceAmount: '0.00',
        nightAmount: '0.00', vatAmount: '72.00', quoteSubtotal: '450.00', waitingAmount: '0.00', adjustmentAmount: '0.00', foraneoPricing: null }));
      const amount = scenario === 'paid' ? 522 : 100;
      const payments = [0, 1].map(i => ({ id: randomUUID(), kind: 'invoice', amount: amount.toFixed(2), method: 'transfer',
        receivedAt: i ? '2026-10-02T18:00:00Z' : '2026-09-21T18:00:00Z', reference: `RECIBO-ORIGINAL-${i + 1}`, notes: null }));
      const originals = payments.map(payment => ({ id: randomUUID(), passengerChargeId: null, amount: payment.amount, payment }));
      const invoice = { id, folio: 'FAC-TEST', uuid: randomUUID(), documentType: 'invoice', purpose: 'standard', billingScope: 'segment', status: scenario === 'paid' ? 'paid' : 'emitted',
        clientId, client: { id: clientId, name: 'Cliente prueba' }, recipientName: 'Cliente prueba', recipientType: 'client', currency: 'MXN',
        issuedAt: '2026-09-20T18:00:00Z', dueAt: '2026-11-03T06:59:59.999Z', amount: '1044.00', amountPaid: (amount * 2).toFixed(2), isOverdue: false,
        updatedAt: '2026-09-20T18:00:00Z', lines, services: [], serviceNotes: [], payments, paymentApplications: originals, paymentReconciliations: [], reminders: [], notes: null };
      const originalPayments = JSON.stringify(payments), originalPaid = invoice.amountPaid;
      page.on('pageerror', e => report.errors.push(e.message));
      await page.addInitScript(role => { localStorage.setItem('divoc_token', 'synthetic'); localStorage.setItem('divoc_user', JSON.stringify({ id: 'test-user', name: 'Prueba', email: 'test@example.test', role })); }, role);
      await page.routeWebSocket('**/*', socket => socket.close());
      await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.fallback() : route.abort());
      await page.route(`${origin}/**`, async route => {
        const req = route.request(), p = new URL(req.url()).pathname;
        if (p === `/api/invoices/${id}/payment-reconciliation/preview`) {
          const data = req.postDataJSON(); reviews.push(data);
          if (scenario === 'unsupported') return route.fulfill({ status: 422, json: { error: 'Los cargos o recibos tienen diferencias que requieren revisión contable antes de conciliar.' } });
          const remaining = [522, 522];
          return route.fulfill({ json: { version: 'invoice-payment-reconciliation.v1', previewHash: hash, amount: (amount * 2).toFixed(2), invoiceBalance: (1044 - amount * 2).toFixed(2),
            receipts: originals.map(a => ({ applicationId: a.id, paymentId: a.payment.id, amount: a.amount, receivedAt: a.payment.receivedAt, method: a.payment.method, reference: a.payment.reference,
              previousEstimate: lines.map(l => ({ serviceId: l.serviceId, reservationFolio: l.reservationFolio, amount: (amount / 2).toFixed(2) })),
              lines: lines.map((l, j) => { const applied = data.receipts?.find(r => r.applicationId === a.id)?.allocations.find(r => r.passengerChargeId === l.passengerChargeId)?.amount ?? amount / 2;
                const balance = remaining[j]; remaining[j] -= applied; return { ...l, amount: applied.toFixed(2), balance: balance.toFixed(2), remaining: remaining[j].toFixed(2) }; }) })) } });
        }
        if (p === `/api/invoices/${id}/payment-reconciliation`) {
          const data = req.postDataJSON(); calls.push(data);
          assert.equal(data.reason, 'Confirmado con recibos del cliente');
          assert.equal(data.receipts.length, 2); assert.equal(data.amount, undefined); assert.equal(data.receivedAt, undefined);
          for (const [i, receipt] of data.receipts.entries()) {
            assert.equal(receipt.applicationId, originals[i].id);
            assert.equal(receipt.allocations.reduce((n, a) => n + a.amount, 0), amount);
            assert.deepEqual(receipt.allocations.map(a => a.amount), scenario === 'custom' ? (i ? [20, 80] : [80, 20]) : [amount / 2, amount / 2]);
          }
          if (scenario === 'stale' && first) { first = false; hash = 'b'.repeat(64); return route.fulfill({ status: 409, json: { error: 'Los recibos o saldos cambiaron. Revise de nuevo la conciliación.' } }); }
          assert.equal(data.previewHash, hash);
          if (!saved) {
            saved = true; invoice.paymentReconciliations.push({ id: data.idempotencyKey, actorName: 'Operador prueba', reason: data.reason, createdAt: '2026-10-04T18:00:00Z' });
            invoice.paymentApplications = data.receipts.flatMap((r, i) => r.allocations.map(a => ({ id: randomUUID(), passengerChargeId: a.passengerChargeId, amount: a.amount.toFixed(2), payment: payments[i] })));
            if (scenario === 'retry') return route.abort('failed');
          }
          return route.fulfill({ json: { id: data.idempotencyKey } });
        }
        if (p === `/api/invoices/${id}`) return route.fulfill({ json: { invoice } });
        if (p === '/api/invoices') return route.fulfill({ json: { data: [invoice], meta: { total: 1, page: 1, totalPages: 1 } } });
        if (p === '/api/dashboard/today') return route.fulfill({ json: { afterHoursTrips: [], morningTrips: [], afternoonTrips: [], kpis: {}, alerts: { auto: [], manual: [] } } });
        if (p.startsWith('/api/')) return route.fulfill({ json: { data: [], meta: { total: 0, totalPages: 1, openCount: 0, reservationRequestOpenCount: 0 } } });
        const file = p.startsWith('/assets/') || p.endsWith('.svg') ? p.slice(1) : 'index.html';
        return route.fulfill({ path: path.join(root, 'apps/divoc-ops/dist', file), contentType: file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.svg') ? 'image/svg+xml' : 'text/html' });
      });
      async function open() { await page.getByRole('cell', { name: 'FAC-TEST', exact: true }).click(); await page.getByRole('button', { name: 'Revisar conciliación de abonos', exact: true }).click(); }
      await page.goto(`${origin}/facturacion`, { waitUntil: 'domcontentloaded' }); await open();
      const confirm = page.getByRole('button', { name: 'Confirmar conciliación', exact: true });
      assert.equal(await confirm.isDisabled(), true);
      await page.getByRole('button', { name: 'Proponer conciliación', exact: true }).click();
      if (scenario === 'unsupported') {
        await page.getByRole('alert').waitFor(); assert.equal(await confirm.isDisabled(), true); assert.equal(calls.length, 0);
        report.runs.push({ width, role, scenario, blocked: true }); await page.close(); continue;
      }
      await page.getByLabel('Recibo 1: aplicar a RSV-1', { exact: false }).waitFor();
      assert.equal(await confirm.isDisabled(), true);
      await page.getByLabel('Motivo y respaldo de la conciliación').fill('Confirmado con recibos del cliente');
      if (scenario === 'custom') {
        for (const [i, values] of [[80, 20], [20, 80]].entries()) for (const [j, value] of values.entries()) await page.getByLabel(`Recibo ${i + 1}: aplicar a RSV-${j + 1}`, { exact: false }).fill(String(value));
        assert.equal(await confirm.isDisabled(), true);
        await page.getByRole('button', { name: 'Revisar destinos ajustados', exact: true }).click();
      }
      await confirm.scrollIntoViewIfNeeded();
      if (role === 'admin' && scenario === 'custom') await page.screenshot({ path: path.join(out, `custom-${width}.png`) });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      await confirm.click();
      if (scenario === 'stale') {
        await page.getByRole('button', { name: 'Volver a revisar con la misma clave' }).click();
        await page.getByRole('button', { name: 'Proponer conciliación', exact: true }).click(); await confirm.click();
      }
      if (scenario === 'retry') {
        await page.getByRole('alert').waitFor(); await page.reload({ waitUntil: 'domcontentloaded' }); await open();
        assert.equal(await page.getByLabel('Motivo y respaldo de la conciliación').isDisabled(), true);
        await page.getByRole('button', { name: 'Verificar conciliación registrada' }).click();
      }
      await page.getByText('Conciliado por Operador prueba', { exact: false }).waitFor();
      if (scenario === 'stale') assert.equal(calls[0].idempotencyKey, calls[1].idempotencyKey);
      if (scenario === 'retry') assert.deepEqual(calls[0], calls[1]);
      await page.getByText('Aplicado a RSV-1', { exact: false }).first().waitFor();
      assert.equal(JSON.stringify(payments), originalPayments); assert.equal(invoice.amountPaid, originalPaid);
      assert.equal(invoice.paymentReconciliations.length, 1);
      assert.equal(await page.evaluate(() => Object.keys(sessionStorage).filter(k => k.startsWith('divoc-invoice-reconciliation-')).length), 0);
      report.runs.push({ width, role, scenario, reviews: reviews.length, confirmations: calls.length, originalReceiptsPreserved: true });
      await page.close();
    }
    assert.deepEqual(report.errors, []); fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2)); console.log(JSON.stringify(report));
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
