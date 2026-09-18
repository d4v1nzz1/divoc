// Build midivoc-client first. Requires Playwright (or PLAYWRIGHT_MODULE) and Chrome.
// --production checks deployed assets while intercepting every API request.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const production = process.argv.includes('--production');
const root = path.resolve(__dirname, '../apps/midivoc-client/dist');
const server = http.createServer((req, res) => {
  let file = path.join(root, new URL(req.url, 'http://localhost').pathname);
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(root, 'index.html');
  res.setHeader('Content-Type', file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : 'text/html');
  res.end(fs.readFileSync(file));
});

const centers = [
  { id: '10000000-0000-4000-8000-000000000001', code: 'CC-100', name: 'DIRECCIÓN', description: null, color: '#17324D', active: true, createdAt: '', updatedAt: '', _count: { passengers: 2 } },
  { id: '20000000-0000-4000-8000-000000000002', code: 'CC-200', name: 'OPERACIONES', description: null, color: '#047857', active: true, createdAt: '', updatedAt: '', _count: { passengers: 1 } },
];
const passengers = [
  ['p1', 'Ana Torres', centers[0]], ['p2', 'Daniel Gutiérrez', centers[0]], ['p3', 'Andrés Vega', centers[1]],
].map(([id, name, center], index) => ({
  id, name, phone: `656113410${index + 1}`, email: `${id}@example.invalid`, frequent: true, active: true,
  position: 'Prueba', department: center.name, costCenter: `${center.code} ${center.name}`,
  costCenterId: center.id, costCenterRecord: center, createdAt: '',
}));

(async () => {
  if (!production) await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = production ? 'https://clientes.cdivoc.com' : `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    page.setDefaultTimeout(5000);
    const errors = [], mutations = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      localStorage.setItem('divoc_client_token', 'synthetic');
      localStorage.setItem('divoc_client_user', JSON.stringify({ id: 'client-user', name: 'DEZZ', email: 'dezz@example.invalid', role: 'client' }));
    });
    await page.route('**/socket.io/**', route => route.abort());
    await page.route('**/api/**', route => {
      const request = route.request();
      const url = new URL(request.url());
      if (request.method() !== 'GET') mutations.push({ method: request.method(), path: url.pathname, body: request.postDataJSON() });
      if (url.pathname === '/api/auth/me') return route.fulfill({ json: { user: { id: 'client-user', name: 'DEZZ', email: 'dezz@example.invalid', role: 'client' } } });
      if (url.pathname === '/api/client/me/passengers') {
        const filter = url.searchParams.get('costCenterId');
        const data = filter ? passengers.filter(passenger => passenger.costCenterId === filter) : passengers;
        return route.fulfill({ json: { data, meta: { page: 1, limit: 100, total: data.length, totalPages: 1 } } });
      }
      if (url.pathname === '/api/client/me/cost-centers' && request.method() === 'GET') return route.fulfill({ json: { costCenters: centers } });
      if (url.pathname === '/api/client/me/cost-centers' && request.method() === 'POST') {
        const body = request.postDataJSON();
        centers.push({ id: '30000000-0000-4000-8000-000000000003', active: true, createdAt: '', updatedAt: '', description: null, _count: { passengers: 0 }, ...body });
        return route.fulfill({ status: 201, json: { costCenter: centers.at(-1) } });
      }
      return route.fulfill({ json: {} });
    });

    await page.goto(`${base}/pasajeros`);
    await page.getByText('Ana Torres', { exact: true }).waitFor();
    await page.getByTitle('Agrupar por centro de costos').click();
    await page.waitForTimeout(200);
    await page.locator('tbody tr').filter({ hasText: 'CC-100 · DIRECCIÓN' }).first().waitFor();
    await page.locator('tbody tr').filter({ hasText: 'CC-200 · OPERACIONES' }).first().waitFor();
    if (!production) await page.screenshot({ path: '.logs/cost-centers-grouped.png', fullPage: true });

    await page.getByLabel('Filtrar por centro de costos').selectOption(centers[1].id);
    await page.getByText('Andrés Vega', { exact: true }).waitFor();
    assert.equal(await page.getByText('Ana Torres', { exact: true }).count(), 0);

    await page.getByRole('button', { name: 'Agregar pasajero', exact: true }).click();
    const passengerDialog = page.getByRole('dialog', { name: 'Nuevo pasajero' });
    await passengerDialog.locator('#p-cc').selectOption(centers[1].id);
    assert.equal(await passengerDialog.locator('#p-cc').inputValue(), centers[1].id);
    await passengerDialog.getByRole('button', { name: 'Cancelar', exact: true }).click();

    await page.getByRole('button', { name: 'Administrar centros', exact: true }).click();
    const catalog = page.getByRole('dialog', { name: 'Centros de costos' });
    await catalog.getByText('2 pasajeros', { exact: true }).waitFor();
    await catalog.locator('#cc-code').fill('CC-300');
    await catalog.locator('#cc-name').fill('COMERCIAL');
    await catalog.getByRole('button', { name: 'Agregar centro', exact: true }).click();
    await catalog.getByText('CC-300', { exact: true }).waitFor();
    if (!production) await page.screenshot({ path: '.logs/cost-centers-catalog.png', fullPage: true });
    assert(mutations.some(item => item.method === 'POST' && item.path === '/api/client/me/cost-centers' && item.body.code === 'CC-300'));
    assert.deepEqual(errors, []);
    console.log('catalog, selector, filter and grouped passenger view passed');
    await page.close();
  } finally {
    await browser.close();
    server.close();
  }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
