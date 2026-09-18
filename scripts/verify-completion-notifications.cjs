// Build OPS first. Set PLAYWRIGHT_MODULE if Playwright is not in node_modules.
// --production verifies published assets with all API calls intercepted.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const production = process.argv.includes('--production');
const root = path.resolve(__dirname, '../apps/divoc-ops/dist');
const server = http.createServer((req, res) => {
  let file = path.join(root, new URL(req.url, 'http://localhost').pathname);
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(root, 'index.html');
  res.setHeader('Content-Type', file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : 'text/html');
  res.end(fs.readFileSync(file));
});
const common = {
  audience: 'shared', status: 'pending', severity: 'info', reservationRequest: null, client: null, changeRequest: null,
  claimedBy: null, claimedAt: null, resolvedBy: null, resolvedAt: null, resolutionCode: null, resolutionNote: null,
  createdAt: '2026-09-18T16:00:00Z', updatedAt: '2026-09-18T16:00:00Z',
};
const notifications = [
  { ...common, id: 'segment-notification', type: 'segment_completed', title: 'Tramo completado',
    message: 'RSV-TEST-1 completado. Siguiente tramo: RSV-TEST-2.', reservation: { id: 'first', folio: 'RSV-TEST-1' },
    data: { itineraryFolio: 'ITN-TEST', completedReservationFolio: 'RSV-TEST-1', nextReservationId: 'next',
      nextReservationFolio: 'RSV-TEST-2', nextScheduledAt: '2026-09-18T17:00:00Z', nextPickup: 'Hotel de prueba', nextDropoff: 'Aeropuerto de prueba' } },
  { ...common, id: 'service-notification', type: 'service_completed', title: 'Servicio completado',
    message: 'ITN-TEST-2 completado. Monto cobrado: $382.80 MXN.', reservation: { id: 'last', folio: 'RSV-TEST-3' },
    data: { itineraryFolio: 'ITN-TEST-2', completedReservationFolio: 'RSV-TEST-3', collectedAmount: '382.80', currency: 'MXN' } },
];
(async () => {
  if (!production) await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = production ? 'https://ops.cdivoc.com' : `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    for (const role of ['admin', 'ops', 'coordinador']) {
      const page = await browser.newPage();
      page.setDefaultTimeout(10000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.addInitScript(role => {
        localStorage.setItem('divoc_user', JSON.stringify({ id: 'test-user', role, name: 'Test', email: 'test@example.invalid' }));
        localStorage.setItem('divoc_token', 'synthetic');
      }, role);
      await page.route('**/socket.io/**', route => route.abort());
      await page.route('**/api/**', route => {
        const url = new URL(route.request().url()).pathname;
        if (url === '/api/notifications') return route.fulfill({ json: { data: notifications, meta: { total: 2, openCount: 2, reservationRequestOpenCount: 0 } } });
        return route.fulfill({ json: { data: [], meta: { total: 0, totalPages: 1, openCount: 0, reservationRequestOpenCount: 0 } } });
      });
      await page.goto(`${base}/solicitudes`);
      await page.getByTitle('2 alertas pendientes').click();
      const segment = page.locator('article').filter({ has: page.getByText('Siguiente tramo', { exact: true }) });
      await segment.getByText('RSV-TEST-2', { exact: true }).waitFor();
      assert((await segment.innerText()).includes('Hotel de prueba → Aeropuerto de prueba'));
      const service = page.locator('article').filter({ has: page.getByText('Monto cobrado', { exact: true }) });
      await service.getByText('Cobros registrados al completar el servicio.').waitFor();
      assert((await service.innerText()).includes('$382.80'));
      assert.equal(await service.getByText('Límite', { exact: true }).count(), 0);
      assert.equal(await service.getByRole('button', { name: 'Ir a Facturación' }).count(), 0);
      assert.deepEqual(errors, []);
      const nextRequest = page.waitForRequest(request => new URL(request.url()).pathname === '/api/reservations/next');
      await segment.getByRole('button', { name: 'Abrir siguiente tramo', exact: true }).click();
      await nextRequest;
      assert.equal(new URL(page.url()).pathname, '/reservaciones');
      console.log(`PASS ${role}: next leg, collected amount, navigation`);
      await page.close();
    }
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
