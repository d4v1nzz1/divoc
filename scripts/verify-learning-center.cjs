// Built UI with synthetic API responses; never creates business records.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const dist = process.env.OPS_DIST;
if (!dist) throw new Error('OPS_DIST must point to the built OPS files');
const output = path.resolve(__dirname, '../.logs/learning-center-browser');
const http = require('node:http');

(async () => {
  fs.mkdirSync(output, { recursive: true });
  const server = http.createServer((request, response) => {
    const relative = new URL(request.url, 'http://localhost').pathname.replace(/^\//, '');
    const file = relative && fs.existsSync(path.join(dist, relative)) ? relative : 'index.html';
    response.setHeader('Content-Type', file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.svg') ? 'image/svg+xml' : 'text/html');
    response.setHeader('X-Frame-Options', 'DENY');
    fs.createReadStream(path.join(dist, file)).pipe(response);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const report = { cases: [], errors: [], writes: [] };
  try {
    for (const width of [1440, 390]) for (const role of ['admin', 'ops', 'coordinador']) {
      const page = await browser.newPage({ viewport: { width, height: 1000 }, acceptDownloads: true });
      page.setDefaultTimeout(15000);
      let manualRequests = 0, unavailable = false;
      page.on('pageerror', error => report.errors.push(error.message));
      await page.addInitScript(role => {
        localStorage.setItem('divoc_token', 'synthetic');
        localStorage.setItem('divoc_user', JSON.stringify({ id: 'fixture-actor', name: 'Operador de ejemplo', email: 'ops@example.test', role }));
      }, role);
      await page.routeWebSocket('**/*', socket => socket.close());
      await page.route('**/*', async route => {
        const request = route.request(), pathname = new URL(request.url()).pathname;
        if (request.method() !== 'GET') report.writes.push({ method: request.method(), pathname });
        if (pathname.startsWith('/socket.io/')) return route.abort();
        if (pathname.startsWith('/api/')) {
          let json = { data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 1 } };
          if (pathname === '/api/dashboard/today') json = { afterHoursTrips: [], morningTrips: [], afternoonTrips: [], kpis: {}, alerts: { auto: [], manual: [] } };
          if (pathname === '/api/invoice-accounts/clients') json = { clients: [] };
          if (pathname === '/api/invoice-accounts') json = { data: [], total: 0, page: 1, limit: 20, summary: [], viewCounts: { all: 0, operation: 0, closing: 0, collection: 0, reconciliation: 0 } };
          return route.fulfill({ json });
        }
        if (pathname.startsWith('/manuales/')) {
          manualRequests++;
          if (unavailable) return route.fulfill({ contentType: 'text/html', body: '<title>DIVOC OPS</title><p>SPA fallback</p>' });
        }
        return route.continue();
      });
      await page.goto(base + '/invoice?view=collection');
      const trigger = page.getByRole('button', { name: 'Centro de Aprendizaje', exact: true });
      await trigger.click();
      const modal = page.getByRole('dialog', { name: 'Centro de Aprendizaje', exact: true });
      await modal.waitFor();
      assert.equal(manualRequests, 0, 'Do not preload the 2.7 MB manual');
      const search = modal.getByRole('searchbox');
      await search.fill('CONCILIACION');
      await modal.getByRole('button', { name: 'Leer manual: Flujo del dinero' }).waitFor();
      await search.fill('inexistente');
      await modal.getByText('No encontramos manuales con ese término.').waitFor();
      await modal.getByRole('button', { name: 'Ver todos los manuales' }).click();
      if (role === 'ops') await page.screenshot({ path: path.join(output, `biblioteca-${width}.png`) });
      await modal.getByRole('button', { name: 'Leer manual: Flujo del dinero' }).click();
      const frame = page.frameLocator('iframe[title="Manual: Flujo del dinero"]');
      await frame.locator('h1').waitFor();
      await modal.getByText('Cargando manual…').waitFor({ state: 'hidden' });
      assert.equal(await frame.locator('.zoom img').count(), 15);
      await frame.locator('.zoom img').evaluateAll(async images => { for (const image of images) image.loading = 'eager'; await Promise.all(images.map(image => image.decode())); });
      assert.equal(await frame.locator('.zoom img').evaluateAll(images => images.every(image => image.complete && image.naturalWidth > 0)), true);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      assert.equal(await frame.locator('html').evaluate(element => element.scrollWidth > element.clientWidth), false);
      const contents = frame.locator('details').first();
      if (await contents.getAttribute('open') === null) await contents.locator('summary').click();
      const chapterLink = contents.locator('a[href^="#"]').first();
      const chapterId = await chapterLink.getAttribute('href');
      await chapterLink.click();
      await frame.locator(chapterId).waitFor();
      assert.equal(await frame.locator('h1').count(), 1, 'The contents must navigate inside the manual');
      assert.equal(await modal.getByRole('link', { name: 'Abrir en otra pestaña' }).getAttribute('target'), '_blank');
      const downloadPromise = page.waitForEvent('download');
      await modal.getByRole('link', { name: 'Descargar HTML' }).click();
      const download = await downloadPromise;
      assert(download.suggestedFilename().endsWith('.html'));
      const downloadPath = path.join(output, 'download.html');
      await download.saveAs(downloadPath);
      assert.deepEqual(fs.readFileSync(downloadPath), fs.readFileSync(path.join(dist, 'manuales/flujo-del-dinero.v1.html')));
      if (role === 'ops') await page.screenshot({ path: path.join(output, `lector-${width}.png`) });
      await frame.locator('.zoom').first().click();
      await frame.locator('dialog[open]').waitFor();
      await page.keyboard.press('Escape');
      await frame.locator('dialog[open]').waitFor({ state: 'hidden' });
      assert.equal(await modal.isVisible(), true, 'Image Escape must preserve the Learning Center');
      // End-of-document keyboard navigation must stay inside the outer modal.
      await frame.locator('a[href]:visible, button:visible, summary:visible').last().focus();
      await page.keyboard.press('Tab');
      assert.equal(await modal.getByRole('button', { name: 'Cerrar', exact: true }).evaluate(element => element === document.activeElement), true);
      await frame.locator('#print').focus();
      await page.keyboard.press('Escape');
      await modal.waitFor({ state: 'hidden' });
      assert.equal(await trigger.evaluate(element => element === document.activeElement), true);
      assert.equal(page.url(), base + '/invoice?view=collection');
      await trigger.click();
      unavailable = true;
      await modal.getByRole('button', { name: 'Leer manual: Flujo del dinero' }).click();
      await modal.getByRole('alert').waitFor();
      unavailable = false;
      await modal.getByRole('button', { name: 'Intentar de nuevo' }).click();
      await frame.locator('h1').waitFor();
      await modal.getByRole('button', { name: 'Biblioteca', exact: true }).click();
      await page.waitForFunction(() => document.activeElement?.id === 'learning-search');
      assert.equal(await search.evaluate(element => element === document.activeElement), true);
      await modal.getByRole('button', { name: 'Cerrar', exact: true }).click();
      report.cases.push({ width, role, search: true, reader: true, download: true, nestedEscape: true, focus: true, missingFileRetry: true, routePreserved: true });
      await page.close();
    }
    assert.deepEqual(report.errors, []);
    assert.deepEqual(report.writes, []);
    fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report));
  } finally { await browser.close(); server.closeAllConnections(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
