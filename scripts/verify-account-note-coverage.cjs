const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { fixture } = require('./verify-account-overview.cjs');
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), { randomUUID } = require('node:crypto');
const root = path.resolve(__dirname, '..'), dist = process.env.OPS_DIST || path.join(root, 'apps/divoc-ops/dist');
const origin = 'https://note-coverage.example.test', out = path.join(root, '.logs/account-notes-browser');
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true }), report = { cases: [], errors: [], writes: [] };
  try {
    for (const width of [1440, 390]) for (const role of ['admin', 'ops', 'coordinador']) {
      const page = await browser.newPage({ viewport: { width, height: 1000 } }); page.setDefaultTimeout(20000);
      const data = fixture('credit'), id = data.account.itinerary.id, opened = [];
      const line = (charge, i) => ({ id: 'line-' + i, passengerChargeId: charge, reservationId: 'same-segment', reservationFolio: 'RSV-NOTE', sequence: 1,
        passengerName: 'Pasajero guardado', pickup: 'Origen guardado', dropoff: 'Destino guardado', total: '58.00', terminalStatus: 'completed',
        foraneoPricing: { distanceKm: 10, ratePerKm: 8, distanceAmount: '80.00', concepts: [{ description: 'Peaje guardado', amount: 20 }], conceptsTotal: '20.00', subtotal: '100.00' } });
      const makeNote = (folio, patch = {}) => ({ id: randomUUID(), folio, version: 1, status: 'issued', billingScope: 'passenger', currency: 'MXN', total: '116.00',
        fareTotal: '100.00', waitingTotal: '0.00', adjustmentTotal: null, serviceTotal: '0.00', nightTotal: '0.00', tipTotal: '0.00', vatTotal: '16.00',
        issuedAt: '2025-09-01T18:00:00Z', issuedByName: 'Operador original', passengerName: 'Pasajero guardado', recipient: { type: 'client', name: 'Receptor guardado' },
        invoiceId: null, lines: [line('c1', 1), line('c2', 2)], ...patch });
      const notes = [makeNote('NOT-PARTIAL'), makeNote('NOT-LEGACY', { billingScope: 'segment', currency: 'USD', total: '99.99', recipient: null, lines: [] }),
        makeNote('NOT-CANCELLED', { status: 'cancelled', cancellationReason: 'Motivo original', cancelledAt: '2025-09-02T18:00:00Z', lines: [line('c3', 3)] })];
      const doc = (folio, status, charges = [], noteFolios = []) => ({ id: randomUUID(), folio, status, documentType: 'invoice', purpose: 'standard', billingScope: 'passenger',
        amount: '58.00', amountPaid: '0.00', currency: 'MXN', issuedAt: '2025-09-01T18:00:00Z', dueAt: '2025-09-15T18:00:00Z',
        coverage: { recipientName: 'Receptor fiscal', responsibleName: 'Responsable documental', noteFolios, passengerChargeIds: charges, segments: [{ id: 'same-segment', folio: 'RSV-NOTE' }], otherAccountCount: 1, accountLineAmount: '58.00' },
        lines: [], services: [], serviceNotes: [], payments: [], paymentApplications: [], reminders: [], client: null });
      const docs = [doc('FAC-DRAFT', 'draft', ['c1', 'c1']), doc('FAC-PARTIAL', 'emitted', ['c2']), doc('FAC-LEGACY', 'emitted'),
        doc('FAC-CANCELLED', 'cancelled', [], ['NOT-CANCELLED']), doc('FAC-UNRELATED', 'emitted')];
      notes[1].invoiceId = docs[2].id;
      data.account.itinerary.notes = notes; data.account.itinerary.billingAllocations = [];
      data.account.invoices = role === 'coordinador' ? [] : docs;
      page.on('pageerror', e => report.errors.push(e.message));
      await page.addInitScript(role => { localStorage.setItem('divoc_token', 'synthetic'); localStorage.setItem('divoc_user', JSON.stringify({ id: 'note-operator', role, name: 'Operador', email: 'test@example.test' })); }, role);
      await page.routeWebSocket('**/*', socket => socket.close());
      await page.route('**/*', async route => {
        const req = route.request(), url = new URL(req.url()), p = url.pathname;
        if (url.origin !== origin || p.startsWith('/socket.io')) return route.abort();
        if (p.startsWith('/api/')) {
          if (p.endsWith('/invoice/preview')) return route.fulfill({ json: { invoice: data.invoice } });
          if (req.method() !== 'GET') report.writes.push(p);
          let json = { data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 1 } };
          if (p === '/api/invoice-accounts/' + id) json = data.account;
          else if (p === '/api/invoice-accounts/clients') json = { clients: [] };
          else if (p === '/api/invoice-accounts') json = { data: [], total: 0, page: 1, limit: 20, summary: [], viewCounts: {} };
          else if (p.startsWith('/api/invoices/')) { const selected = docs.find(d => d.id === p.split('/').at(-1)); assert.ok(selected); opened.push(selected.id); json = { invoice: selected }; }
          else if (p === '/api/dashboard/today') json = { afterHoursTrips: [], morningTrips: [], afternoonTrips: [], kpis: {}, alerts: { auto: [], manual: [] } };
          return route.fulfill({ json });
        }
        const file = p.startsWith('/assets/') ? p.slice(1) : 'index.html';
        return route.fulfill({ path: path.join(dist, file), contentType: file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : 'text/html' });
      });
      await page.goto(origin + '/invoice?account=' + id);
      const modal = page.getByRole('dialog'); await modal.getByRole('button', { name: 'Notas', exact: true }).click();
      const history = modal.getByRole('region', { name: 'Historial y cobertura de notas' }); await history.waitFor();
      const partial = history.getByRole('article', { name: 'Nota NOT-PARTIAL' }), legacy = history.getByRole('article', { name: 'Nota NOT-LEGACY' }), cancelled = history.getByRole('article', { name: 'Nota NOT-CANCELLED' });
      await partial.getByText('Receptor guardado', { exact: true }).waitFor();
      await partial.getByText('Ver conceptos y tramos', { exact: true }).click();
      assert.equal(await partial.getByRole('listitem').count(), 2); assert.match(await partial.innerText(), /\$16\.00 MXN/);
      assert.equal(await partial.getByText('Referencia del tramo RSV-NOTE; no sumar al importe de la nota', { exact: true }).count(), 1);
      await partial.getByText('Peaje guardado', { exact: true }).waitFor();
      assert.match(await legacy.innerText(), /Sin receptor identificado/); assert.match(await legacy.innerText(), /\$99\.99 USD/);
      assert.match(await cancelled.innerText(), /Importe histórico/); assert.match(await cancelled.innerText(), /Motivo original/);
      assert.equal(await cancelled.getByRole('button', { name: 'Cancelar nota', exact: true }).count(), 0);
      assert.equal(await history.getByText('FAC-UNRELATED', { exact: false }).count(), 0);
      if (role === 'coordinador') { assert.equal(await history.getByRole('button', { name: 'Abrir documento relacionado', exact: true }).count(), 0); assert.equal(await history.getByText('Responsable documental', { exact: false }).count(), 0); }
      else {
        assert.equal(await partial.getByText('Comparte 1 de 2 cargos identificados de la nota.', { exact: true }).count(), 2);
        await legacy.getByRole('button', { name: 'Abrir documento relacionado', exact: true }).click();
        await modal.getByRole('heading', { name: /FAC-LEGACY/ }).waitFor(); assert.equal(opened.at(-1), docs[2].id);
        await modal.getByRole('button', { name: 'Notas', exact: true }).click();
      }
      await history.waitFor(); if (role === 'admin') { await history.scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(out, 'notes-' + width + '.png') }); }
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      report.cases.push({ role, width, opened, notesWithoutAllocations: 3 }); await page.close();
    }
    assert.deepEqual(report.errors, []); assert.deepEqual(report.writes, []);
    fs.writeFileSync(path.join(out, 'verification.json'), JSON.stringify(report, null, 2)); console.log(JSON.stringify({ passed: report.cases.length, errors: 0, writes: 0 }));
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
