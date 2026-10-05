const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { fixture } = require('./verify-account-overview.cjs');
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const origin = 'https://guided-close.example.test', root = path.resolve(__dirname, '..'), out = path.join(root, '.logs/guided-close-browser');
const id = '11111111-1111-4111-8111-111111111111', next = '31111111-1111-4111-8111-111111111111', later = '41111111-1111-4111-8111-111111111111';
async function bounded(operation, label) {
  let timer;
  try { return await Promise.race([operation, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`${label} exceeded 30 seconds`)), 30000); })]); }
  finally { clearTimeout(timer); }
}
(async () => {
  fs.mkdirSync(out, { recursive: true }); let server;
  const report = { runs: [], errors: [] };
  try {
    for (const width of [1440, 390]) for (const role of ['admin', 'ops', 'coordinador']) {
      server = await chromium.launchServer({ channel: 'chrome', headless: true });
      const browser = await chromium.connect(server.wsEndpoint());
      for (const scenario of ['partial', 'early', 'direct', 'lost', 'conflict', 'refresh-failure', 'blocked', 'legacy-global', 'invalid-global', 'missing-breakdown', 'allocation', 'allocation-unavailable', 'unquoted']) {
      const page = await bounded(browser.newPage({ viewport: { width, height: 1050 } }), 'Open scenario page'); page.setDefaultTimeout(15000);
      const commands = []; let closed = false, receipts = 0, failedRefresh = false, version = 'a'.repeat(64);
      const globalBlocked = ['blocked', 'legacy-global', 'invalid-global', 'allocation', 'allocation-unavailable'].includes(scenario);
      function data(input = { mode: 'partial' }) {
        const d = fixture('credit'), first = d.invoice.rows[0]; first.total = '580.00'; first.selected = true;
        const row = { ...first, id: next, folio: 'RSV-NEW', sequence: 2, closed, total: '1160.00', selected: true };
        const future = { ...first, id: later, folio: 'RSV-LATER', sequence: 3, closed: false, status: closed && scenario === 'early' ? 'cancelled' : 'confirmed', total: null, selected: false, cancel: input.mode === 'early' && !closed };
        d.invoice.rows = [first, row, future]; d.invoice.closeIds = closed ? [] : [next]; d.invoice.cancelIds = future.cancel ? [later] : [];
        d.invoice.version = version; d.invoice.throughReservationId = next;
        d.invoice.blocks = closed ? ['No hay cierres pendientes en este corte.'] : globalBlocked ? ['La cotización tiene extras o descuentos globales. Revise su distribución.'] : [];
        d.invoice.quotedGlobalConcepts = { status: 'readable', items: [] };
        if (scenario === 'blocked') d.invoice.quotedGlobalConcepts.items = [
          { code: 'tolls', amount: '100.00' }, { code: 'floorFee', amount: '12.50' },
          { code: 'pets', amount: '0.01' }, { code: 'additionalPurchases', amount: '25.00' }, { code: 'discount', amount: '50.00' },
        ];
        if (scenario === 'legacy-global') d.invoice.quotedGlobalConcepts = { status: 'unavailable', items: [{ code: 'discount', amount: '50.00' }] };
        if (scenario === 'invalid-global') d.invoice.quotedGlobalConcepts = { status: 'invalid', items: [{ code: 'tolls', amount: null }] };
        if (scenario === 'missing-breakdown') d.invoice.quotedGlobalConcepts = { status: 'unavailable', items: [] };
        if (scenario.startsWith('allocation')) {
          d.invoice.quotedGlobalConcepts.items = [{ code: 'tolls', amount: '300.00' }, { code: 'discount', amount: '363.00' }];
          d.invoice.quote.total = '3789.72';
          d.invoice.quoteAllocation = scenario === 'allocation-unavailable'
            ? { status: 'unavailable', reason: 'La cotización incluye espera, pero no conserva su importe por tramo para este reparto.' }
            : { status: 'available', plan: { calculationVersion: 'ordinary-quote-allocation.v1', quoteCalculationVersion: 'ordinary-quote.v2', quoteId: d.invoice.quote.id, currency: 'MXN', total: '3789.72', rows: [
              { id: first.id, sequence: 1, tariff: '1000.00', waiting: '0.00', extras: { tolls: '100.00', floorFee: '0.00', pets: '0.00', additionalPurchases: '0.00' }, service: '110.00', night: '0.00', preDiscountSubtotal: '1210.00', discount: '121.00', taxBase: '1089.00', vat: '174.24', total: '1263.24' },
              { id: next, sequence: 2, tariff: '2000.00', waiting: '0.00', extras: { tolls: '200.00', floorFee: '0.00', pets: '0.00', additionalPurchases: '0.00' }, service: '220.00', night: '0.00', preDiscountSubtotal: '2420.00', discount: '242.00', taxBase: '2178.00', vat: '348.48', total: '2526.48' },
            ] } };
        }
        d.invoice.directPaymentTotal = scenario === 'direct' && !closed ? '1160.00' : '0.00';
        d.invoice.totals = { ...d.invoice.totals, newCharges: closed ? '0.00' : '1160.00', selected: '1740.00', closed: closed ? '1740.00' : '580.00', outstanding: '580.00' };
        d.account.itinerary.segments = [d.account.itinerary.segments[0], { ...d.account.itinerary.segments[0], id: next, sequence: 2, folio: 'RSV-NEW', isClosed: closed }, { ...d.account.itinerary.segments[0], id: later, sequence: 3, status: 'confirmed', isClosed: false }];
        if (scenario === 'unquoted') { d.invoice.quote = null; d.account.itinerary.quote = null; }
        return d;
      }
      page.on('pageerror', e => { report.errors.push(e.message); console.error(e.stack); });
      await page.addInitScript(role => { localStorage.setItem('divoc_token', 'synthetic'); localStorage.setItem('divoc_user', JSON.stringify({ id: 'actor', email: 'test@example.test', name: 'Prueba', role })); }, role);
      await page.routeWebSocket('**/*', s => s.close());
      await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.fallback() : route.abort());
      await page.route(`${origin}/**`, async route => {
        const req = route.request(), p = new URL(req.url()).pathname;
        if (p.endsWith('/invoice/preview')) return route.fulfill({ json: { invoice: data(req.postDataJSON()).invoice } });
        if (p.endsWith('/invoice/close')) {
          const command = req.postDataJSON(); commands.push(command);
          if (scenario === 'conflict' && commands.length === 1) { version = 'b'.repeat(64); return route.fulfill({ status: 409, json: { error: 'La cuenta cambió.' } }); }
          assert.equal(command.expectedVersion, version); assert.equal(command.throughReservationId, next);
          assert.equal(command.confirmDirectPayment, scenario === 'direct');
          if (!closed) { receipts++; closed = true; }
          if (scenario === 'lost' && commands.length === 1) return route.abort('failed');
          if (scenario === 'refresh-failure') failedRefresh = true;
          return route.fulfill({ json: { replayed: commands.length > 1, closedIds: [next], cancelledIds: scenario === 'early' ? [later] : [] } });
        }
        assert.equal(req.method(), 'GET', 'Only preview and explicit close may POST');
        if (p === `/api/invoice-accounts/${id}`) return route.fulfill({ status: failedRefresh ? 503 : 200, json: failedRefresh ? { error: 'Lectura no disponible' } : data().account });
        if (p === '/api/dashboard/today') return route.fulfill({ json: { afterHoursTrips: [], morningTrips: [], afternoonTrips: [], kpis: {}, alerts: { auto: [], manual: [] } } });
        if (p.startsWith('/api/')) return route.fulfill({ json: { data: [], meta: { total: 0, totalPages: 1 }, clients: [], notifications: [] } });
        const file = p.startsWith('/assets/') || p.endsWith('.svg') ? p.slice(1) : 'index.html';
        return route.fulfill({ path: path.join(process.env.OPS_DIST, file), contentType: file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.svg') ? 'image/svg+xml' : 'text/html' });
      });
      await page.goto(origin + '/invoice?account=' + id);
      await page.getByRole('button', { name: 'Tramos y cierre', exact: true }).click();
      const panel = page.getByRole('region', { name: 'Cierre del servicio', exact: true });
      const proceed = panel.getByRole('button', { name: 'Continuar a importes' });
      if (scenario === 'unquoted') { await panel.getByText('Sin cotización vinculada.', { exact: false }).waitFor(); assert.equal(await proceed.count(), 0); }
      else {
        await proceed.waitFor();
        const globals = panel.getByRole('region', { name: 'Conceptos globales cotizados', exact: true });
        if (globalBlocked || scenario === 'missing-breakdown') {
          await globals.waitFor();
          if (scenario === 'blocked') {
            for (const label of ['Casetas', 'Derecho de piso', 'Mascotas', 'Compras adicionales', 'Descuento acordado']) await globals.getByText(label, { exact: true }).waitFor();
            assert.match(await globals.innerText(), /−\$50\.00 MXN/);
            assert.match(await globals.innerText(), /no son cargos nuevos/);
            assert.match(await globals.innerText(), /no acredita/);
          }
          if (scenario === 'invalid-global') { await globals.getByText('Importe por revisar', { exact: true }).waitFor(); assert.doesNotMatch(await globals.innerText(), /\$0\.00/); }
          if (['legacy-global', 'missing-breakdown'].includes(scenario)) assert.match(await globals.innerText(), /no conserva un desglose completo/);
          if (role === 'admin' && scenario === 'blocked') await page.screenshot({ path: path.join(out, 'globals-' + width + '.png'), fullPage: true });
        } else assert.equal(await globals.count(), 0);
        if (scenario.startsWith('allocation')) {
          const proposal = panel.getByRole('region', { name: 'Propuesta de reparto cotizado', exact: true });
          await proposal.waitFor();
          if (scenario === 'allocation') {
            await proposal.getByText('Ver reparto por tramo', { exact: true }).click();
            assert.match(await proposal.innerText(), /3,789\.72/);
            assert.match(await proposal.innerText(), /1,263\.24/);
            assert.match(await proposal.innerText(), /2,526\.48/);
            assert.match(await proposal.innerText(), /no acredita aplicación/);
            assert.match(await proposal.innerText(), /sólo referencia cotizada/);
            assert.equal(await proposal.getByRole('button').count(), 0);
            if (role === 'admin') { await proposal.scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(out, 'allocation-' + width + '.png'), fullPage: true }); }
          } else {
            assert.match(await proposal.innerText(), /no conserva su importe por tramo/);
            assert.equal(await proposal.getByText('Ver reparto por tramo', { exact: true }).count(), 0);
          }
        }
        if (globalBlocked) { assert.equal(await proceed.isDisabled(), true); assert.equal(commands.length, 0); }
        else {
          if (scenario === 'early') { await panel.getByLabel('Acción de cierre').selectOption('early'); await panel.getByText('Se cancelará', { exact: true }).waitFor(); }
          async function review() {
            await proceed.click();
            const amounts = panel.getByRole('region', { name: 'Importes del cierre' });
            assert.match(await amounts.innerText(), /1,160\.00/); assert.match(await amounts.innerText(), /1,740\.00/);
            await amounts.getByRole('button', { name: 'Revisar efectos' }).click();
            await panel.getByLabel('Motivo del corte').fill('Corte revisado con cliente');
            const confirm = panel.getByRole('button', { name: 'Confirmar cierre', exact: true });
            if (scenario === 'direct') { assert.equal(await confirm.isDisabled(), true); await panel.getByLabel('Confirmo el cobro directo recibido').check(); }
            return confirm;
          }
          const confirm = await review(); assert.equal(commands.length, 0, 'Review must never write');
          if (role === 'admin' && scenario === 'early') await page.screenshot({ path: path.join(out, 'review-' + width + '.png'), fullPage: true });
          await confirm.click();
          if (scenario === 'conflict') {
            await panel.getByText('La cuenta cambió.', { exact: false }).waitFor(); assert.equal(receipts, 0);
            await (await review()).click(); assert.equal(commands[0].expectedVersion, 'a'.repeat(64));
          }
          if (scenario === 'lost') {
            await panel.getByRole('button', { name: 'Reintentar el mismo cierre' }).waitFor();
            assert.equal(await page.getByRole('button', { name: 'Resumen', exact: true }).isDisabled(), true);
            await page.keyboard.press('Escape'); await panel.waitFor();
            await panel.getByRole('button', { name: 'Reintentar el mismo cierre' }).click();
          }
          if (scenario === 'refresh-failure') {
            await page.getByText('El cierre ya se guardó.', { exact: false }).waitFor();
            assert.equal(await page.getByRole('button', { name: 'Confirmar cierre', exact: true }).count(), 0);
            failedRefresh = false; await page.getByRole('button', { name: 'Actualizar cuenta', exact: true }).click();
          }
          await panel.getByText('No hay cierres pendientes en este corte.', { exact: true }).waitFor();
          assert.equal(receipts, 1); assert.equal(commands.length, ['lost', 'conflict'].includes(scenario) ? 2 : 1);
          if (scenario === 'lost') assert.deepEqual(commands[0], commands[1]);
          if (scenario === 'early') assert.equal(commands[0].mode, 'early');
        }
      }
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      for (const card of await panel.getByRole('list', { name: 'Pasos del cierre' }).getByRole('listitem').all()) assert.equal(await card.evaluate(el => el.scrollWidth > el.clientWidth), false);
      await bounded(page.close(), 'Close scenario page');
      report.runs.push({ width, role, scenario, commands: commands.length, logicalClosures: receipts }); console.log('PASS', width, role, scenario);
      }
      // Terminate only the browser process owned by this group; Chrome's graceful exit can stall on Windows.
      await bounded(server.kill(), 'Stop role browser'); server = undefined;
    }
    assert.deepEqual(report.errors, []); fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  } finally { if (server) await bounded(server.kill(), 'Final browser cleanup'); }
})().catch(e => { console.error(e); process.exitCode = 1; });
