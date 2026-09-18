// --production checks published assets with all API requests intercepted.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const production = process.argv.includes('--production');
const base = production ? 'https://ops.cdivoc.com' : 'http://localhost:5173';
const output = path.resolve(__dirname, '../.logs/talent-profile');
fs.mkdirSync(output, { recursive: true });
const photo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aE9sAAAAASUVORK5CYII=';
const driverId = '11111111-1111-4111-8111-111111111111';
const driver = { id: driverId, name: 'Conductor Prueba', profilePhoto: photo, license: 'LIC-12345', modality: 'salary', status: 'available', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
const users = ['admin', 'ops', 'coordinador', 'driver'].map((role, index) => ({ id: `22222222-2222-4222-8222-22222222222${index}`, name: role === 'driver' ? driver.name : `Equipo ${role}`, email: `${role}@example.test`, role, active: true, profilePhoto: role === 'driver' ? photo : null, lastLogin: null, driverId: role === 'driver' ? driverId : null, driver: role === 'driver' ? { id: driverId, name: driver.name, license: driver.license, status: driver.status } : null }));
const pageResult = data => ({ data, meta: { page: 1, limit: 100, total: data.length, totalPages: 1 } });
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    for (const width of [1440, 390]) {
      driver.profilePhoto = photo;
      users.find(user => user.role === 'driver').profilePhoto = photo;
      const page = await browser.newPage({ viewport: { width, height: 1000 } });
      const errors = [], writes = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(user => {
        localStorage.setItem('divoc_user', JSON.stringify(user));
        localStorage.setItem('divoc_token', 'test-fixture');
      }, users[0]);
      await page.route('**/socket.io/**', route => route.abort());
      await page.routeWebSocket('**/*', ws => ws.close());
      await page.route('**/api/**', route => {
        const request = route.request(), pathname = new URL(request.url()).pathname;
        if (pathname.startsWith('/api/internal-users/') && request.method() === 'PATCH') {
          const payload = request.postDataJSON(); writes.push(payload);
          const user = users.find(item => pathname.endsWith(item.id));
          Object.assign(user, payload);
          if (user.role === 'driver') driver.profilePhoto = user.profilePhoto;
          return route.fulfill({ json: { user } });
        }
        if (pathname === '/api/internal-users') return route.fulfill({ json: pageResult(users) });
        if (pathname === '/api/drivers') return route.fulfill({ json: pageResult([driver]) });
        if (pathname === `/api/drivers/${driverId}`) return route.fulfill({ json: { driver } });
        return route.fulfill({ json: { data: [], meta: { total: 0 }, unreadCount: 0 } });
      });
      await page.goto(`${base}/choferes`);
      await page.getByRole('button', { name: 'Talento', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: 'Talento', exact: true });
      await dialog.getByRole('button', { name: 'Editar cuenta de Equipo ops' }).click();
      await dialog.locator('input[type=file]').setInputFiles({ name: 'perfil.png', mimeType: 'image/png', buffer: Buffer.from(photo.split(',')[1], 'base64') });
      await dialog.getByRole('button', { name: 'Guardar cambios' }).click();
      await dialog.getByRole('status').filter({ hasText: 'Cuenta actualizada' }).waitFor();
      assert.match(writes.at(-1).profilePhoto, /^data:image\/jpeg;base64,/);
      assert.equal('role' in writes.at(-1), false, 'photo edit must not revoke sessions by resending role');
      assert.equal(await dialog.evaluate(el => el.scrollWidth > el.clientWidth), false);
      await page.screenshot({ path: path.join(output, `${production ? 'production' : 'local'}-${width}.png`), fullPage: true });
      await dialog.getByRole('button', { name: 'Editar cuenta de Conductor Prueba' }).click();
      if (driver.profilePhoto) {
        await dialog.getByRole('button', { name: 'Quitar', exact: true }).click();
        await dialog.getByRole('button', { name: 'Guardar cambios' }).click();
        await dialog.getByRole('status').filter({ hasText: 'Cuenta actualizada' }).waitFor();
        assert.equal(writes.at(-1).profilePhoto, null);
      }
      await dialog.getByRole('button', { name: 'Cerrar Talento' }).click();
      await page.locator('tbody tr').filter({ hasText: 'Conductor Prueba' }).locator('td').first().click();
      const driverDialog = page.getByRole('dialog');
      await driverDialog.getByText('Se administra desde Talento, en la cuenta vinculada a este chofer.').waitFor();
      assert.equal(await driverDialog.locator('input[type=file]').count(), 0);
      assert.deepEqual(errors, []);
      console.log(JSON.stringify({ width, uploadAndSave: true, removal: true, driverReadOnly: true, browserErrors: errors.length }));
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
