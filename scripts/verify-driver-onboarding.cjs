// Local browser regression; every API call is intercepted (no real accounts).
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const opsUrl = process.env.OPS_URL || 'http://localhost:5173';
const driverUrl = process.env.DRIVERS_URL || 'http://localhost:5175';
const output = path.resolve(__dirname, '../.logs/driver-onboarding');
fs.mkdirSync(output, { recursive: true });
const id = '11111111-1111-4111-8111-111111111111';
const fileId = '22222222-2222-4222-8222-222222222222';
const actor = role => ({ id: '33333333-3333-4333-8333-333333333333', name: 'Equipo DIVOC', email: 'actor@example.test', role, active: true, driverId: null, profilePhoto: null });
const pending = () => ({ id, name: 'Conductor de prueba', email: 'driver@example.test', role: 'driver', active: true, driverId: null, driver: null, profilePhoto: null, lastLogin: null });
const pageResult = data => ({ data, meta: { page: 1, limit: 100, total: data.length, totalPages: 1 } });

async function configure(page, currentUser, handler) {
  page.on('dialog', dialog => dialog.dismiss());
  await page.addInitScript(user => {
    localStorage.setItem('divoc_token', 'fixture');
    localStorage.setItem('divoc_user', JSON.stringify(user));
    localStorage.setItem('divoc_driver_token', 'fixture');
  }, currentUser);
  await page.route('**/socket.io/**', route => route.abort());
  await page.routeWebSocket('**/*', socket => socket.close());
  await page.route('**/api/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === '/api/auth/me') return route.fulfill({ json: { user: currentUser } });
    if (await handler(route, url.pathname, request)) return;
    return route.fulfill({ json: { ...pageResult([]), trips: [], unreadCount: 0 } });
  });
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    for (const width of [1440, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 1000 } });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      const admin = actor('admin');
      const users = [admin];
      let file = null, completionWrites = 0;
      await configure(page, admin, async (route, url, request) => {
        if (url === '/api/internal-users') {
          if (request.method() === 'POST') {
            const data = request.postDataJSON();
            assert.equal(data.role, 'driver');
            assert.equal(data.driverId, null);
            assert(!('license' in data));
            users.push({ ...pending(), name: data.name, email: data.email });
            await route.fulfill({ status: 201, json: { user: users[1] } });
          } else await route.fulfill({ json: pageResult(users) });
          return true;
        }
        if (url === '/api/drivers/pending') { await route.fulfill({ json: pageResult(users.filter(user => user.role === 'driver' && !user.driverId)) }); return true; }
        if (url === `/api/drivers/pending/${id}`) { await route.fulfill({ json: { account: users[1] } }); return true; }
        if (url === `/api/drivers/pending/${id}/complete`) {
          completionWrites++;
          const data = request.postDataJSON();
          for (const field of ['name', 'email', 'password', 'role', 'active', 'profilePhoto']) assert(!(field in data), field);
          file = { ...data, id: fileId, name: users[1].name, email: users[1].email, profilePhoto: null, phone: null, status: 'available', identityManagedByTalent: true };
          users[1].driverId = fileId; users[1].driver = file;
          await route.fulfill({ status: 201, json: { driver: file } }); return true;
        }
        if (url === '/api/drivers') { await route.fulfill({ json: pageResult(file ? [file] : []) }); return true; }
        if (url === `/api/drivers/${fileId}`) { await route.fulfill({ json: { driver: file } }); return true; }
        return false;
      });
      await page.goto(`${opsUrl}/choferes`);
      await page.getByRole('button', { name: 'Dar de alta en Talento' }).click();
      const talent = page.getByRole('dialog', { name: 'Talento', exact: true });
      assert.equal(await talent.getByRole('combobox', { name: /^Rol/ }).inputValue(), 'driver');
      await talent.getByLabel('Nombre completo', { exact: true }).fill('Conductor de prueba');
      await talent.getByLabel('Correo de acceso').fill('driver@example.test');
      await talent.getByLabel('Contraseña temporal').fill('temporal-2026');
      await talent.getByRole('button', { name: 'Crear cuenta' }).click();
      await talent.getByText('Expediente pendiente', { exact: true }).waitFor();
      await talent.getByRole('button', { name: 'Completar expediente', exact: true }).click();
      const complete = page.getByRole('dialog', { name: 'Completar expediente de Conductor de prueba' });
      await complete.waitFor();
      assert.equal(await complete.getByLabel('Nombre completo').inputValue(), 'Conductor de prueba');
      assert.equal(await complete.getByLabel('Nombre completo').getAttribute('readonly'), '');
      assert.equal(await complete.getByLabel('Correo', { exact: true }).inputValue(), 'driver@example.test');
      await complete.getByLabel('Licencia *', { exact: true }).fill('LIC-12345');
      await complete.getByLabel('Modalidad').selectOption('salary');
      await complete.getByRole('button', { name: 'Completar expediente', exact: true }).click();
      await complete.waitFor({ state: 'hidden' });
      await page.getByRole('cell', { name: 'LIC-12345', exact: true }).waitFor();
      assert.equal(completionWrites, 1);
      assert.equal(await page.getByRole('region', { name: 'Expedientes pendientes' }).count(), 0);
      await page.getByRole('button', { name: 'Dar de alta en Talento' }).click();
      await talent.getByText('Expediente: Conductor de prueba · Lic. LIC-12345').waitFor();
      await page.screenshot({ path: path.join(output, `talent-complete-${width}.png`) });
      assert.deepEqual(errors, []);
      await page.close();
      console.log(JSON.stringify({ width, accountFirst: true, prefilled: true, completedOnce: true, talentRefreshed: true }));
    }

    for (const role of ['ops', 'coordinador']) {
      const page = await browser.newPage();
      let completed = false;
      await configure(page, actor(role), async (route, url, request) => {
        if (url === '/api/internal-users') throw new Error('Non-admin requested the account directory');
        if (url === '/api/drivers/pending') { await route.fulfill({ json: pageResult(completed ? [] : [pending()]) }); return true; }
        if (url.endsWith('/complete')) { assert.equal(request.method(), 'POST'); completed = true; await route.fulfill({ status: 201, json: { driver: { id: fileId } } }); return true; }
        return false;
      });
      await page.goto(`${opsUrl}/choferes`);
      await page.getByRole('button', { name: 'Completar expediente', exact: true }).click();
      const dialog = page.getByRole('dialog');
      assert.equal(await page.getByRole('button', { name: 'Dar de alta en Talento' }).count(), 0);
      await dialog.getByLabel('Licencia *', { exact: true }).fill('LIC-12345');
      await dialog.getByRole('button', { name: 'Completar expediente' }).click();
      await dialog.waitFor({ state: 'hidden' });
      assert(completed);
      await page.close();
      console.log(JSON.stringify({ role, canCompleteWithoutAccountAdministration: true }));
    }

    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    let complete = false, tripRequests = 0, profileRequests = 0;
    const portalErrors = [];
    page.on('pageerror', error => portalErrors.push(error.message));
    await configure(page, pending(), async (route, url) => {
      if (url === '/api/driver/me/profile') {
        profileRequests++;
        await route.fulfill({ json: { profile: complete ? { id: fileId, name: pending().name, license: 'LIC-12345', status: 'available' } : null, onboardingStatus: complete ? 'complete' : 'pending' } }); return true;
      }
      if (url.includes('/trips/')) { tripRequests++; await route.fulfill({ status: 404, json: { error: 'Trip not found' } }); return true; }
      return false;
    });
    await page.goto(`${driverUrl}/viaje/unknown`);
    await page.getByRole('heading', { name: 'Expediente pendiente de completar' }).waitFor();
    assert.equal(tripRequests, 0);
    await page.screenshot({ path: path.join(output, 'portal-pending.png') });
    complete = true;
    await page.evaluate(() => {
      window.dispatchEvent(new CustomEvent('divoc:realtime-change', { detail: { entity: 'driver', topics: ['drivers'], entityId: 'collection' } }));
    });
    try {
      await page.getByRole('heading', { name: 'Expediente pendiente de completar' }).waitFor({ state: 'hidden' });
    } catch (error) {
      console.error({ profileRequests, portalErrors });
      throw error;
    }
    await page.getByRole('link', { name: 'Perfil' }).waitFor();
    console.log(JSON.stringify({ portalPending: true, deepLinkBlocked: true, completionWithoutReload: true }));
    await page.close();
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
