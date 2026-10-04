const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { fixture } = require('./verify-account-overview.cjs');
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { randomUUID } = require('node:crypto');
const root = path.resolve(__dirname, '..'), origin = 'https://account-actions.example.test', out = path.join(root, '.logs/account-actions-browser');
const dist = process.env.OPS_DIST || path.join(root, 'apps/divoc-ops/dist');
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true }), report = { runs: [], errors: [] };
  try {
    for (const width of [1440, 390]) for (const role of ['admin', 'ops', 'coordinador']) {
      for (const scenario of role === 'coordinador' ? ['restricted'] : ['payment', 'reconciliation', 'lost-full', 'refresh-failure', 'detail-retry', 'unsupported', 'multiple', 'unapplied']) {
        const page = await browser.newPage({ viewport: { width, height: 1050 }, timezoneId: 'Asia/Tokyo' }); page.setDefaultTimeout(20000);
        const ids = [randomUUID(), randomUUID()], invoiceId = randomUUID(), chargeIds = [randomUUID(), randomUUID()];
        const calls = [], reads = [0, 0]; let saved = false, detailFailed = false, failRefresh = false;
        const oldPayment = { id: randomUUID(), kind: 'invoice', amount: '100.00', method: 'transfer', reference: 'RECIBO-ORIGINAL', receivedAt: '2026-09-21T18:00:00Z', notes: null };
        const originalApplicationId = randomUUID();
        const lines = chargeIds.map((passengerChargeId, i) => ({ id: randomUUID(), passengerChargeId, serviceId: randomUUID(), allocationId: randomUUID(),
          reservationId: randomUUID(), reservationFolio: `RSV-${i + 1}`, itineraryFolio: `SER-${i ? 'B' : 'A'}`, scheduledAt: '2026-09-20T18:00:00Z',
          passengerName: `Pasajero ${i + 1}`, pickup: 'Origen', dropoff: 'Destino', total: '522.00', fare: '450.00', tip: '0.00', serviceAmount: '0.00',
          nightAmount: '0.00', vatAmount: '72.00', quoteSubtotal: '450.00', waitingAmount: '0.00', adjustmentAmount: '0.00', foraneoPricing: null }));
        const invoice = { id: invoiceId, folio: 'FAC-COMPARTIDA', uuid: randomUUID(), documentType: scenario === 'unsupported' ? 'credit_note' : 'invoice', purpose: 'standard', billingScope: 'segment', status: 'emitted',
          clientId: null, client: null, recipientName: 'Cliente prueba', recipientType: 'client', currency: 'MXN',
          issuedAt: '2026-09-20T18:00:00Z', dueAt: '2026-11-03T06:59:59.999Z', amount: '1044.00', amountPaid: scenario === 'reconciliation' ? '100.00' : '0.00', isOverdue: false,
          updatedAt: '2026-09-20T18:00:00Z', lines, services: [], serviceNotes: [], payments: scenario === 'reconciliation' ? [oldPayment] : [],
          paymentApplications: scenario === 'reconciliation' ? [{ id: originalApplicationId, passengerChargeId: null, amount: '100.00', payment: oldPayment }] : [], paymentReconciliations: [], reminders: [], notes: null };
        function account(index) {
          const data = fixture('shared'); data.account.itinerary.id = ids[index]; data.account.itinerary.folio = `SER-${index ? 'B' : 'A'}`;
          data.invoice.itineraryId = ids[index]; data.invoice.folio = data.account.itinerary.folio;
          const paid = saved ? scenario === 'lost-full' ? 522 : 50 : 0;
          data.invoice.totals = { ...data.invoice.totals, closed: '522.00', paid: paid.toFixed(2), outstanding: (522 - paid).toFixed(2), sharedPartialInvoices: scenario === 'reconciliation' && !saved ? 1 : 0 };
          if (scenario === 'unapplied') data.invoice.totals.unappliedAdvances = '50.00';
          data.invoice.rows[0].total = '522.00'; data.invoice.rows[0].paid = paid.toFixed(2); data.invoice.rows[0].outstanding = (522 - paid).toFixed(2);
          data.account.invoices = role === 'coordinador' ? [] : scenario === 'multiple' ? [invoice, { ...invoice, id: 'other-document', folio: 'FAC-CANCELADA', status: 'cancelled' }] : [invoice]; return data;
        }
        page.on('pageerror', e => report.errors.push(e.message));
        await page.addInitScript(role => { localStorage.setItem('divoc_token', 'synthetic'); localStorage.setItem('divoc_user', JSON.stringify({ id: 'test-user', name: 'Prueba', email: 'test@example.test', role })); }, role);
        await page.routeWebSocket('**/*', socket => socket.close());
        await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.fallback() : route.abort());
        await page.route(`${origin}/**`, async route => {
          const req = route.request(), p = new URL(req.url()).pathname;
          if (p.startsWith('/api/invoices/')) assert.notEqual(role, 'coordinador', 'No ordinary invoice request for coordinator');
          if (p === `/api/invoices/${invoiceId}`) {
            if (scenario === 'detail-retry' && !detailFailed) return route.fulfill({ status: 503, json: { error: 'Detalle temporalmente no disponible' } });
            return route.fulfill({ json: { invoice } });
          }
          if (p === `/api/invoices/${invoiceId}/payments/preview`) {
            const data = req.postDataJSON();
            return route.fulfill({ json: { version: 'invoice-payment-allocation.v1', previewHash: 'a'.repeat(64), amount: String(data.amount), balance: '1044.00',
              lines: lines.map(l => ({ ...l, amount: (data.amount / 2).toFixed(2), balance: '522.00', remaining: (522 - data.amount / 2).toFixed(2) })) } });
          }
          if (p === `/api/invoices/${invoiceId}/payment-reconciliation/preview`) return route.fulfill({ json: {
            version: 'invoice-payment-reconciliation.v1', previewHash: 'a'.repeat(64), amount: '100.00', invoiceBalance: '944.00',
            receipts: [{ applicationId: originalApplicationId, paymentId: oldPayment.id, amount: oldPayment.amount, receivedAt: oldPayment.receivedAt, reference: oldPayment.reference, method: oldPayment.method,
              previousEstimate: lines.map(l => ({ serviceId: l.serviceId, reservationFolio: l.reservationFolio, amount: '50.00' })),
              lines: lines.map(l => ({ ...l, amount: '50.00', balance: '522.00', remaining: '472.00' })) }],
          } });
          if (p === `/api/invoices/${invoiceId}/payments` || p === `/api/invoices/${invoiceId}/payment-reconciliation`) {
            const data = req.postDataJSON(); calls.push({ p, data });
            if (!saved) {
              saved = true;
              if (scenario === 'reconciliation') {
                assert.equal(data.receipts[0].applicationId, originalApplicationId);
                assert.deepEqual(data.receipts[0].allocations.map(a => a.amount), [50, 50]);
                invoice.paymentReconciliations = [{ id: data.idempotencyKey, actorName: 'Operador prueba', reason: data.reason, createdAt: '2026-10-04T18:00:00Z' }];
              } else {
                assert.equal(data.amount, scenario === 'lost-full' ? 1044 : 100);
                assert.deepEqual(data.allocationReview.allocations.map(a => a.amount), [data.amount / 2, data.amount / 2]);
                invoice.payments = [{ ...oldPayment, amount: data.amount.toFixed(2), receivedAt: data.receivedAt }]; invoice.amountPaid = data.amount.toFixed(2);
                if (data.amount === 1044) invoice.status = 'paid';
              }
              invoice.paymentApplications = lines.map(l => ({ id: randomUUID(), passengerChargeId: l.passengerChargeId, amount: scenario === 'lost-full' ? '522.00' : '50.00', payment: invoice.payments[0] }));
              if (scenario === 'refresh-failure') failRefresh = true;
              if (scenario === 'lost-full') return route.abort('failed');
            }
            return route.fulfill({ json: scenario === 'reconciliation' ? { id: data.idempotencyKey } : { invoice } });
          }
          const accountIndex = ids.findIndex(id => p === `/api/invoice-accounts/${id}`);
          if (accountIndex >= 0) { reads[accountIndex]++; return route.fulfill({ status: failRefresh ? 503 : 200, json: failRefresh ? { error: 'No se pudo refrescar la cuenta' } : account(accountIndex).account }); }
          const previewIndex = ids.findIndex(id => p === `/api/itineraries/${id}/invoice/preview`);
          if (previewIndex >= 0) return route.fulfill({ json: { invoice: account(previewIndex).invoice } });
          if (p === '/api/invoice-accounts') return route.fulfill({ json: { data: ids.map((id, i) => ({ id, folio: `SER-${i ? 'B' : 'A'}`, customer: 'Cliente prueba', currency: 'MXN', quoteFolio: 'COT', quoted: '522.00',
            openedAt: '2026-10-03T18:00:00Z', closed: '522.00', paid: saved ? '50.00' : '0.00', outstanding: saved ? '472.00' : '522.00', unappliedAdvances: '0.00', segmentCount: 1, closedCount: 1, requiredCount: 1, sharedPartialInvoices: 0 })),
            total: 2, page: 1, limit: 20, summary: [], viewCounts: { all: 2, operation: 0, closing: 0, collection: 2, reconciliation: 0 } } });
          if (p === '/api/invoice-accounts/clients') return route.fulfill({ json: { clients: [] } });
          if (p === '/api/dashboard/today') return route.fulfill({ json: { afterHoursTrips: [], morningTrips: [], afternoonTrips: [], kpis: {}, alerts: { auto: [], manual: [] } } });
          if (p.startsWith('/api/')) return route.fulfill({ json: { data: [], meta: { total: 0, totalPages: 1, openCount: 0, reservationRequestOpenCount: 0 } } });
          const file = p.startsWith('/assets/') || p.endsWith('.svg') ? p.slice(1) : 'index.html';
          return route.fulfill({ path: path.join(dist, file), contentType: file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.svg') ? 'image/svg+xml' : 'text/html' });
        });
        await page.goto(`${origin}/invoice?account=${ids[1]}`, { waitUntil: 'domcontentloaded' });
        const overview = page.getByRole('region', { name: 'Resumen de la cuenta' });
        await overview.locator('[data-testid="account-balance"]').waitFor();
        if (role === 'coordinador') {
          assert.equal(await page.getByRole('region', { name: 'Cobros de facturas' }).count(), 0);
          assert.equal(await page.getByRole('button', { name: 'Facturas y pagos', exact: true }).count(), 0);
          assert.equal(calls.length, 0); report.runs.push({ width, role, scenario, invoiceRequests: 0 }); await page.close(); continue;
        }
        await page.getByRole('button', { name: 'Todas las cuentas', exact: true }).click();
        await page.getByRole('button', { name: 'Abrir cuenta SER-A', exact: true }).filter({ visible: true }).click();
        await overview.locator('[data-testid="account-balance"]').waitFor();
        if (role === 'admin' && scenario === 'payment') await page.screenshot({ path: path.join(out, `overview-${width}.png`) });
        if (scenario === 'unapplied') {
          assert.equal(await overview.getByRole('button', { name: 'Revisar cobro de factura', exact: true }).count(), 0);
          assert.equal(calls.length, 0); report.runs.push({ width, role, scenario, noAutomaticCollection: true }); await page.close(); continue;
        }
        if (scenario === 'multiple') {
          await overview.getByRole('button', { name: 'Revisar facturas y pagos', exact: true }).click();
          await page.getByRole('region', { name: 'Cobros de facturas' }).getByRole('button', { name: 'Revisar cobro', exact: true }).click();
        } else await overview.getByRole('button', { name: scenario === 'reconciliation' ? 'Conciliar abonos de factura' : scenario === 'payment' ? 'Revisar cobro de factura' : 'Revisar cobro', exact: true }).click();
        if (scenario === 'unsupported') {
          await page.getByText('Este documento no admite este cobro ordinario.', { exact: false }).waitFor();
          assert.equal(await page.getByRole('region', { name: 'Reparto del abono' }).count(), 0); assert.equal(calls.length, 0);
          report.runs.push({ width, role, scenario, blocked: true }); await page.close(); continue;
        }
        if (scenario === 'detail-retry') { await page.getByRole('button', { name: 'Reintentar factura' }).waitFor(); detailFailed = true; await page.getByRole('button', { name: 'Reintentar factura' }).click(); }
        await page.getByText('Está en la cuenta SER-A.', { exact: false }).waitFor();
        assert.equal(await page.getByRole('dialog').count(), 1, 'One account dialog, no nested modal');
        if (scenario === 'reconciliation') {
          await page.getByRole('button', { name: 'Proponer conciliación', exact: true }).click();
          await page.getByLabel('Motivo y respaldo de la conciliación').fill('Reparto confirmado con cliente');
          await page.getByRole('button', { name: 'Confirmar conciliación', exact: true }).click();
        } else {
          await page.getByLabel('Importe recibido').fill(scenario === 'lost-full' ? '1044' : '100');
          await page.getByRole('button', { name: 'Proponer reparto', exact: true }).click();
          await page.getByText('SER-B · RSV-2').waitFor();
          if (role === 'admin' && scenario === 'payment') await page.screenshot({ path: path.join(out, `review-${width}.png`) });
          await page.getByRole('button', { name: 'Confirmar pago y reparto', exact: true }).click();
        }
        if (scenario === 'lost-full') {
          await page.getByRole('alert').waitFor(); await page.reload({ waitUntil: 'domcontentloaded' });
          await overview.getByRole('button', { name: 'Revisar cobro', exact: true }).click();
          await page.getByRole('button', { name: 'Verificar pago registrado', exact: true }).click();
        }
        if (scenario === 'refresh-failure') {
          await page.getByText('El cambio ya se guardó.', { exact: false }).waitFor();
          assert.equal(await page.getByRole('region', { name: 'Resumen de la cuenta' }).count(), 0);
          assert.equal(await page.getByRole('button', { name: 'Confirmar pago y reparto' }).count(), 0);
          failRefresh = false; await page.getByRole('button', { name: 'Actualizar cuenta', exact: true }).click();
        }
        await page.getByText('Cambio guardado. Cuentas y saldos actualizados.', { exact: true }).waitFor();
        if (scenario === 'lost-full') assert.deepEqual(calls[0], calls[1]);
        await page.getByRole('button', { name: 'Resumen', exact: true }).click();
        await page.waitForFunction(expected => document.querySelector('[data-testid="account-balance"]')?.textContent === expected, scenario === 'lost-full' ? '$0.00' : '$472.00');
        assert.equal(invoice.payments.length, 1);
        if (scenario === 'reconciliation') { assert.equal(invoice.amountPaid, '100.00'); assert.deepEqual(invoice.payments, [oldPayment]); }
        // Return to a previously cached related account and verify its share too.
        await page.getByRole('button', { name: 'Todas las cuentas', exact: true }).click();
        await page.getByRole('button', { name: 'Abrir cuenta SER-B', exact: true }).filter({ visible: true }).click();
        await page.waitForFunction(expected => document.querySelector('[data-testid="account-balance"]')?.textContent === expected, scenario === 'lost-full' ? '$0.00' : '$472.00');
        assert(reads[1] >= 2); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
        report.runs.push({ width, role, scenario, writes: calls.length, receipts: invoice.payments.length, accountReads: reads }); await page.close();
      }
    }
    assert.deepEqual(report.errors, []); fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2)); console.log(JSON.stringify(report));
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
