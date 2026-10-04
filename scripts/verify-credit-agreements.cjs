// Built OPS UI; synthetic API and static assets are intercepted. No business writes.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..'), origin = 'https://credit-agreements.example.test';
const out = path.join(root, '.logs/credit-agreements-browser');
const id = '11111111-1111-4111-8111-111111111111', clientId = '21111111-1111-4111-8111-111111111111';
const base = { id, folio: 'RSV-CREDITO-TEST', passengerName: 'Pasajero de prueba', passengers: 1, luggage: 0, channel: 'phone',
  paymentType: 'cxc', pickup: 'Hotel', dropoff: 'Aeropuerto', category: 'local', budgetAmount: '1000',
  scheduledAt: '2026-09-30T19:00:00Z', originalScheduledAt: '2026-09-30T19:00:00Z', originalScheduleSource: 'captured',
  actualServiceAt: '2026-10-03T16:00:00Z', startedAt: '2026-10-03T16:00:00Z', scheduledEndAt: null, updatedAt: '2026-10-03T20:00:00.000Z',
  status: 'completed', operationalStatus: 'completed', completedAt: null, creditAgreement: null, archivedAt: null,
  driver: null, vehicle: null, client: { id: clientId, name: 'Cliente de prueba', creditDays: 30 }, passenger: null, service: null,
  itinerary: { id: 'itinerary', folio: 'ITN-TEST', segmentCount: 1, directCollectionMode: 'per_segment' }, itinerarySequence: 1,
  requestDraft: false, waitingTimeMarksCount: 0, waitingTimeTotalMarksCount: 0, stops: [], passengerAssignments: [], createdAt: '2026-09-20T18:00:00Z' };
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const report = { runs: [], errors: [] };
  try {
    for (const width of [1440, 390]) for (const role of ['admin', 'ops', 'coordinador']) {
      const page = await browser.newPage({ viewport: { width, height: 1050 }, timezoneId: 'Asia/Tokyo' });
      page.setDefaultTimeout(15000);
      page.setDefaultNavigationTimeout(30000);
      let res = structuredClone(base), events = [], conflict = false;
      const calls = [];
      page.on('pageerror', e => { report.errors.push(e.message); console.error(e.stack); });
      await page.addInitScript(({ role, id }) => { localStorage.setItem('divoc_token', 'synthetic'); localStorage.setItem('divoc_user', JSON.stringify({ id, name: 'Usuario de prueba', email: 'test@example.test', role })); }, { role, id });
      await page.routeWebSocket('**/*', socket => socket.close());
      await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.fallback() : route.abort());
      await page.route('**/socket.io/**', route => route.abort());
      await page.route(`${origin}/**`, async route => {
        const request = route.request(), p = new URL(request.url()).pathname;
        if (p === `/api/reservations/${id}/credit-terms`) {
          const body = request.postDataJSON(); calls.push(body);
          if (conflict) { conflict = false; return route.fulfill({ status: 409, json: { error: 'La reservación cambió. Recargue antes de guardar.' } }); }
          assert.equal(body.expectedUpdatedAt, res.updatedAt);
          assert.ok(body.reason.length >= 5 && body.reference.length >= 3);
          const field = body.kind === 'agreement' ? 'creditAgreement' : 'completedAt';
          const previousValue = field === 'creditAgreement' ? res.creditAgreement?.agreedDueAt ?? null : res.completedAt;
          if (body.kind === 'agreement') res.creditAgreement = { version: 'service-credit-agreement.v1', agreedDueAt: body.agreedDueAt, clientId, reason: body.reason, reference: body.reference, recordedById: id, recordedAt: '2026-10-03T21:00:00.000Z' };
          else { assert.equal(body.confirmed, true); res.completedAt = body.completedAt; }
          events.push({ id: `event-${calls.length}`, type: body.kind === 'agreement' ? 'credit_agreement_changed' : 'completed_at_evidenced', previousValue,
            newValue: body.kind === 'agreement' ? body.agreedDueAt : body.completedAt, source: 'ops', actorName: 'Usuario de prueba', reason: body.reason, metadata: { reference: body.reference }, createdAt: '2026-10-03T21:00:00.000Z' });
          res.updatedAt = `2026-10-03T21:0${calls.length}:00.000Z`;
          return route.fulfill({ json: { changed: true } });
        }
        if (p === `/api/reservations/${id}/events`) return route.fulfill({ json: { events } });
        if (p === `/api/reservations/${id}/payment-request`) return route.fulfill({ json: { paymentRequest: null } });
        if (p === `/api/reservations/${id}`) return route.fulfill({ json: { reservation: res } });
        if (p === '/api/reservations') return route.fulfill({ json: { data: [res], meta: { total: 1, page: 1, limit: 100, totalPages: 1 } } });
        if (p === '/api/dashboard/today') return route.fulfill({ json: { afterHoursTrips: [], morningTrips: [], afternoonTrips: [], kpis: {}, alerts: { auto: [], manual: [] } } });
        if (p.startsWith('/api/')) return route.fulfill({ json: { data: [], meta: { total: 0, page: 1, totalPages: 1 }, notifications: [], unreadCount: 0 } });
        const file = p.startsWith('/assets/') || p.endsWith('.svg') ? p.slice(1) : 'index.html';
        return route.fulfill({ path: path.join(root, 'apps/divoc-ops/dist', file), contentType: file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.svg') ? 'image/svg+xml' : 'text/html' });
      });
      await page.goto(`${origin}/reservaciones?open=${id}`, { waitUntil: 'domcontentloaded' });
      const panel = page.getByRole('region', { name: 'Crédito y evidencia de realización' });
      const fillEvidence = async () => { await panel.getByLabel('Motivo', { exact: false }).fill('Confirmado con evidencia del cliente'); await panel.getByLabel('Referencia del acuerdo o evidencia').fill('Correo 03/10 del cliente'); };
      await panel.getByRole('button', { name: 'Registrar fecha pactada', exact: true }).click().catch(async error => {
        console.error(report.errors, await page.locator('body').innerText());
        await page.screenshot({ path: path.join(out, 'failure.png'), fullPage: true }); throw error;
      });
      await panel.getByLabel('Fecha pactada', { exact: true }).fill('2026-10-20');
      await fillEvidence();
      await panel.getByRole('button', { name: 'Guardar condiciones y evidencia' }).click();
      await panel.getByRole('button', { name: 'Modificar acuerdo de pago' }).waitFor();
      assert.equal(calls[0].agreedDueAt, '2026-10-21T05:59:59.999Z');
      await panel.getByRole('button', { name: 'Modificar acuerdo de pago' }).click();
      await panel.getByLabel('Hora pactada').fill('12:30'); await fillEvidence();
      await panel.getByRole('button', { name: 'Guardar condiciones y evidencia' }).click();
      await panel.getByRole('button', { name: 'Modificar acuerdo de pago' }).waitFor();
      assert.equal(calls[1].agreedDueAt, '2026-10-20T18:30:00.000Z');
      await panel.getByRole('button', { name: 'Modificar acuerdo de pago' }).click();
      await panel.getByLabel('Usar días de crédito', { exact: false }).check(); await fillEvidence(); conflict = true;
      await panel.getByRole('button', { name: 'Guardar condiciones y evidencia' }).click();
      await panel.getByRole('alert').waitFor();
      assert.equal(res.creditAgreement.agreedDueAt, '2026-10-20T18:30:00.000Z');
      await panel.getByRole('button', { name: 'Recargar reservación' }).click();
      await panel.getByRole('button', { name: 'Modificar acuerdo de pago' }).click();
      await panel.getByLabel('Usar días de crédito', { exact: false }).check(); await fillEvidence();
      await panel.getByRole('button', { name: 'Guardar condiciones y evidencia' }).click();
      await panel.getByRole('button', { name: 'Registrar fecha pactada' }).waitFor();
      assert.equal(calls[3].agreedDueAt, null);
      await panel.getByRole('button', { name: 'Registrar evidencia de fin real' }).click();
      assert.equal(await panel.getByLabel('Fecha del fin real').inputValue(), '');
      await panel.getByLabel('Fecha del fin real').fill('2026-10-03'); await panel.getByLabel('Hora del fin real').fill('12:00');
      await fillEvidence(); await panel.getByLabel('Confirmo que verifiqué', { exact: false }).check();
      if (role === 'admin') await page.screenshot({ path: path.join(out, `evidence-${width}.png`), fullPage: true });
      await panel.getByRole('button', { name: 'Guardar condiciones y evidencia' }).click();
      await panel.getByText('Fecha límite:', { exact: false }).waitFor();
      assert.equal(calls[4].completedAt, '2026-10-03T18:00:00.000Z');
      assert.equal(await panel.getByRole('button', { name: 'Registrar evidencia de fin real' }).count(), 0);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
      await page.getByRole('button', { name: 'Bitácora', exact: true }).click();
      await page.getByText('Fin real registrado con evidencia', { exact: false }).waitFor();
      res.service = { id: 'service', fare: '1000', total: '1160', tip: '0', waitingAmount: '0', serviceAmount: '0', nightAmount: '0', vatAmount: '160', paidAt: null, scheduledCollectionAt: '2026-11-03T06:59:59.999Z' };
      await page.goto(`${origin}/reservaciones?open=${id}`, { waitUntil: 'domcontentloaded' });
      await panel.getByText('Vencimiento guardado:', { exact: false }).waitFor();
      assert.equal(await panel.getByRole('button').count(), 0);
      report.runs.push({ width, role, successfulWrites: events.length, conflicts: 1, historyVisible: true, closedReadOnly: true });
      console.log(`PASS ${width} ${role}: agreement, explicit hour, conflict, withdrawal, evidence, history, closed read-only`);
      await page.close();
    }
    assert.deepEqual(report.errors, []);
    fs.writeFileSync(path.join(out, 'verification.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ runs: report.runs.length, successfulWrites: report.runs.reduce((n, r) => n + r.successfulWrites, 0), errors: report.errors }));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
