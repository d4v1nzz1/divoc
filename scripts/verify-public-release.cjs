// Synthetic browser requests only. The same checks may read production assets with API writes intercepted.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..'), out = path.join(root, '.logs/public-release');
const origin = process.env.PUBLIC_REVIEW_URL || 'https://cdivoc.test';
const locales = ['es-MX', 'en-US', 'fr-FR', 'de-DE', 'zh-TW', 'zh-CN'];
const vehicle = { id: 'b2148c18-dcca-4d94-adc9-506bedcb3e54', category: 'suv', brand: 'Chevrolet', model: 'Suburban Shark', year: 2026, color: 'Gris', capacity: 6, photoUrl: null, publicName: 'Chevrolet Suburban', publicSize: 'full_size', luggageCapacity: 4 };
const color = ['Gris', 'Gray', 'Gris', 'Grau', '灰色', '灰色'];
async function session(browser, locale, width, height = 900) {
  const page = await browser.newPage({ viewport: { width, height }, locale, reducedMotion: 'reduce' });
  const events = [], requests = [], errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route(origin + '/**', async route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/public/fleet') return route.fulfill({json: {vehicles:[vehicle]}});
    if (url.pathname === '/api/public/analytics') { events.push(route.request().postDataJSON()); return route.fulfill({status:204}); }
    if (url.pathname === '/api/public/reservation-requests') {
      requests.push(route.request().postDataJSON());
      await new Promise(resolve => setTimeout(resolve, 250));
      return route.fulfill({json:{request:{folio:'SOL-SYNTHETIC-REVIEW',status:'received'}}});
    }
    if (url.pathname.startsWith('/api/')) return route.fulfill({json:{suggestions:[]}});
    if (origin !== 'https://cdivoc.test') return route.continue();
    const file = path.join(root,'apps/cdivoc-web/dist',url.pathname === '/' ? 'index.html' : url.pathname);
    return route.fulfill({path:file, contentType:{'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg'}[path.extname(file)]});
  });
  await page.goto(origin);
  await page.evaluate(() => document.fonts.ready);
  return {page,events,requests,errors};
}
async function toggleLocale(page, locale, width) {
  if (width < 1280) await page.locator('header button[aria-controls="menu-movil"]').click();
  await page.locator('header select:visible').selectOption(locale);
  if (width < 1280) await page.locator('header button[aria-controls="menu-movil"]').click();
}
(async () => {
  fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({channel:'chrome',headless:true});
  const checked=[];
  try {
    for(const [idx,locale] of locales.entries()) {
      for(const width of [390,1440]) {
        const {page,events,requests,errors}=await session(browser,locale,width);
        assert.equal(await page.locator('#preguntas details').count(),9);
        assert.ok((await page.locator('#flotilla').innerText()).includes(color[idx]));
        assert.ok(!(await page.locator('#flotilla').innerText()).includes('Shark'));
        assert.equal(await page.locator('#partners').count(),0);
        await page.locator('#flotilla .divoc-fleet__details a').click();
        await page.locator('#servicios a').nth(1).click();
        await page.locator('#reserva-origen').fill('Hotel Sintético');
        await page.locator('#reserva-destino').fill('Aeropuerto Sintético');
        const day = new Date(Date.now()+10*86400000).toISOString().slice(0,10);
        await page.locator('#reserva-fecha').fill(day);
        await page.locator('#reserva-hora').fill('10:00');
        await page.locator('#reserva-regreso').check();
        assert.equal(await page.locator('#reserva-regresoOrigen').inputValue(),'Aeropuerto Sintético');
        assert.equal(await page.locator('#reserva-regresoDestino').inputValue(),'Hotel Sintético');
        await page.locator('#reserva-regresoFecha').fill(day);
        await page.locator('#reserva-regresoHora').fill('09:00');
        await page.locator('#reservar button[type="submit"]').click();
        assert.equal(await page.locator('#reserva-regresoFecha').getAttribute('aria-invalid'),'true');
        await page.locator('#reserva-regresoHora').fill('19:00');
        await page.locator('#reserva-regresoDestino').fill('Hotel de regreso');
        await toggleLocale(page,locale==='en-US'?'es-MX':'en-US',width);
        assert.equal(await page.locator('#reserva-regresoDestino').inputValue(),'Hotel de regreso');
        await toggleLocale(page,locale,width);
        await page.locator('#reservar button[type="submit"]').click();
        await page.locator('#reserva-nombre').fill('Persona Sintética');
        await page.locator('#reserva-telefono').fill('+526565550100');
        await page.locator('#reserva-email').fill('synthetic@example.invalid');
        await page.locator('#reservar button[type="submit"]').click();
        assert.ok((await page.locator('#reservation-live-summary').innerText()).includes('Hotel de regreso'));
        assert.ok((await page.locator('#reservation-live-summary').innerText()).includes(color[idx]));
        assert.ok(await page.locator('#reservar a[href^="mailto:"]').isVisible());
        const footer = page.locator('#reservar form > div.lg\\:col-start-1');
        assert.ok((await footer.innerText()).length>100);
        if(locale==='es-MX') await page.locator('#reservar').screenshot({path:path.join(out,`review-${width}.png`)});
        await page.locator('#reservar button[type="submit"]').evaluate(el => {el.click();el.click();});
        await page.locator('#reservar').getByText('SOL-SYNTHETIC-REVIEW',{exact:false}).waitFor();
        assert.equal(requests.length,1,'Double click must not submit twice');
        const sent=requests[0];assert.equal(sent.segments.length,2);assert.equal(sent.segments[1].dropoff,'Hotel de regreso');
        assert.ok(Date.parse(sent.segments[1].scheduledAt)>Date.parse(sent.segments[0].scheduledAt));
        assert.ok((await page.locator('#reservar aside').innerText()).includes('Hotel de regreso'));
        assert.equal(events.filter(e=>e.event==='request_success').length,1);
        for(const event of events) assert.deepEqual(Object.keys(event).sort(),['event','locale']);
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
        assert.deepEqual(errors,[]);checked.push({locale,width,roundTrip:true,duplicatePrevention:true,analytics:true});
        await page.close();
      }
    }
    for(const locale of locales) for(const [width,height] of [[320,667],[390,844],[1366,768]]) {
      const {page,errors}=await session(browser,locale,width,height);
      const box=await page.locator('#inicio a[href="#reservar"]').boundingBox();
      assert.ok(box.y+box.height<=height,`${locale}/${width}: hero CTA below fold`);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      await page.keyboard.press('Tab');
      assert.ok(await page.evaluate(()=>document.activeElement?.tagName==='A'));
      if(locale==='es-MX'&&width!==320) await page.screenshot({path:path.join(out,`hero-${width}.png`)});
      if(locale==='es-MX'&&width===1366) await page.screenshot({path:path.join(out,'full-desktop.png'),fullPage:true});
      if(locale==='es-MX'&&width===390) await page.screenshot({path:path.join(out,'full-mobile.png'),fullPage:true});
      assert.deepEqual(errors,[]);checked.push({locale,width,height,hero:true});await page.close();
    }
    fs.writeFileSync(path.join(out,'verification.json'),JSON.stringify({origin,api:'intercepted synthetic requests; no external email',checked},null,2));
    console.log(`PASS: ${checked.length} browser scenarios, six languages, round trip, preserved data, double click, summary, email-document request, privacy-safe events, hero and keyboard.`);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
