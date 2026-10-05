const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const id = '11111111-1111-4111-8111-111111111111';
const user = { id: 'qa', name: 'Prueba', email: 'qa@example.test', role: 'admin' };
const invoice = { id, folio: 'QA-100', uuid: id, documentType: 'invoice', purpose: 'final', billingScope: 'segment', client: { id: 'client', name: 'Cuenta de prueba' }, amount: '1000', amountPaid: '400', balance: '600', currency: 'MXN', status: 'emitted', issuedAt: '2026-10-05T12:00:00Z', dueAt: '2026-11-05T12:00:00Z', daysOverdue: 0, isOverdue: false, lines: [], services: [], serviceNotes: [], paymentApplications: [], payments: [], reminders: [], documents: [] };
const summary = { currency: 'MXN', totalInvoiced: 1000, totalPaid: 400, balance: 600, overdueBalance: 0, unbilledNotesTotal: 0, reservationCount: 1 };
const output = path.resolve(__dirname, '../.logs/money-portals'); fs.mkdirSync(output, { recursive: true });
(async () => {
 const browser = await chromium.launch({ channel: 'chrome', headless: true });
 const results = [];
 try {
  for (const width of [1440, 390]) {
   for (const portal of ['ops', 'client']) {
    const page = await browser.newPage({ viewport: { width, height: 960 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(({ portal, user }) => {
     localStorage.setItem(portal === 'ops' ? 'divoc_token' : 'divoc_client_token', 'qa-only');
     if (portal === 'ops') localStorage.setItem('divoc_user', JSON.stringify(user));
    }, { portal, user });
    await page.route('**/socket.io/**', route => route.abort());
    await page.route('**/api/**', async route => {
     const url = new URL(route.request().url()); const pathname = url.pathname;
     let json = { data: [], meta: { page: 1, totalPages: 1, total: 0 } };
     if (pathname.endsWith('/dashboard/today')) return route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"QA outside scope"}' });
     if (pathname.endsWith('/auth/me')) json = { user: { ...user, role: portal === 'ops' ? 'admin' : 'client' } };
     else if (pathname.endsWith('/statement')) json = { client: {}, summary: { ...summary, byCurrency: [summary, { ...summary, currency: 'USD', balance: 75 }] }, invoices: [invoice], paymentRequests: [], unbilledNotes: [] };
     else if (pathname.endsWith('/documents/pdf') && route.request().method() === 'PUT') {
      const body = route.request().postDataJSON(); assert.equal(body.filename, 'qa.pdf');
      assert.equal(Buffer.from(body.base64, 'base64').toString(), '%PDF-1.7\n%%EOF');
      invoice.documents = [{ kind: 'pdf', filename: 'qa.pdf', size: 14 }]; json = { document: invoice.documents[0] };
     } else if (pathname.endsWith('/documents/pdf')) {
      assert.equal(route.request().headers().authorization, 'Bearer qa-only');
      return route.fulfill({ status: 200, contentType: 'application/pdf', body: '%PDF-1.7\n%%EOF' });
     } else if (pathname.endsWith('/documents')) json = { documents: invoice.documents };
     else if (pathname.endsWith(`/invoices/${id}`)) json = { invoice };
     else if (pathname.endsWith('/invoices')) json = { data: [invoice], meta: { page: 1, totalPages: 1, total: 1 } };
     return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(json) });
    });
    if (portal === 'ops') {
     await page.goto(`${process.env.OPS_URL || 'http://127.0.0.1:5196'}/facturacion?invoice=${id}`);
     await page.getByText('Archivos de la factura', { exact: true }).waitFor().catch(async e => { console.log('PAGE', page.url(), (await page.locator('body').innerText()).slice(0,2000), errors); throw e; });
     await page.locator('input[type=file][accept*="pdf"]').setInputFiles({ name: 'qa.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7\n%%EOF') });
     await page.getByRole('button', { name: 'qa.pdf · Descargar' }).waitFor();
     assert.equal(await page.getByText('URL del PDF', { exact: true }).count(), 0);
    } else {
     await page.goto(`${process.env.CLIENT_URL || 'http://127.0.0.1:5197'}/cuenta`);
     await page.getByRole('button', { name: /Ver detalle/ }).click();
     const download = page.waitForEvent('download');
     await page.getByRole('button', { name: 'Descargar PDF', exact: true }).click();
     assert.equal((await download).suggestedFilename(), 'qa.pdf');
    }
    await page.screenshot({ path: path.join(output, `${portal}-${width}.png`) });
    assert.deepEqual(errors, []);
    results.push({ portal, width, passed: true }); await page.close();
   }
  }
  fs.writeFileSync(path.join(output, 'verification.json'), JSON.stringify(results, null, 2)); console.log(JSON.stringify(results));
 } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
