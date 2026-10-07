// Browser checks use synthetic API responses; never creates business records.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const manualPath = path.resolve(__dirname, '../apps/divoc-ops/public/manuales/solicitudes-cotizaciones-y-reservaciones.v1.html');
const html = fs.readFileSync(manualPath, 'utf8');
const live = process.env.VERIFY_LIVE === '1';
const output = path.resolve(__dirname, `../.logs/infographic-${live ? 'live' : 'preview'}`);
fs.mkdirSync(output, { recursive: true });
(async () => {
 const browser = await chromium.launch({ channel: 'chrome', headless: true });
 const results = [];
 try {
  for (const role of ['admin', 'ops', 'coordinador']) for (const width of [1440, 390]) {
   const page = await browser.newPage({ viewport: { width, height: 1050 } });
   const errors = []; page.on('pageerror', e => errors.push(e.message));
   await page.addInitScript(role => {
    localStorage.setItem('divoc_token', 'qa-only');
    localStorage.setItem('divoc_user', JSON.stringify({ id: 'qa', name: 'Usuario de prueba', email: 'qa@example.test', role }));
   }, role);
   await page.route('**/socket.io/**', route => route.abort());
   await page.route('**/api/**', route => {
    const pathname = new URL(route.request().url()).pathname;
    let json = { data: [], meta: { total: 0, page: 1, totalPages: 1, openCount: 0, reservationRequestOpenCount: 0 } };
    if (pathname === '/api/dashboard/today') json = { afterHoursTrips: [], morningTrips: [], afternoonTrips: [], kpis: {}, alerts: { auto: [], manual: [] } };
    if (pathname === '/api/dashboard/operations-gantt') return route.fulfill({ status: 503, json: { error: 'QA outside scope' } });
    if (pathname === '/api/invoice-accounts/clients') json = { clients: [] };
    if (pathname === '/api/invoice-accounts') json = { data: [], total: 0, page: 1, limit: 20, summary: [], viewCounts: { all: 0, operation: 0, closing: 0, collection: 0, reconciliation: 0 } };
    return route.fulfill({ json });
   });
   if (!live) await page.route('**/manuales/solicitudes-cotizaciones-y-reservaciones.v1.html', route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: html }));
   await page.goto('https://ops.cdivoc.com/reservaciones');
   await page.getByRole('button', { name: 'Centro de Aprendizaje', exact: true }).click();
   await page.getByRole('button', { name: 'Leer manual: Solicitudes, cotizaciones y reservaciones' }).click();
   const frame = page.frameLocator('iframe[title="Manual: Solicitudes, cotizaciones y reservaciones"]');
   await frame.locator('#mapa-del-proceso').waitFor();
   assert.equal(await frame.locator('.journey-card').count(), 7);
   assert.equal(await frame.locator('.journey-mini').count(), 7);
   assert.equal(await frame.locator('.journey-sign').count(), 3);
   assert.deepEqual(await frame.locator('.journey-step').allTextContents(), ['1', '2', '3', '4', '5', '6', '7']);
   assert.equal(await frame.locator('.journey-card-top svg').evaluateAll(icons => icons.every(icon => icon.getBoundingClientRect().width >= 60)), true);
   assert.equal(await frame.locator('#mapa-del-proceso').evaluate(el => el.previousElementSibling.className === 'intro' && el.nextElementSibling.id === 'paso-1'), true);
   assert(!/Mariana|Valencia|Isaac/.test(await frame.locator('#mapa-del-proceso').innerText()));
   assert.equal(await frame.locator('html').evaluate(el => el.scrollWidth > el.clientWidth), false);
   assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
   assert.equal(await frame.locator('.zoom img').count(), 7);
   await frame.locator('nav a[href="#mapa-del-proceso"]').click();
   await page.waitForTimeout(1200);
   if (role === 'ops') await page.screenshot({ path: path.join(output, `modal-${width}.png`) });
   await frame.locator('.journey-card a[href="#paso-5"]').click();
   await page.waitForTimeout(1800); // Let the manual's native smooth anchor scroll settle.
   assert.equal(await frame.locator('#paso-5').evaluate(el => location.hash === '#paso-5' && Math.abs(el.getBoundingClientRect().top) < 100), true);
   await page.keyboard.press('Escape');
   await page.getByRole('dialog', { name: 'Centro de Aprendizaje', exact: true }).waitFor({ state: 'hidden' });
   assert.deepEqual(errors, []);
   results.push({ role, width, passed: true }); await page.close();
  }
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
  await page.goto(live ? 'https://ops.cdivoc.com/manuales/solicitudes-cotizaciones-y-reservaciones.v1.html' : pathToFileURL(manualPath).href);
  assert.equal(await page.locator('.hero').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(11, 27, 43)');
  assert.equal(await page.locator('h1').evaluate(el => getComputedStyle(el).fontSize), '24px');
  assert.equal(await page.locator('#print').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(201, 169, 97)');
  await page.screenshot({ path: path.join(output, 'manual-desktop.png') });
  await page.locator('#mapa-del-proceso').screenshot({ path: path.join(output, 'infographic-desktop.png') });
  await page.locator('.zoom').first().click();
  await page.locator('dialog[open]').waitFor();
  assert.equal(await page.locator('.dialog-image').evaluate(el => el.complete && el.naturalWidth > 0), true);
  await page.keyboard.press('Escape');
  await page.locator('dialog[open]').waitFor({ state: 'hidden' });
  await page.setViewportSize({ width: 390, height: 1000 });
  await page.reload();
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, 0); });
  await page.waitForFunction(() => scrollY === 0);
  await page.screenshot({ path: path.join(output, 'manual-mobile.png') });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await page.locator('#mapa-del-proceso').screenshot({ path: path.join(output, 'infographic-mobile.png') });
  await page.evaluate(async () => { for (const img of document.querySelectorAll('.zoom img')) { img.loading = 'eager'; await img.decode(); } });
  await page.emulateMedia({ media: 'print' });
  assert.equal(await page.locator('.journey-card').evaluateAll(cards => cards.every(card => getComputedStyle(card).display !== 'none')), true);
  await page.pdf({ path: path.join(output, 'manual-divoc.pdf'), preferCSSPageSize: true, printBackground: true });
  await page.close();
  fs.writeFileSync(path.join(output, 'verification.json'), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results));
 } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
