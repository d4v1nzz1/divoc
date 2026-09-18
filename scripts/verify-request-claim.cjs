// Build divoc-ops first. Requires Playwright (or PLAYWRIGHT_MODULE) and Chrome.
// --production checks deployed assets; every API call is intercepted with fixtures.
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

(async () => {
  if (!production) await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = production ? 'https://ops.cdivoc.com' : `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    for (const role of ['admin', 'ops', 'coordinador']) {
      const page = await browser.newPage();
      page.setDefaultTimeout(5000);
      let claimed = false, claims = 0, detailReads = 0, listReads = 0, navigations = 0;
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('framenavigated', frame => { if (frame === page.mainFrame()) navigations++; });
      await page.addInitScript(role => {
        localStorage.setItem('divoc_user', JSON.stringify({ id: 'test-user', role, name: 'Test User', email: 'test@example.invalid' }));
        localStorage.setItem('divoc_token', 'synthetic');
      }, role);
      // The modal must update without relying on a websocket event arriving first.
      await page.route('**/socket.io/**', route => route.abort());
      await page.route('**/api/**', route => {
        const url = new URL(route.request().url()).pathname;
        const notification = { id: 'test-notification', status: claimed ? 'in_progress' : 'pending' };
        const request = {
          id: 'test-request', folio: 'SOL-TEST-CLAIM', origin: 'cdivoc_web',
          status: claimed ? 'in_review' : 'received', passengerName: 'Synthetic Passenger',
          passengerEmail: 'test@example.invalid', passengerPhone: '+10000000000',
          receivedAt: '2026-09-17T21:29:00Z', pickup: 'Origen', dropoff: 'Destino',
          _count: { segments: 1, resultReservations: 0 }, aliases: [], auditTrail: [],
          notifications: [notification], resultReservations: [],
          segments: [{ id: 'segment', sequence: 1, scheduledAt: '2026-09-17T22:30:00Z', pickup: 'Origen', dropoff: 'Destino' }],
        };
        if (url === '/api/notifications/test-notification/claim') {
          assert.equal(route.request().method(), 'PATCH');
          claims++;
          claimed = true;
          return route.fulfill({ json: { notification: { ...notification, status: 'in_progress' } } });
        }
        if (url === '/api/reservation-requests/test-request') {
          detailReads++;
          return route.fulfill({ json: { request } });
        }
        if (url === '/api/reservation-requests') {
          listReads++;
          return route.fulfill({ json: { data: [request], meta: { total: 1, totalPages: 1 } } });
        }
        return route.fulfill({ json: { data: [], meta: { total: 0, openCount: 0, reservationRequestOpenCount: 0 } } });
      });
      await page.goto(`${base}/solicitudes`);
      const row = page.getByRole('button').filter({ hasText: 'SOL-TEST-CLAIM' });
      await row.click();
      const modal = page.locator('aside').filter({ has: page.getByRole('heading', { name: 'SOL-TEST-CLAIM' }) });
      await modal.getByText('Recibida', { exact: true }).waitFor();
      const beforeNavigation = navigations;
      await modal.getByRole('button', { name: 'Tomar solicitud', exact: true }).click();
      await modal.getByText('En revisión', { exact: true }).waitFor();
      for (const name of ['Diseñar y cotizar', 'Rechazar', 'Cancelar solicitud']) {
        const button = modal.getByRole('button', { name, exact: true });
        await button.waitFor();
        assert.equal(await button.isEnabled(), true, name);
      }
      await row.getByText('En revisión', { exact: true }).waitFor();
      assert.equal(await modal.getByRole('button', { name: 'Tomar solicitud', exact: true }).count(), 0);
      assert.equal(claims, 1);
      assert.equal(detailReads, 2, 'detail must refetch despite the fresh cache');
      assert.equal(listReads, 2, 'list must refetch despite the fresh cache');
      assert.equal(navigations, beforeNavigation, 'claim must not reload the page');
      assert.deepEqual(errors, []);
      console.log(`${role}: claim updates modal, all three buttons and list without refresh or websocket`);
      await page.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
