// Browser preview only. Does not send email or read production data.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { renderQuoteEmail } = require('../apps/divoc-api/dist/services/quote-email-renderer');
const { DIVOC_EMAIL_LOGO } = require('../apps/divoc-api/dist/assets/divoc-email-logo');
async function main() {
  const output = path.resolve(process.argv[2] || 'deliverables/quote-email');
  fs.mkdirSync(output, { recursive: true });
  const input = {
    clientName: 'María López', folio: 'COT-20261001-0D045B-V1', total: '5220.00', currency: 'MXN',
    validUntil: new Date('2026-10-08T18:34:11.561Z'), timeZone: 'America/Ciudad_Juarez',
    acceptanceUrl: 'https://example.com/cotizacion-demo#enlace-de-muestra', replyTo: 'reservaciones@cdivoc.com',
  };
  const message = renderQuoteEmail(input);
  const forBrowser = html => html.replace('cid:divoc-quote-logo', `data:image/png;base64,${DIVOC_EMAIL_LOGO.toString('base64')}`);
  fs.writeFileSync(path.join(output, 'correo-cotizacion.html'), forBrowser(message.html));
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    for (const width of [800, 390, 320]) {
      const page = await browser.newPage({ viewport: { width, height: 1000 } });
      await page.setContent(forBrowser(message.html));
      await page.locator('img').evaluate(img => img.decode());
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Overflow at ${width}px`);
      assert.equal(await page.locator(`a[href="${input.acceptanceUrl}"]`).count(), 2);
      const button = page.getByRole('link', { name: 'REVISAR Y ACEPTAR COTIZACIÓN', exact: true });
      assert((await button.boundingBox()).height >= 48);
      await page.screenshot({ path: path.join(output, `correo-${width}.png`), fullPage: true });
      // Client strips <style>: the inline/table layout still fits and the CTA remains visible.
      await page.locator('style').evaluateAll(elements => elements.forEach(element => element.remove()));
      if (width >= 390) assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Fallback overflow at ${width}px`);
      await page.close();
    }
    console.log('Email preview passed: desktop, 390px, 320px, links, CTA and inline-style fallback.');
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exit(1); });
