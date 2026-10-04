const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), { randomUUID } = require('node:crypto');
const root = path.resolve(__dirname, '..'), dist = process.env.OPS_DIST || path.join(root, 'apps/divoc-ops/dist');
const origin = 'https://followup.example.test', out = path.join(root, '.logs/followup-browser');
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true }), report = { cases: [], writes: [], errors: [] };
  try {
    for (const width of [1440, 390]) for (const role of ['admin', 'ops']) {
      const page = await browser.newPage({ viewport: { width, height: 1000 } }); page.setDefaultTimeout(15000);
      const make = (state, n = 0) => ({ id: randomUUID(), folio: 'FAC-' + state + '-' + n, uuid: state === 'draft' ? null : randomUUID(),
        documentType: 'invoice', purpose: 'standard', billingScope: 'segment', status: state === 'draft' ? 'draft' : state === 'pending' ? 'overdue' : 'emitted',
        followUpStatus: state, followUpBalance: state === 'draft' ? null : state === 'overdue' ? '75.00' : state === 'pending' ? '80.00' : '50.00',
        amount: state === 'draft' ? '9999.00' : '100.00', amountPaid: state === 'draft' ? '0.00' : state === 'overdue' ? '25.00' : state === 'pending' ? '20.00' : '50.00',
        currency: state === 'pending' ? 'USD' : 'MXN', issuedAt: '2025-01-01T18:00:00Z', dueAt: state === 'undated' ? null : '2025-09-15T18:00:00Z',
        recipientName: 'Receptor', client: { id: randomUUID(), name: 'Cliente' }, isOverdue: state === 'overdue',
        lines: [], services: [], serviceNotes: [], payments: [], paymentApplications: [], reminders: [], notes: null });
      const docs = [...Array.from({ length: 21 }, (_, i) => make('overdue', i)), make('draft'), make('pending'), make('undated')];
      const reads = [], opened = []; let fail = false, delay = false, release, arrived;
      const arrivedPromise = new Promise(resolve => { arrived = resolve; });
      page.on('pageerror', e => report.errors.push(e.message));
      await page.addInitScript(role => { localStorage.setItem('divoc_token', 'synthetic'); localStorage.setItem('divoc_user', JSON.stringify({ id: 'operator', role, name: 'Operador', email: 'test@example.test' })); }, role);
      await page.routeWebSocket('**/*', socket => socket.close());
      await page.route('**/*', async route => {
        const req = route.request(), url = new URL(req.url());
        if (url.origin !== origin || url.pathname.startsWith('/socket.io')) return route.abort();
        if (url.pathname.startsWith('/api/')) {
          if (req.method() !== 'GET') report.writes.push(url.pathname);
          let json = { data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 1 } };
          if (url.pathname === '/api/invoices') {
            const filter = url.searchParams.get('followUp'), currentPage = Number(url.searchParams.get('page') || 1);
            reads.push({ filter, page: currentPage });
            if (delay && filter === 'overdue') { arrived(); await new Promise(resolve => { release = resolve; }); }
            if (fail) return route.fulfill({ status: 503, json: { error: 'Consulta de pendientes no disponible' } });
            const filtered = docs.filter(d => !filter || filter === 'all' || d.followUpStatus === filter);
            const balances = [];
            for (const currency of ['MXN', 'USD']) {
              const rows = filtered.filter(d => d.currency === currency && d.followUpStatus !== 'draft');
              if (rows.length) balances.push({ currency, outstanding: rows.reduce((sum, d) => sum + Number(d.followUpBalance), 0).toFixed(2) });
            }
            json = { data: filtered.slice((currentPage - 1) * 20, currentPage * 20), meta: { total: filtered.length, page: currentPage, limit: 20, totalPages: Math.ceil(filtered.length / 20) },
              ...(filter ? { followUpSummary: { counts: { draft: 1, overdue: 21, pending: 1, undated: 1 }, balances } } : {}) };
          } else if (url.pathname.startsWith('/api/invoices/')) { const doc = docs.find(d => d.id === url.pathname.split('/').at(-1)); assert.ok(doc); opened.push(doc.id); json = { invoice: doc }; }
          else if (url.pathname === '/api/dashboard/today') json = { afterHoursTrips: [], morningTrips: [], afternoonTrips: [], kpis: {}, alerts: { auto: [], manual: [] } };
          return route.fulfill({ json });
        }
        const file = url.pathname.startsWith('/assets/') ? url.pathname.slice(1) : 'index.html';
        return route.fulfill({ path: path.join(dist, file), contentType: file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : 'text/html' });
      });
      await page.goto(origin + '/facturacion');
      const panel = page.getByRole('region', { name: 'Pendientes de facturación' }), balance = page.locator('[aria-label="Saldo documental del filtro"]'), filter = page.getByRole('combobox', { name: 'Seguimiento documental' });
      await page.getByText('Vencidos: 21', { exact: true }).waitFor();
      assert.match(await balance.innerText(), /1,625\.00 MXN/); assert.match(await balance.innerText(), /80\.00 USD/);
      await page.getByRole('button', { name: 'Siguiente', exact: true }).click(); await page.getByText('Página 2 de 2', { exact: true }).waitFor();
      assert.match(await balance.innerText(), /1,625\.00 MXN/);
      for (const [state, action] of [['draft', 'Completar borrador'], ['pending', 'Consultar cobro'], ['undated', 'Revisar fecha']]) {
        await filter.selectOption(state); const button = page.getByRole('button', { name: action, exact: true }); await button.waitFor();
        assert.equal(reads.at(-1).page, 1);
        if (state === 'draft') { assert.match(await balance.innerText(), /Sin saldo/); assert.doesNotMatch(await balance.innerText(), /9,999/); }
        if (state === 'pending') assert.equal(await page.getByText('Vencida', { exact: true }).count(), 0);
        await button.click(); await page.getByRole('heading', { name: new RegExp('FAC-' + state) }).waitFor();
        assert.equal(opened.at(-1), docs.find(d => d.followUpStatus === state).id);
        await page.getByRole('dialog').getByRole('button', { name: 'Cerrar', exact: true }).click();
      }
      await filter.selectOption('all'); await page.getByText('Vencidos: 21', { exact: true }).waitFor();
      if (role === 'admin') await page.screenshot({ path: path.join(out, 'queue-' + width + '.png') });
      // Delayed earlier responses cannot overwrite a newer selected filter.
      delay = true; await filter.selectOption('overdue'); await arrivedPromise;
      await filter.selectOption('undated'); await page.getByRole('button', { name: 'Revisar fecha', exact: true }).waitFor();
      const oldResponse = page.waitForResponse(r => r.url().includes('followUp=overdue'));
      release(); await oldResponse; delay = false;
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.match(await balance.innerText(), /50\.00 MXN/); assert.equal(await page.getByRole('button', { name: 'Revisar cobro', exact: true }).count(), 0);
      fail = true; await page.reload(); await page.getByText('Consulta de pendientes no disponible', { exact: true }).waitFor();
      assert.equal(await balance.count(), 0); fail = false;
      await page.getByRole('button', { name: /Reintentar/ }).click(); await page.getByText('Vencidos: 21', { exact: true }).waitFor();
      await filter.selectOption(''); await page.getByRole('combobox', { name: 'Estado del documento' }).waitFor(); assert.equal(await panel.count(), 0);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      report.cases.push({ width, role, reads, opened }); await page.close();
    }
    assert.deepEqual(report.errors, []); assert.deepEqual(report.writes, []);
    fs.writeFileSync(path.join(out, 'verification.json'), JSON.stringify(report, null, 2)); console.log(JSON.stringify({ passed: report.cases.length, writes: 0, errors: 0 }));
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
