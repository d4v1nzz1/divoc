// Build @divoc/passenger. All trip data/changes are intercepted, including --production.
// --real-google uses the public Maps config and real tiles for visual review.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const production = process.argv.includes('--production');
const origin = 'https://pasajero.cdivoc.com';
const token = 'a'.repeat(64);
const blank = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');
const portrait = process.env.DRIVER_PHOTO_FILE ? fs.readFileSync(process.env.DRIVER_PHOTO_FILE) : blank;
const car = process.env.VEHICLE_PHOTO_FILE ? fs.readFileSync(process.env.VEHICLE_PHOTO_FILE) : blank;
const trip = {
  folio: 'RSV-202609-000001', passengerName: 'Saravana', status: 'in_progress', scheduledAt: '2026-09-19T17:00:00Z',
  passengers: 1, luggage: 0, notes: null, cancellationReason: null,
  pickup: 'Chihuahua, Juárez, San Jerónimo, San Gerónimo, FOXCONN A5', pickupLat: 31.693, pickupLng: -106.421,
  dropoff: 'Aeropuerto Internacional de Ciudad Juárez, Km. 18.5, Aeropuerto, Juárez, Chih.', dropoffLat: 31.636, dropoffLng: -106.429,
  driver: { name: 'Franco Emmanuel Fortes Saucedo', profilePhoto: 'data:image/jpeg;base64,' + portrait.toString('base64'), phone: '+1 (650) 555-0123' },
  vehicle: { brand: 'Nissan', model: 'Sentra', color: 'Gris', plate: 'DEMO-001', capacity: 3, photoUrl: `/api/public/passenger/${token}/vehicle-photo?v=demo` },
};

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const output = path.join(root, '.logs/passenger-design', String(Date.now()));
  fs.mkdirSync(output, { recursive: true });
  const errors = [];
  const realConfig = process.argv.includes('--real-google') ? await (await fetch('https://www.cdivoc.com/api/public/maps/config')).json() : null;
  try {
    async function setup(value = trip, locale = 'es-MX', width = 390) {
      const page = await browser.newPage({ viewport: { width, height: 900 }, locale });
      page.setDefaultTimeout(10000);
      page.setDefaultNavigationTimeout(30000);
      page.on('pageerror', error => errors.push(error.message));
      await page.addInitScript(locale => localStorage.setItem('divoc.locale', locale), locale);
      let submissions = 0;
      await page.route(`${origin}/**`, async request => {
        const pathname = new URL(request.request().url()).pathname;
        if (pathname.endsWith('/maps/config')) return request.fulfill({ json: realConfig || { available: false, browserKey: '', mapId: '' } });
        if (pathname.endsWith('/vehicle-photo')) return request.fulfill({ body: car, contentType: 'image/webp' });
        if (pathname.endsWith('/route')) return request.fulfill({ json: { path: [{ lat: value.pickupLat, lng: value.pickupLng }, { lat: 31.672, lng: -106.426 }, { lat: value.dropoffLat, lng: value.dropoffLng }], distanceMeters: 13300, durationSeconds: 1740, driverLocation: null, trail: [] } });
        if (pathname.endsWith('/change-request')) {
          submissions++;
          assert.equal(request.request().method(), 'POST');
          assert.equal(request.request().postDataJSON().message, 'Necesito cambiar la entrada de recogida.');
          return request.fulfill(submissions === 1 ? { status: 503, json: { error: 'Error de prueba. Reintente.' } } : { json: { ok: true, requestId: 'synthetic' } });
        }
        if (pathname === `/api/public/passenger/${token}`) return request.fulfill({ json: value });
        if (pathname.startsWith('/api/') || pathname.startsWith('/socket.io/')) return request.abort();
        if (production) return request.continue();
        const file = pathname.startsWith('/viaje/') ? 'index.html' : pathname.slice(1);
        const local = path.join(root, 'apps/divoc-passenger/dist', file);
        if (!fs.existsSync(local)) return request.fulfill({ status: 404, body: '' });
        return request.fulfill({ path: local, contentType: file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.svg') ? 'image/svg+xml' : 'text/html' });
      });
      await page.goto(`${origin}/viaje/${token}`);
      await page.locator('.service-details summary').waitFor();
      await page.locator('.journey-timeline').waitFor();
      return { page, submissions: () => submissions };
    }
    const main = await setup();
    const page = main.page;
    const call = page.getByRole('link', { name: 'Contactar conductor', exact: true });
    assert.equal(await call.getAttribute('href'), 'tel:+16505550123');
    await page.locator('.vehicle-visual img').scrollIntoViewIfNeeded();
    await page.locator('.vehicle-visual img').evaluate(img => img.decode());
    await page.locator('.driver-portrait img').evaluate(img => img.decode());
    if (realConfig) {
      await page.locator('.route-fit:not(:disabled)').waitFor({ timeout: 35000 });
      await page.locator('.map-guide summary').click();
      await page.getByText('La línea dorada muestra la ruta vial estimada entre el origen y el destino.', { exact: true }).waitFor();
      await page.locator('.map-guide summary').click();
    }
    const details = page.locator('.service-details');
    assert.equal(await details.getAttribute('open'), '');
    await details.locator('summary').focus();
    await page.keyboard.press('Enter');
    assert.equal(await details.getAttribute('open'), null);
    await page.keyboard.press('Enter');
    assert.equal(await details.getAttribute('open'), '');
    await page.getByRole('heading', { level: 1 }).click();
    for (const width of [320, 390, 430, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `Page must fit ${width}px`);
      if ([390, 768, 1440].includes(width)) {
        await page.evaluate(() => scrollTo(0, 0));
        await page.screenshot({ path: path.join(output, `portal-${width}.png`), fullPage: true });
      }
    }
    await page.getByRole('button', { name: 'Solicitar modificación', exact: true }).click();
    const message = page.getByLabel('Descripción del cambio');
    await message.fill('Corto');
    await page.getByRole('button', { name: 'Enviar solicitud', exact: true }).click();
    await page.getByRole('alert').filter({ hasText: 'al menos 10 caracteres' }).waitFor();
    assert.equal(main.submissions(), 0);
    await message.fill('Necesito cambiar la entrada de recogida.');
    await page.getByRole('button', { name: 'Enviar solicitud', exact: true }).click();
    await page.getByRole('alert').filter({ hasText: 'Error de prueba' }).waitFor();
    assert.equal(await message.inputValue(), 'Necesito cambiar la entrada de recogida.');
    await page.getByRole('button', { name: 'Enviar solicitud', exact: true }).click();
    await page.getByText('Solicitud enviada', { exact: true }).waitFor();
    assert.equal(main.submissions(), 2);
    assert.equal(await call.count(), 1, 'Contact remains available after a request');
    await page.close();

    for (const status of ['pending', 'confirmed', 'assigned', 'in_progress', 'completed', 'cancelled', 'no_show', 'merged']) {
      const { page } = await setup({ ...trip, status, driver: { ...trip.driver, phone: null }, cancellationReason: status === 'cancelled' ? 'Motivo visible incluso al cerrar los detalles' : null });
      assert.equal(await page.locator('.journey-stage').count(), ['in_progress', 'completed'].includes(status) ? 1 : 0);
      assert.equal(await page.locator('.driver-identity').count(), ['assigned', 'in_progress'].includes(status) ? 1 : 0);
      assert.equal(await page.getByRole('button', { name: 'Solicitar modificación', exact: true }).count(), ['confirmed', 'assigned', 'in_progress'].includes(status) ? 1 : 0);
      if (['assigned', 'in_progress'].includes(status)) await page.getByText('Teléfono no disponible', { exact: true }).waitFor();
      if (status === 'cancelled') {
        await page.locator('.service-details summary').click();
        await page.getByText('Motivo visible incluso al cerrar los detalles', { exact: true }).waitFor();
      }
      await page.close();
    }
    for (const locale of ['es-MX', 'en-US', 'fr-FR', 'de-DE', 'zh-TW', 'zh-CN']) {
      const { page } = await setup({ ...trip, passengerName: 'NombreMuyLargoParaProbarSinEspacios', driver: { ...trip.driver, name: 'Conductor de prueba con nombre y apellidos muy extensos' } }, locale, 320);
      await page.locator('.vehicle-visual img').scrollIntoViewIfNeeded();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${locale} long content at 320px`);
      await page.close();
    }
    assert.deepEqual(errors, []);
    console.log('PASS: responsive composition, six locales, eight statuses, contact availability, details keyboard toggle, request validation/error/retry/success.');
    console.log(`Visual evidence: ${output}`);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
