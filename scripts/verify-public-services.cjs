// Exercise the compiled public frontend. All API calls are mocked; no request is sent to DIVOC.
// Run with PLAYWRIGHT_MODULE set to the installed Playwright module when it is not in node_modules.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const output = path.join(root, '.logs/public-services');
const services = ['airport', 'cross-border', 'corporate', 'groups'];
const locales = ['es-MX', 'en-US', 'fr-FR', 'de-DE', 'zh-TW', 'zh-CN'];
const vehicle = { id: 'b2148c18-dcca-4d94-adc9-506bedcb3e54', category: 'suv', brand: 'Unidad', model: 'Demo', year: 2026, color: 'Negro', capacity: 6, photoUrl: null };
const vehicleNote = 'Unidad de preferencia: Unidad Demo · 2026 · Negro';
const serviceNote = 'Servicio solicitado: Traslados Ciudad Juárez–El Paso';

async function openPage(browser, locale, width) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, locale, reducedMotion: 'reduce' });
  const errors = [], requests = [];
  let mode = 'success', release;
  page.on('pageerror', error => errors.push(error.message));
  await page.route('https://cdivoc.test/**', async route => {
    const p = new URL(route.request().url()).pathname;
    if (p === '/api/public/fleet') return route.fulfill({ json: { vehicles: [vehicle] } });
    if (p === '/api/public/reservation-requests') {
      assert.equal(route.request().method(), 'POST');
      requests.push(route.request().postDataJSON());
      if (mode === 'fail') return route.fulfill({ status: 503, json: { error: 'Simulated error' } });
      if (mode === 'hold') await new Promise(resolve => { release = resolve; });
      return route.fulfill({ json: { request: { folio: 'SOL-DEMO-001' } } });
    }
    if (p.startsWith('/api/')) return route.fulfill({ json: { suggestions: [] } });
    const file = p === '/' ? '/index.html' : p;
    return route.fulfill({ path: path.join(root, 'apps/cdivoc-web/dist', file), contentType: {
      '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
    }[path.extname(file)] });
  });
  await page.goto('https://cdivoc.test/');
  await page.evaluate(() => document.fonts.ready);
  return { page, errors, requests, setMode: value => { mode = value; }, release: () => release() };
}

(async () => {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const checks = [];
  try {
    for (const locale of locales) {
      const { page, errors } = await openPage(browser, locale, 1440);
      for (const width of [320, 390, 768, 1024, 1280, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) { console.log(await page.evaluate(() => [...document.querySelectorAll('body *')].filter(el => {const r = el.getBoundingClientRect();return r.right > innerWidth && r.width > 0}).slice(-20).map(el => ({tag:el.tagName,cls:el.className,text:el.textContent.slice(0,80),width:el.getBoundingClientRect().width})))); await page.screenshot({path: path.join(output, 'overflow.png')}); throw Error(`${locale}/${width}: overflow`); }
        assert.equal(await page.locator('#servicios article').count(), 4);
        checks.push({ locale, width });
        if (locale === 'es-MX' && [390, 1440].includes(width)) {
          await page.locator('#servicios').screenshot({ path: path.join(output, `services-${width}.png`), style: 'body > #root > header { visibility: hidden; }' });
        }
      }
      for (const [index, id] of services.entries()) {
        const title = await page.locator('#servicios h3').nth(index).textContent();
        await page.locator('#servicios a').nth(index).click();
        assert.equal(new URL(page.url()).hash, '#reservar');
        assert.equal(await page.locator('#reserva-servicio').inputValue(), id);
        assert.equal(await page.locator('#reserva-servicio option:checked').textContent(), title);
        assert.ok((await page.locator('#reservation-live-summary').textContent()).includes(title));
      }
      assert.deepEqual(errors, []);
      await page.close();
    }

    for (const width of [390, 1440]) {
      const session = await openPage(browser, 'es-MX', width);
      const { page, requests, errors } = session;
      await page.locator('#reserva-origen').fill('Hotel de prueba');
      await page.locator('#reserva-destino').fill('Aeropuerto de prueba');
      await page.locator('#reserva-fecha').fill(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
      await page.locator('#reserva-hora').fill('12:30');
      await page.locator('#reservar summary').click();
      await page.locator('#reserva-notas').fill('N'.repeat(1000));
      await page.locator('#servicios a').nth(1).click();
      assert.equal(await page.locator('#reserva-origen').inputValue(), 'Hotel de prueba');
      assert.equal((await page.locator('#reserva-notas').inputValue()).length, 1000, 'Do not silently truncate notes');
      assert.ok(await page.locator('#reservation-border-help').isVisible());
      await page.getByRole('button', { name: 'Continuar a contacto' }).click();
      assert.equal(await page.locator('#reserva-notas').getAttribute('aria-invalid'), 'true');
      await page.locator('#reserva-notas').fill('Conservar instrucciones de recogida.');
      await page.locator('#flotilla .divoc-fleet__details a').click();
      assert.equal(await page.locator('#reserva-servicio').inputValue(), 'cross-border');
      assert.ok((await page.locator('#reservation-live-summary').textContent()).includes('Unidad Demo'));
      const limit = Number(await page.locator('#reserva-notas').getAttribute('maxlength'));
      assert.equal(limit, 1000 - serviceNote.length - vehicleNote.length - 2);
      await page.locator('#reserva-notas').fill('N'.repeat(limit));
      await page.getByRole('button', { name: 'Continuar a contacto' }).click();
      await page.locator('#reserva-nombre').fill('Pasajero de prueba');
      await page.locator('#reserva-telefono').fill('+52 656 555 0100');
      await page.locator('#reserva-email').fill('review@example.invalid');
      await page.getByRole('button', { name: 'Revisar solicitud' }).click();
      assert.ok((await page.locator('#reservation-live-summary').textContent()).includes('Traslados Ciudad Juárez–El Paso'));
      await page.getByRole('button', { name: 'Editar traslado', exact: true }).click();
      assert.equal(await page.locator('#reserva-servicio').inputValue(), 'cross-border');
      if (width < 1280) await page.locator('header button[aria-controls="menu-movil"]').click();
      await page.locator('header select:visible').selectOption('en-US');
      assert.equal(await page.locator('#reserva-servicio').inputValue(), 'cross-border');
      assert.equal(await page.locator('#reserva-origen').inputValue(), 'Hotel de prueba');
      await page.locator('header select:visible').selectOption('es-MX');
      if (width < 1280) await page.locator('header button[aria-controls="menu-movil"]').click();
      await page.getByRole('button', { name: 'Continuar a contacto' }).click();
      assert.equal(await page.locator('#reserva-email').inputValue(), 'review@example.invalid');
      await page.getByRole('button', { name: 'Revisar solicitud' }).click();
      session.setMode('fail');
      await page.getByRole('button', { name: 'Enviar solicitud', exact: true }).click();
      await page.getByRole('alert').filter({ hasText: 'No pudimos enviar' }).waitFor();
      assert.equal(requests.length, 1);
      assert.equal(requests[0].notes, serviceNote + '\n' + vehicleNote + '\n' + 'N'.repeat(limit));
      assert.equal(requests[0].notes.length, 1000);
      session.setMode('hold');
      await page.getByRole('button', { name: 'Enviar solicitud', exact: true }).click();
      await page.waitForFunction(() => document.querySelectorAll('#servicios a[aria-disabled="true"]').length === 4);
      await page.locator('#servicios a').first().evaluate(el => el.click());
      session.release();
      await page.getByRole('heading', { name: 'Gracias. Ya tenemos los detalles.' }).waitFor();
      assert.equal(requests.length, 2);
      assert.equal(requests[1].submissionId, requests[0].submissionId, 'Retry preserves idempotency key');
      assert.ok((await page.locator('#reservar aside').textContent()).includes('Traslados Ciudad Juárez–El Paso'), 'Receipt uses submitted snapshot');
      assert.ok((await page.locator('#reservar aside').textContent()).includes('Unidad Demo'));
      await page.locator('#reservar').screenshot({ path: path.join(output, `receipt-${width}.png`) });
      await page.locator('#servicios a').nth(2).click();
      assert.equal(await page.locator('#reserva-servicio').inputValue(), 'corporate');
      assert.equal(await page.locator('#reserva-origen').inputValue(), '');
      await page.locator('#reserva-servicio').selectOption('groups');
      assert.ok(await page.locator('#reservation-group-help a[href="tel:+526566114296"]').isVisible());
      await page.locator('#reserva-servicio').selectOption('');
      assert.equal(await page.locator('#reservation-group-help').count(), 0);
      assert.equal(await page.locator('#reserva-notas').getAttribute('maxlength'), '1000');
      assert.deepEqual(errors, []);
      await page.close();
    }
    fs.writeFileSync(path.join(output, 'verification.json'), JSON.stringify({ layouts: checks, languagesWithSelection: locales, requestFlows: [390, 1440], api: 'mocked' }, null, 2));
    console.log('PASS: 36 layouts, four service selections in six languages, desktop/mobile request, retry, notes limit, vehicle preference and receipt.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });

