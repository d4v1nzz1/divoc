// API calls are intercepted even with --production; no business records are changed.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const production = process.argv.includes('--production');
const origin = production ? 'https://ops.cdivoc.com' : 'https://schedule.example.test';
const id = '11111111-1111-4111-8111-111111111111';
const base = {
  id, folio: 'RSV-HORARIO-TEST', passengerName: 'Servicio de prueba', passengers: 1, luggage: 0, channel: 'phone',
  paymentType: 'cxc', pickup: 'Hotel', dropoff: 'Aeropuerto', category: 'local',
  scheduledAt: '2026-09-24T19:45:00.000Z', originalScheduledAt: '2026-09-24T19:45:00.000Z', originalScheduleSource: 'captured',
  actualServiceAt: null, scheduledEndAt: null, updatedAt: '2026-09-25T15:00:00.000Z',
  status: 'completed', operationalStatus: 'completed', completedAt: '2026-09-24T21:00:00Z', driver: null, vehicle: null, client: null, passenger: null,
  service: { id: 'service', fare: '100', total: '116', tip: '0', tipPercent: '0', waitingAmount: '0', serviceAmount: '0', nightAmount: '0', vatAmount: '16', paymentMethod: 'cash' },
  itinerary: { id: 'i', folio: 'ITN-TEST', segmentCount: 1, directCollectionMode: 'per_segment' }, itinerarySequence: 1,
  requestDraft: false, waitingTimeMarksCount: 0, waitingTimeTotalMarksCount: 0, stops: [], passengerAssignments: [], createdAt: '2026-09-20T18:00:00Z',
};
(async () => {
  const out = path.join(root, '.logs/schedules'); fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    for (const mobile of [false, true]) {
      const page = await browser.newPage({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 } });
      page.setDefaultTimeout(15000);
      const errors = [], calls = []; let res = structuredClone(base), events = [], conflict = false;
      page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(role => {
        localStorage.setItem('divoc_token', 'synthetic');
        localStorage.setItem('divoc_user', JSON.stringify({ id: 'test', name: 'Usuario de prueba', email: 'test@example.invalid', role }));
      }, mobile ? 'coordinador' : 'admin');
      await page.route('**/socket.io/**', r => r.abort());
      await page.routeWebSocket('**/socket.io/**', socket => socket.close());
      await page.route(`${origin}/**`, async route => {
        const req = route.request(), p = new URL(req.url()).pathname;
        if (p === `/api/reservations/${id}/schedule`) {
          const data = req.postDataJSON(); calls.push(data);
          if (conflict) { conflict = false; return route.fulfill({ status: 409, json: { error: 'El servicio cambió. Recargue antes de guardar el horario.' } }); }
          assert.equal(data.expectedUpdatedAt, res.updatedAt);
          const field = data.kind === 'actual' ? 'actualServiceAt' : 'scheduledAt';
          events.push({ id: `event-${calls.length}`, type: data.kind === 'actual' ? 'actual_service_at_changed' : 'scheduled_at_changed', source: 'ops',
            previousValue: res[field], newValue: data[field], actorName: 'Usuario de prueba', reason: data.reason, metadata: { status: res.status, reference: data.reference }, createdAt: '2026-09-25T18:00:00.000Z' });
          res[field] = data[field]; res.updatedAt = `2026-09-25T18:0${calls.length}:00.000Z`;
          return route.fulfill({ json: { warnings: [] } });
        }
        if (p === `/api/reservations/${id}/events`) return route.fulfill({ json: { events } });
        if (p === `/api/reservations/${id}/payment-request`) return route.fulfill({ json: { paymentRequest: null } });
        if (p === `/api/reservations/${id}`) return route.fulfill({ json: { reservation: res } });
        if (p === '/api/reservations') return route.fulfill({ json: { data: [res], meta: { total: 1, page: 1, limit: 100, totalPages: 1 } } });
        if (p.startsWith('/api/')) return route.fulfill({ json: { data: [], notifications: [], unreadCount: 0 } });
        if (production) return route.continue();
        const file = p.startsWith('/assets/') || p.endsWith('.svg') ? p.slice(1) : 'index.html';
        return route.fulfill({ path: path.join(root, 'apps/divoc-ops/dist', file), contentType: file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.svg') ? 'image/svg+xml' : 'text/html' });
      });
      await page.goto(`${origin}/reservaciones?open=${id}`);
      const panel = page.getByRole('region', { name: 'Horarios del servicio' });
      await panel.getByRole('button', { name: 'Registrar horario real', exact: true }).click().catch(async e => {
        console.error(errors, (await page.locator('body').innerText()).slice(-8000));
        await page.screenshot({ path: path.join(out, 'failure.png'), fullPage: true }); throw e;
      });
      await panel.getByLabel('Nuevo horario real').fill('2026-09-24T05:00');
      await panel.getByLabel('Motivo del cambio').fill('Cambio de horario solicitado por cliente');
      await panel.getByLabel('Referencia').fill('Correo del cliente');
      await panel.getByRole('button', { name: 'Guardar horario' }).click();
      await panel.getByRole('button', { name: 'Corregir horario real' }).waitFor();
      assert.equal(calls[0].actualServiceAt, '2026-09-24T11:00:00.000Z');
      assert.equal(res.scheduledAt, base.scheduledAt);
      assert.equal(await panel.getByRole('button', { name: 'Cambiar horario programado' }).count(), 0);
      await page.screenshot({ path: path.join(out, `${production ? 'published' : 'local'}-${mobile ? 'mobile' : 'desktop'}.png`), fullPage: true });
      await panel.getByRole('button', { name: 'Corregir horario real' }).click();
      await panel.getByLabel('Nuevo horario real').fill('2026-09-24T05:15');
      await panel.getByLabel('Motivo del cambio').fill('Corrección documentada');
      conflict = true;
      await panel.getByRole('button', { name: 'Guardar horario' }).click();
      await panel.getByRole('alert').waitFor();
      assert.equal(events.length, 1);
      await panel.getByRole('button', { name: 'Recargar servicio' }).click();
      await panel.getByRole('button', { name: 'Corregir horario real' }).waitFor();
      await panel.getByRole('button', { name: 'Corregir horario real' }).click();
      await panel.getByLabel('Nuevo horario real').fill('2026-09-24T05:15');
      await panel.getByLabel('Motivo del cambio').fill('Corrección documentada');
      await panel.getByRole('button', { name: 'Guardar horario' }).click();
      await panel.getByRole('button', { name: 'Corregir horario real' }).waitFor();
      assert.equal(events.length, 2);
      await page.getByRole('button', { name: 'Bitácora', exact: true }).click();
      await page.getByText('Referencia: Correo del cliente', { exact: true }).waitFor();
      assert.equal(await page.getByText('Horario real modificado', { exact: false }).count(), 2);
      res = { ...res, status: 'assigned', operationalStatus: 'assigned', service: null, actualServiceAt: null, originalScheduleSource: 'migration_baseline' };
      await page.goto(`${origin}/reservaciones?open=${id}`);
      await panel.getByRole('button', { name: 'Cambiar horario programado' }).click();
      await panel.getByLabel('Nuevo horario programado').fill('2026-09-25T05:00');
      await panel.getByLabel('Motivo del cambio').fill('Reprogramación cliente');
      await panel.getByRole('button', { name: 'Guardar horario' }).click();
      await panel.getByRole('button', { name: 'Cambiar horario programado' }).waitFor();
      assert.equal(calls.at(-1).kind, 'scheduled');
      assert.equal(calls.at(-1).scheduledAt, '2026-09-25T11:00:00.000Z');
      assert.equal(res.originalScheduledAt, base.originalScheduledAt);
      assert.deepEqual(errors, []);
      console.log(`PASS ${production ? 'published' : 'local'} ${mobile ? 'mobile coordinator' : 'desktop admin'}: actual time, correction, conflict, history and assigned reschedule`);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
