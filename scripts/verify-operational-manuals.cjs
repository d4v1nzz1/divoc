// Verify static manuals and the actual OPS reader without any business API.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const root = path.resolve(__dirname, '..'), dist = process.env.OPS_DIST;
if (!dist) throw new Error('OPS_DIST is required');
const manuals = JSON.parse(fs.readFileSync(path.join(root, 'docs/recursos/manuales-operativos/manuales.json'), 'utf8'));
const output = path.join(root, '.logs/operational-manuals-browser');
(async () => {
  fs.mkdirSync(output, { recursive: true });
  const server = http.createServer((req, res) => {
    const name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname).replace(/^\//, '');
    const file = name && fs.existsSync(path.join(dist, name)) && !fs.statSync(path.join(dist, name)).isDirectory() ? name : 'index.html';
    res.setHeader('Content-Type', file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.svg') ? 'image/svg+xml' : 'text/html');
    res.setHeader('X-Frame-Options', 'DENY'); fs.createReadStream(path.join(dist, file)).pipe(res);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const report = { cases: [], errors: [], writes: [] };
  try {
    for (const width of [1440, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 1000 }, acceptDownloads: true });
      page.setDefaultTimeout(15000);
      page.on('pageerror', error => report.errors.push(error.message));
      await page.addInitScript(() => {
        localStorage.setItem('divoc_token', 'synthetic');
        localStorage.setItem('divoc_user', JSON.stringify({ id: 'demo', name: 'Operador de ejemplo', email: 'ops@example.invalid', role: 'ops' }));
      });
      await page.routeWebSocket('**/*', socket => socket.close());
      await page.route('**/api/**', route => {
        const req = route.request(), p = new URL(req.url()).pathname;
        if (req.method() !== 'GET') report.writes.push(p);
        let json = { data: [], meta: { total: 0, page: 1, totalPages: 1 } };
        if (p === '/api/dashboard/today') json = { afterHoursTrips: [], morningTrips: [], afternoonTrips: [], kpis: {}, alerts: { auto: [], manual: [] } };
        if (p === '/api/invoice-accounts/clients') json = { clients: [] };
        if (p === '/api/invoice-accounts') json = { data: [], total: 0, page: 1, limit: 20, summary: [], viewCounts: { all: 0, operation: 0, closing: 0, collection: 0, reconciliation: 0 } };
        return route.fulfill({ json });
      });
      await page.goto(base + '/invoice');
      await page.getByRole('button', { name: 'Centro de Aprendizaje', exact: true }).click();
      const modal = page.getByRole('dialog', { name: 'Centro de Aprendizaje', exact: true });
      assert.equal(await modal.locator('article').count(), manuals.length + 1);
      await page.screenshot({ path: path.join(output, `biblioteca-${width}.png`) });
      for (const [i, manual] of manuals.entries()) {
        const name = manual.title.replace('Manual de Usuario - ', '').replace(' · DIVOC', '');
        await modal.getByRole('searchbox').fill(name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase());
        assert.equal(await modal.locator('article').count(), 1);
        await modal.getByRole('button', { name: 'Leer manual: ' + name, exact: true }).click();
        const frame = page.frameLocator('iframe');
        await frame.locator('h1').waitFor();
        await frame.locator('.zoom img').evaluateAll(async images => { images.forEach(image => image.loading = 'eager'); await Promise.all(images.map(image => image.decode())); });
        assert.equal(await frame.locator('.chapter').count(), manual.chapters);
        assert.equal(await frame.locator('.zoom img').count(), manual.screenshots);
        assert.equal(await frame.locator('html').evaluate(element => element.scrollWidth > element.clientWidth), false);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
        assert.deepEqual(await frame.locator('nav a').evaluateAll(links => links.filter(link => !document.getElementById(link.hash.slice(1))).map(link => link.hash)), []);
        await page.screenshot({ path: path.join(output, `${manual.slug}-${width}.png`) });
        await frame.locator('a[href="#paso-1"]').first().click();
        await frame.locator('#paso-1').waitFor();
        await frame.locator('.zoom').first().click();
        await frame.locator('dialog[open]').waitFor();
        await page.keyboard.press('Escape');
        await frame.locator('dialog[open]').waitFor({ state: 'hidden' });
        assert.equal(await modal.isVisible(), true);
        await frame.locator('body').evaluate(() => { window.print = () => { window.manualPrintRequested = true; }; });
        await frame.locator('#print').click();
        await page.waitForFunction(() => document.querySelector('iframe')?.contentWindow?.manualPrintRequested === true);
        assert.equal(await frame.locator('body').evaluate(() => window.manualPrintRequested), true);
        const pending = page.waitForEvent('download');
        await modal.getByRole('link', { name: 'Descargar HTML', exact: true }).click();
        const download = await pending, file = path.join(output, manual.slug + '.html');
        await download.saveAs(file);
        assert.equal(crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'), manual.sha256);
        // Standalone file must work offline, with no fetched fonts/scripts/images.
        const standalone = await browser.newPage({ viewport: { width, height: 1000 } });
        const requests = [];
        standalone.on('request', req => { if (/^https?:/.test(req.url())) requests.push(req.url()); });
        standalone.on('pageerror', error => report.errors.push(error.message));
        await standalone.goto('file:///' + file.replaceAll('\\', '/'));
        await standalone.locator('.zoom img').evaluateAll(async images => { images.forEach(image => image.loading = 'eager'); await Promise.all(images.map(image => image.decode())); });
        assert.equal(await standalone.locator('html').evaluate(element => element.scrollWidth > element.clientWidth), false);
        assert.deepEqual(requests, []);
        await standalone.close();
        await modal.getByRole('button', { name: 'Biblioteca', exact: true }).click();
        assert.equal(await modal.locator('article').count(), 1, 'Search survives return');
        report.cases.push({ width, manual: manual.slug, images: manual.screenshots, index: true, zoom: true, print: true, downloadHash: true, offline: true });
      }
      await page.close();
    }
    assert.deepEqual(report.errors, []); assert.deepEqual(report.writes, []);
    fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report));
  } finally { await browser.close(); server.closeAllConnections(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
