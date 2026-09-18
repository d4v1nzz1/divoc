// Requires the local ops server, Chrome and Playwright (or PLAYWRIGHT_MODULE).
// All API data and Google map interactions use synthetic fixtures.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const production = process.argv.includes('--production');
const origin = production ? 'https://ops.cdivoc.com' : 'http://localhost:5173';

const mockSdk = `(() => {
  class Map {
    constructor(container) { this.container = container; container.style.background = '#dce8df'; }
    setOptions() {} fitBounds() {}
    addListener(name, fn) {
      const listener = () => fn({latLng: { lat: () => 31.755, lng: () => -106.485 }});
      this.container.addEventListener(name, listener);
      this.container.dataset.clickReady = 'true';
      return {remove: () => this.container.removeEventListener(name, listener)};
    }
  }
  class Polyline { constructor(options) { window.testPaths.push(options.path); } setMap() {} }
  class LatLngBounds { constructor() { this.points=[]; } extend(p) { this.points.push(p); } isEmpty() { return !this.points.length; } }
  class AdvancedMarkerElement { constructor(options) { Object.assign(this, options); } addListener() {} }
  window.testPaths=[];
  window.google={maps:{Map,Polyline,LatLngBounds,marker:{AdvancedMarkerElement},
    importLibrary:async()=>({Map,AdvancedMarkerElement,ColorScheme:{LIGHT:'LIGHT',DARK:'DARK'}}),
    event:{addListenerOnce(map,name,fn){ const timer=setTimeout(fn,10); return {remove(){clearTimeout(timer)}}; }}
  }};
  window.__divocGoogleMapsReady();
})();`;

(async () => {
  fs.mkdirSync('.logs', { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    for (const width of [1440, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 1000 } });
      const errors = [], writes = [];
      let failSave = true, routeCalls = 0;
      const trip = {
        id: '8b52a7f2-39ce-4b36-9eb6-26f4fc783fc1', folio: 'RSV-TEST-MANUAL',
        passengerName: 'Prueba de puntos', pickup: 'Acceso privado sin registro', dropoff: 'Patio de visitantes',
        pickupLat: null, pickupLng: null, dropoffLat: 31.72, dropoffLng: -106.39,
        status: 'assigned', operationalStatus: 'assigned', scheduledAt: new Date().toISOString(),
        passengers: 1, luggage: 0, channel: 'phone', driver: null, vehicle: null,
      };
      page.on('pageerror', error => { errors.push(error.message); console.error('Page error:', error.message); });
      page.on('console', message => { if (message.type() === 'error') console.error('Browser:', message.text()); });
      await page.addInitScript(() => {
        localStorage.setItem('divoc_token', 'synthetic');
        localStorage.setItem('divoc_user', JSON.stringify({ id: 'ops-test', role: 'ops', name: 'Prueba local', email: 'test@example.invalid' }));
      });
      await page.route('**/socket.io/**', route => route.abort());
      await page.routeWebSocket('**/*', ws => ws.close());
      await page.route('https://maps.googleapis.com/maps/api/js?**', route => route.fulfill({ contentType: 'application/javascript', body: mockSdk }));
      await page.route('**/api/**', route => {
        const req = route.request(), url = new URL(req.url());
        if (url.origin !== origin) return route.fallback();
        if (url.pathname.endsWith('/endpoints')) {
          writes.push(req.postDataJSON());
          if (failSave) return route.fulfill({ status: 503, json: { error: 'No se pudo guardar. Reintenta.' } });
          for (const [endpoint, point] of Object.entries(req.postDataJSON())) {
            trip[endpoint + 'Lat'] = point.lat; trip[endpoint + 'Lng'] = point.lng;
          }
          return route.fulfill({ status: 204 });
        }
        if (url.pathname === '/api/public/maps/config') return route.fulfill({ json: { available: true, browserKey: 'fixture', mapId: 'DEMO_MAP_ID' } });
        if (url.pathname === `/api/routes/reservations/${trip.id}`) {
          routeCalls++;
          if (trip.pickupLat === null) return route.fulfill({ status: 422, json: { error: 'Faltan coordenadas de origen' } });
          return route.fulfill({ json: {
            reservationId: trip.id, phase: 'planned', distanceMeters: 8000, durationSeconds: 900,
            path: [{ lat: trip.pickupLat, lng: trip.pickupLng }, { lat: trip.dropoffLat, lng: trip.dropoffLng }],
            trail: [], routePlan: null,
          } });
        }
        if (url.pathname === '/api/reservations') {
          const data = url.searchParams.get('status') === 'assigned' ? [trip] : [];
          return route.fulfill({ json: { data, meta: { page: 1, total: data.length, totalPages: 1 } } });
        }
        if (url.pathname === `/api/reservations/${trip.id}`) return route.fulfill({ json: { reservation: trip } });
        if (url.pathname.endsWith('/events')) return route.fulfill({ json: { events: [] } });
        return route.fulfill({ json: { data: [], notifications: [], unreadCount: 0 } });
      });
      await page.goto(`${origin}/operaciones`);
      if (width < 1024) await page.getByRole('button', { name: /Cola \(/ }).click();
      await page.getByRole('button', { name: /RSV-TEST-MANUAL.*Prueba de puntos/ }).click();
      await page.getByRole('button', { name: 'Asignar puntos manualmente', exact: true }).click();
      const save = page.getByRole('button', { name: 'Guardar puntos', exact: true });
      assert(await save.isDisabled());
      assert.deepEqual(errors, []);
      await page.getByLabel('Origen: latitud', { exact: true }).fill('91');
      await page.getByLabel('Origen: longitud', { exact: true }).fill('-106.485');
      assert(await save.isDisabled());
      await page.locator('[aria-label="Mapa para asignar origen y destino"][data-click-ready="true"]').click();
      await page.waitForFunction(() => document.querySelector('[aria-label="Origen: latitud"]').value === '31.7550000');
      assert.equal(await page.getByLabel('Origen: latitud', { exact: true }).inputValue(), '31.7550000');
      await save.click();
      await page.getByText('No se pudo guardar. Reintenta.', { exact: true }).waitFor();
      assert.equal(await page.getByLabel('Origen: latitud', { exact: true }).inputValue(), '31.7550000');
      failSave = false;
      await save.click();
      await page.getByRole('button', { name: 'Ajustar puntos en el mapa' }).waitFor();
      assert.deepEqual(writes.at(-1), { pickup: { lat: 31.755, lng: -106.485 } });
      assert.equal(trip.pickup, 'Acceso privado sin registro');
      assert.equal(trip.dropoff, 'Patio de visitantes');
      await page.waitForFunction(() => window.testPaths.length > 0);
      assert(routeCalls >= 2, 'Route must recompute after saving endpoints');
      await page.getByRole('button', { name: 'Ajustar puntos en el mapa' }).click();
      await page.getByRole('button', { name: 'Destino', exact: true }).click();
      await page.getByLabel('Destino: latitud', { exact: true }).fill('31.73');
      await page.getByLabel('Destino: longitud', { exact: true }).fill('-106.40');
      await save.click();
      await page.getByRole('button', { name: 'Ajustar puntos en el mapa' }).waitFor();
      assert.deepEqual(writes.at(-1), { dropoff: { lat: 31.73, lng: -106.40 } });
      await page.getByRole('button', { name: 'Ajustar puntos en el mapa' }).click();
      await page.getByLabel('Origen: latitud', { exact: true }).fill('30');
      await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
      assert.equal(writes.length, 3, 'Cancel must not write');
      await page.getByRole('button', { name: 'Ajustar puntos en el mapa' }).click();
      assert.equal(await page.getByLabel('Origen: latitud', { exact: true }).inputValue(), '31.755');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      await page.screenshot({ path: `.logs/route-endpoints-${production ? 'production-' : ''}${width}.png`, fullPage: true });
      assert.deepEqual(errors, []);
      await page.close();
      console.log(`Passed ${width}px: map selection, partial save, unchanged labels, retry, cancellation and route refresh.`);
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
