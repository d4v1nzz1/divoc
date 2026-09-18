// Build @divoc/ops and @divoc/passenger. Requires Playwright/PLAYWRIGHT_MODULE and Chrome.
// --production uses deployed assets. Every API request is intercepted; no real records change.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const production = process.argv.includes('--production');
const photoFile = process.env.DRIVER_PHOTO_FILE;
const image = photoFile ? fs.readFileSync(photoFile) : Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');
let driver = {
  id: '10000000-0000-4000-8000-000000000001', name: 'Franco Emmanuel Fortes Saucedo',
  phone: null, email: null, license: 'TEST-001', licenseExpiry: null, status: 'available', modality: 'commission',
  commissionPct: null, baseSalary: null, rating: null, documents: null, notes: null, createdAt: new Date().toISOString(), profilePhoto: null,
};
const vehiclePhotoUrl = `/api/public/passenger/${'a'.repeat(64)}/vehicle-photo?v=cover-1`;
const vehicleImage = process.env.VEHICLE_PHOTO_FILE ? fs.readFileSync(process.env.VEHICLE_PHOTO_FILE) : image;
const vehicle = { brand: 'Nissan', model: 'Sentra', color: 'Gris', plate: 'TEST-001', capacity: 3, photoUrl: vehiclePhotoUrl };
const trip = {
  folio: 'RSV-DEMO-000001', passengerName: 'Pasajero de prueba', status: 'in_progress', scheduledAt: '2026-09-18T17:00:00Z',
  passengers: 1, luggage: 0, notes: null, cancellationReason: null,
  pickup: 'Parque Central, Ciudad Juárez', pickupLat: 31.691, pickupLng: -106.422,
  dropoff: 'Aeropuerto Internacional de Ciudad Juárez', dropoffLat: 31.636, dropoffLng: -106.429,
};

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const output = path.join(root, '.logs/passenger-team', String(Date.now()));
  fs.mkdirSync(output, { recursive: true });
  const errors = [];
  const saves = [];
  try {
    async function setup(app, apiHandler, locale = 'es-MX') {
      const page = await browser.newPage({ viewport: { width: 1280, height: 1000 }, locale });
      page.setDefaultTimeout(8000);
      page.setDefaultNavigationTimeout(30000);
      page.on('pageerror', error => errors.push(error.message));
      await page.addInitScript(locale => {
        localStorage.setItem('divoc.locale', locale);
        localStorage.setItem('divoc_user', JSON.stringify({ id: 'synthetic', role: 'ops', name: 'Test Operator', email: 'test@example.invalid' }));
        localStorage.setItem('divoc_token', 'synthetic');
      }, locale);
      await page.route('**/socket.io/**', route => route.abort());
      await page.route('**/api/**', apiHandler);
      if (!production) await page.route(`https://${app === 'ops' ? 'ops' : 'pasajero'}.cdivoc.com/**`, request => {
        const pathname = new URL(request.request().url()).pathname;
        if (pathname.startsWith('/api/') || pathname.startsWith('/socket.io/')) return request.fallback();
        let file = path.join(root, `apps/divoc-${app === 'ops' ? 'ops' : 'passenger'}/dist`, pathname);
        if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(root, `apps/divoc-${app === 'ops' ? 'ops' : 'passenger'}/dist/index.html`);
        return request.fulfill({ path: file, contentType: file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.svg') ? 'image/svg+xml' : 'text/html' });
      });
      return page;
    }
    const ops = await setup('ops', async request => {
      const url = new URL(request.request().url()).pathname;
      if (url === `/api/drivers/${driver.id}`) {
        if (request.request().method() === 'PATCH') {
          const payload = request.request().postDataJSON();
          saves.push(payload);
          driver = { ...driver, ...payload };
        }
        return request.fulfill({ json: { driver } });
      }
      if (url === '/api/drivers') return request.fulfill({ json: { data: [driver], meta: { total: 1, totalPages: 1 } } });
      return request.fulfill({ json: { data: [], meta: { total: 0, openCount: 0, reservationRequestOpenCount: 0 } } });
    });
    await ops.goto('https://ops.cdivoc.com/choferes');
    await ops.getByRole('img', { name: `${driver.name}: sin foto de perfil`, exact: true }).waitFor();
    await ops.getByText(driver.name, { exact: true }).click();
    let modal = ops.getByRole('dialog');
    await modal.locator('input[type=file]').setInputFiles({ name: 'invalid.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg/>') });
    await modal.getByRole('alert').waitFor();
    await modal.locator('input[type=file]').setInputFiles({ name: photoFile ? 'portrait.jpg' : 'portrait.png', mimeType: photoFile ? 'image/jpeg' : 'image/png', buffer: image });
    const preview = modal.getByAltText('Vista previa del conductor');
    await preview.waitFor();
    await preview.evaluate(img => img.decode());
    await modal.getByRole('button', { name: 'Guardar cambios' }).click();
    await modal.waitFor({ state: 'hidden' });
    assert(driver.profilePhoto?.startsWith('data:image/jpeg;base64,'));
    assert(driver.profilePhoto.length < 700000);
    const avatar = ops.getByAltText(`Foto de ${driver.name}`, { exact: true });
    await avatar.waitFor();
    await avatar.evaluate(img => img.decode());
    assert.equal(await avatar.getAttribute('src'), driver.profilePhoto);
    await ops.screenshot({ path: path.join(output, 'ops-driver-photo.png'), fullPage: true });

    for (const locale of ['es-MX', 'en-US', 'fr-FR', 'de-DE', 'zh-TW', 'zh-CN']) {
      const passenger = await setup('passenger', request => {
        const pathname = new URL(request.request().url()).pathname;
        if (pathname.endsWith('/vehicle-photo')) return request.fulfill({ body: vehicleImage, contentType: 'image/jpeg' });
        if (pathname.endsWith('/maps/config')) return request.fulfill({ json: { available: false, browserKey: '', mapId: '' } });
        if (pathname.endsWith('/route')) return request.fulfill({ status: 503, json: {} });
        return request.fulfill({ json: { ...trip, driver: { name: driver.name, profilePhoto: driver.profilePhoto }, vehicle } });
      }, locale);
      await passenger.goto(`https://pasajero.cdivoc.com/viaje/${'a'.repeat(64)}`);
      const card = passenger.locator('.workspace-driver');
      await card.locator('img').first().waitFor();
      await card.locator('img').first().evaluate(img => img.decode());
      const unitPhoto = card.getByAltText('Nissan Sentra · TEST-001', { exact: true });
      await unitPhoto.scrollIntoViewIfNeeded();
      await unitPhoto.evaluate(img => img.decode());
      assert.equal(await unitPhoto.getAttribute('src'), vehiclePhotoUrl);
      await card.getByText('Nissan Sentra', { exact: true }).waitFor();
      await card.getByText('TEST-001', { exact: true }).waitFor();
      for (const width of [320, 390, 768, 1440]) {
        await passenger.setViewportSize({ width, height: 1000 });
        assert.equal(await passenger.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${locale} at ${width}px must fit`);
        if (locale === 'es-MX' && width === 390) await card.screenshot({ path: path.join(output, 'team-mobile.png') });
      }
      await passenger.close();
    }

    for (const photoUrl of [null, vehiclePhotoUrl]) {
      const fallback = await setup('passenger', request => {
        const pathname = new URL(request.request().url()).pathname;
        if (pathname.endsWith('/vehicle-photo')) return request.fulfill({ status: 404, json: {} });
        if (pathname.endsWith('/maps/config')) return request.fulfill({ json: { available: false, browserKey: '', mapId: '' } });
        if (pathname.endsWith('/route')) return request.fulfill({ status: 503, json: {} });
        return request.fulfill({ json: { ...trip, driver: { name: driver.name, profilePhoto: driver.profilePhoto }, vehicle: { ...vehicle, photoUrl } } });
      });
      await fallback.goto(`https://pasajero.cdivoc.com/viaje/${'a'.repeat(64)}`);
      const card = fallback.locator('.workspace-driver');
      await card.getByText('Nissan Sentra', { exact: true }).scrollIntoViewIfNeeded();
      await card.getByText('TEST-001', { exact: true }).waitFor();
      await card.getByAltText('Nissan Sentra · TEST-001', { exact: true }).waitFor({ state: 'detached' });
      await fallback.close();
    }

    await ops.getByText(driver.name, { exact: true }).click();
    modal = ops.getByRole('dialog');
    await modal.getByAltText('Vista previa del conductor').waitFor();
    await modal.getByRole('button', { name: 'Quitar', exact: true }).click();
    await modal.getByRole('button', { name: 'Guardar cambios' }).click();
    await modal.waitFor({ state: 'hidden' });
    assert.equal(driver.profilePhoto, null);
    assert.equal(saves.length, 2);
    await ops.getByRole('img', { name: `${driver.name}: sin foto de perfil`, exact: true }).waitFor();
    assert.equal(await avatar.count(), 0);
    driver.profilePhoto = 'data:image/jpeg;base64,AAAA';
    await ops.reload();
    await ops.getByRole('img', { name: `${driver.name}: sin foto de perfil`, exact: true }).waitFor();
    assert.equal(await avatar.count(), 0);
    driver.profilePhoto = 'data:image/png;base64,' + Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64').toString('base64');
    await ops.getByText(driver.name, { exact: true }).click();
    modal = ops.getByRole('dialog');
    await modal.getByRole('button', { name: 'Guardar cambios' }).click();
    await modal.waitFor({ state: 'hidden' });
    await avatar.waitFor();
    await avatar.evaluate(img => img.decode());

    for (const profilePhoto of [null, 'data:image/jpeg;base64,AAAA']) {
      const fallback = await setup('passenger', request => {
        const pathname = new URL(request.request().url()).pathname;
        if (pathname.endsWith('/maps/config')) return request.fulfill({ json: { available: false, browserKey: '', mapId: '' } });
        if (pathname.endsWith('/route')) return request.fulfill({ status: 503, json: {} });
        return request.fulfill({ json: { ...trip, driver: { name: driver.name, profilePhoto }, vehicle: null } });
      });
      await fallback.goto(`https://pasajero.cdivoc.com/viaje/${'b'.repeat(64)}`);
      await fallback.getByText('Foto por actualizar', { exact: true }).waitFor();
      await fallback.getByText('Su unidad está pendiente de asignación.', { exact: true }).waitFor();
      assert.equal(await fallback.locator('.workspace-driver img').count(), 0);
      await fallback.close();
    }
    assert.deepEqual(errors, []);
    console.log('PASS: OPS upload/save/remove and list avatars, passenger driver and fleet photos, six languages, 320–1440px, missing/broken photos, and pending vehicle.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
