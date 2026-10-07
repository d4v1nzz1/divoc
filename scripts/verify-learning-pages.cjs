// Read-only browser fixtures. No real business records or credentials are used.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const base = process.env.LEARNING_BASE || 'http://localhost:4173';
const root = path.resolve(__dirname, '..');
const output = path.join(root, '.logs', !base.includes('ops.cdivoc.com') ? 'learning-pages-preview' : 'learning-pages-live');
fs.mkdirSync(output, { recursive: true });
const home = '/centro-de-aprendizaje', slug = 'solicitudes-cotizaciones-y-reservaciones';
(async () => {
 const browser = await chromium.launch({ channel: 'chrome', headless: true });
 const results = [];
 try {
  for (const role of ['admin', 'ops', 'coordinador']) for (const width of [1440, 390]) {
   const page = await browser.newPage({ viewport: { width, height: 1000 } });
   const errors = [], privateRequests = [];
   page.on('pageerror', e => errors.push(e.message));
   await page.addInitScript(role => {
    localStorage.setItem('divoc_token', 'qa-only');
    localStorage.setItem('divoc_user', JSON.stringify({ id: 'qa', name: 'Usuario de prueba', email: 'qa@example.test', role }));
   }, role);
   await page.route('**/socket.io/**', route => route.abort());
   await page.route('**/api/**', route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname.startsWith('/api/learning/manuals/')) {
     privateRequests.push(pathname);
     if (role !== 'admin') return route.fulfill({ status: 403, json: { error: 'Forbidden' } });
     assert.equal(route.request().headers().authorization, 'Bearer qa-only');
     return route.fulfill({ contentType: 'text/html', body: fs.readFileSync(path.join(root, 'apps/divoc-api/private/manuals', path.basename(pathname)), 'utf8') });
    }
    let json = { data: [], meta: { total: 0, page: 1, totalPages: 1, openCount: 0, reservationRequestOpenCount: 0 } };
    if (pathname === '/api/auth/me') json = { user: { id: 'qa', role, name: 'Usuario de prueba' } };
    if (pathname === '/api/dashboard/today') json = { afterHoursTrips: [], morningTrips: [], afternoonTrips: [], kpis: {}, alerts: { auto: [], manual: [] } };
    if (pathname === '/api/dashboard/operations-gantt') return route.fulfill({ status: 503, json: { error: 'QA outside scope' } });
    if (pathname === '/api/invoice-accounts/clients') json = { clients: [] };
    if (pathname === '/api/invoice-accounts') json = { data: [], total: 0, summary: [], viewCounts: {} };
    return route.fulfill({ json });
   });
   await page.goto(base + home);
   await page.locator('.learning-card').first().waitFor();
   assert.equal(await page.locator('.learning-card').count(), role === 'admin' ? 9 : 7);
   assert.equal(await page.getByRole('link', { name: 'Centro de Aprendizaje', exact: true }).getAttribute('aria-current'), 'page');
   assert.equal(await page.locator('iframe,[role="dialog"]').count(), 0);
   await page.screenshot({ path: path.join(output, `library-${role}-${width}.png`) });
   await page.getByLabel('Buscar un manual o tema').fill('zzzx');
   await page.getByRole('heading', { name: 'No encontramos manuales' }).waitFor();
   await page.getByRole('button', { name: 'Limpiar filtros' }).click();
   await page.getByLabel('Categoría', { exact: true }).selectOption('Atención y reservaciones');
   await page.getByLabel('Buscar un manual o tema').fill('cotizacion');
   assert.equal(await page.locator('.learning-card').count(), 1);
   const catalogueUrl = page.url();
   await page.getByRole('link', { name: 'Leer manual: Solicitudes, cotizaciones y reservaciones', exact: true }).click();
   await page.locator('.journey-card').first().waitFor();
   assert.equal(new URL(page.url()).pathname, `${home}/${slug}`);
   assert.equal(await page.locator('iframe,dialog,[role="dialog"]').count(), 0);
   assert.equal(await page.locator('.journey-card').count(), 7);
   assert.equal(await page.locator('.journey').evaluate(el => el.previousElementSibling.className === 'intro' && el.nextElementSibling.id === 'paso-1'), true);
   assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
   assert.equal(await page.locator('#ops-content').evaluate(el => el.scrollWidth > el.clientWidth), false);
   await page.screenshot({ path: path.join(output, `reader-${role}-${width}.png`) });
   await page.locator('.journey-card a[href="#paso-5"]').click();
   await page.waitForFunction(() => location.hash === '#paso-5');
   assert.equal(await page.locator('#paso-5').evaluate(el => el.getBoundingClientRect().top >= 0 && el.getBoundingClientRect().top < 220), true);
   await page.reload();
   await page.locator('#paso-5').waitFor();
   await page.waitForTimeout(250);
   assert.equal(await page.locator('#paso-5').evaluate(el => el.getBoundingClientRect().top < 220), true);
   await page.locator('.zoom').first().click();
   assert.equal(await page.locator('.zoom').first().getAttribute('aria-pressed'), 'true');
   assert.equal(await page.locator('dialog').count(), 0);
   await page.locator('.zoom').first().click();
   assert.equal(await page.getByRole('link', { name: 'Descargar HTML', exact: true }).count(), 0);
   assert.equal(await page.getByRole('button', { name: /Imprimir/ }).count(), 0);
   assert.equal(await page.locator('[download],#print').count(), 0);
   await page.getByRole('link', { name: 'Volver a los manuales' }).click();
   assert.equal(page.url(), catalogueUrl);
   assert.equal(await page.getByLabel('Buscar un manual o tema').inputValue(), 'cotizacion');
   await page.goBack();
   await page.locator('.journey-card').first().waitFor();
   await page.goForward();
   await page.locator('.learning-card').waitFor();
   await page.goto(`${base}${home}/administracion-talento-y-permisos`);
   if (role === 'admin') await page.locator('.chapter').first().waitFor();
   else { await page.getByRole('heading', { name: 'Manual no disponible' }).waitFor(); assert.equal(privateRequests.length, 0); }
   await page.goto(`${base}${home}/operacion-diaria-y-despacho`);
   await page.locator('.ops-journey').waitFor();
   assert.equal(await page.locator('.ops-journey .journey-card').count(), 7);
   assert.equal(await page.locator('.ops-journey .journey-mini').count(), 7);
   assert.equal(await page.locator('.ops-journey h2').innerText(), 'Del plan a la ejecución');
   assert(!(await page.locator('.ops-journey').innerText()).includes('?'));
   assert.equal(await page.locator('.zoom img').count(), 5);
   assert.equal(await page.locator('.ops-journey').evaluate(el => el.previousElementSibling.className === 'intro' && el.nextElementSibling.id === 'paso-1'), true);
   assert(!/Isaac|Rocha|Mariana/.test(await page.locator('.ops-journey').innerText()));
   assert.equal(await page.locator('#ops-content').evaluate(el => el.scrollWidth > el.clientWidth), false);
   if (role === 'ops') await page.screenshot({ path: path.join(output, `dispatch-reader-${width}.png`) });
   await page.locator('.ops-journey a[href="#paso-7"]').click();
   assert.equal(await page.locator('#paso-7').evaluate(el => location.hash === '#paso-7' && el.getBoundingClientRect().top < 220), true);
   await page.goto(`${base}${home}/trabajo-del-conductor`);
   await page.locator('.driver-journey').waitFor();
   assert.equal(await page.locator('.driver-journey .journey-card').count(), 8);
   assert.equal(await page.locator('.driver-phone').count(), 8);
   assert.equal(await page.locator('.zoom img').count(), 7);
   assert.equal(await page.locator('.driver-journey h2').innerText(), 'Tu agenda. Tu ruta. Tu registro.');
   assert(!/[?]|Isaac|Rocha|Mariana/.test(await page.locator('.driver-journey').innerText()));
   assert.equal(await page.locator('.driver-journey').evaluate(el => el.previousElementSibling.className === 'intro' && el.nextElementSibling.id === 'paso-1'), true);
   assert.equal(await page.locator('#ops-content').evaluate(el => el.scrollWidth > el.clientWidth), false);
   await page.locator('.driver-journey a[href="#paso-6"]').click();
   assert.equal(await page.locator('#paso-6').evaluate(el => location.hash === '#paso-6' && el.getBoundingClientRect().top < 220), true);
   await page.goto(`${base}${home}/flujo-del-dinero`);
   await page.locator('.money-journey').waitFor();
   assert.equal(await page.locator('.money-journey .journey-card').count(), 6);
   assert.equal(await page.locator('.money-journey .journey-mini').count(), 6);
   assert.equal(await page.locator('.zoom img').count(), 15);
   assert.equal(await page.locator('.money-journey h2').innerText(), 'Del acuerdo al dinero identificado');
   assert(!/[?]|Jonathan|Saucedo/.test(await page.locator('.money-journey').innerText()));
   assert.equal(await page.locator('.money-journey').evaluate(el => el.previousElementSibling.className === 'intro' && el.nextElementSibling.id === 'paso-1'), true);
   assert.equal(await page.locator('[download],#print').count(), 0);
   assert.equal(await page.locator('#ops-content').evaluate(el => el.scrollWidth > el.clientWidth), false);
   await page.locator('.money-journey a[href="#comprobacion"]').click();
   assert.equal(await page.locator('#comprobacion').evaluate(el => location.hash === '#comprobacion' && el.getBoundingClientRect().top >= 0 && el.getBoundingClientRect().top < innerHeight), true);
   if (role === 'admin' && width === 1440) {
    await page.goto(`${base}${home}/trabajo-del-conductor`);
    await page.locator('.driver-journey').waitFor();
    await page.locator('[data-testid="manual-document"]').evaluate(async el => { await Promise.all([...el.shadowRoot.querySelectorAll('img')].map(async img => { img.loading = 'eager'; await img.decode(); })); });
    await page.pdf({path:path.join(output, 'driver.pdf'), preferCSSPageSize:true, printBackground:true});
    await page.goto(`${base}${home}/operacion-diaria-y-despacho`);
    await page.locator('.ops-journey').waitFor();
    await page.locator('[data-testid="manual-document"]').evaluate(async el => { await Promise.all([...el.shadowRoot.querySelectorAll('img')].map(async img => { img.loading = 'eager'; await img.decode(); })); });
    await page.pdf({path:path.join(output, 'dispatch.pdf'), preferCSSPageSize:true, printBackground:true});
   }
   if (role === 'admin' && width === 1440) {
    await page.goto(base + home);
    const links = await page.locator('.learning-card a').evaluateAll(items => items.map(a => a.href));
    for (const url of links) { await page.goto(url); await page.locator('.chapter').first().waitFor(); assert.equal(await page.locator('iframe,dialog,[download],#print').count(), 0); assert.equal(await page.getByRole('button', {name:/Imprimir/}).count(), 0); }
    await page.goto(base + home);
    await page.locator('.learning-card a').last().scrollIntoViewIfNeeded();
    const rememberedScroll = await page.locator('#ops-content').evaluate(el => el.scrollTop);
    await page.locator('.learning-card a').last().click();
    await page.locator('.chapter').first().waitFor();
    await page.getByRole('link', { name: 'Volver a los manuales' }).click();
    assert(Math.abs(await page.locator('#ops-content').evaluate(el => el.scrollTop) - rememberedScroll) < 5);
    let failManual = true;
    const manualRoute = '**/manuales/solicitudes-cotizaciones-y-reservaciones.v1.html';
    await page.route(manualRoute, route => failManual ? route.fulfill({status: 503, body: 'Unavailable'}) : route.continue());
    await page.goto(`${base}${home}/${slug}`);
    await page.getByRole('heading', {name:'No se pudo abrir el manual'}).waitFor();
    failManual = false;
    await page.getByRole('button', {name:'Intentar de nuevo'}).click();
    await page.locator('.journey-card').first().waitFor();
    await page.unroute(manualRoute);

    await page.locator('[data-testid="manual-document"]').evaluate(async el => { await Promise.all([...el.shadowRoot.querySelectorAll('img')].map(async img => { img.loading = 'eager'; await img.decode(); })); });
    await page.pdf({ path: path.join(output, 'manual.pdf'), preferCSSPageSize: true, printBackground: true });
   }
   await page.goto(`${base}${home}/inexistente`);
   await page.getByRole('heading', { name: 'Manual no disponible' }).waitFor();
   assert.deepEqual(errors, []);
   results.push({ role, width, passed: true });
   await page.close();
  }
  const standalone = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await standalone.goto(`${base}/manuales/operacion-diaria-y-despacho.v1.html`);
  for (const width of [1440, 390]) {
   await standalone.setViewportSize({ width, height: 1000 });
   assert.equal(await standalone.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
   await standalone.locator('.ops-journey').screenshot({ path: path.join(output, `dispatch-${width}.png`) });
  }
  await standalone.close();
  const driver = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await driver.goto(`${base}/manuales/trabajo-del-conductor.v1.html`);
  for (const width of [1440, 390]) {
   await driver.setViewportSize({ width, height: 1000 });
   assert.equal(await driver.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
   await driver.locator('.driver-journey').screenshot({ path: path.join(output, `driver-${width}.png`) });
  }
  await driver.close();
  const money = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await money.goto(`${base}/manuales/flujo-del-dinero.v1.html`);
  for (const width of [1440, 390]) {
   await money.setViewportSize({ width, height: 1000 });
   assert.equal(await money.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
   await money.locator('.money-journey').screenshot({ path: path.join(output, `money-${width}.png`) });
  }
  await money.close();
  fs.writeFileSync(path.join(output, 'verification.json'), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results));
 } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
