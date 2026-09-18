// Build @divoc/passenger first. Requires Playwright (or PLAYWRIGHT_MODULE), Chrome, and Docker.
// All passenger data is synthetic. --real-google also checks tiles using the public browser config.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const origin = 'https://pasajero.cdivoc.com';
const token = 'a'.repeat(64);
const production = process.argv.includes('--production');
const config = { available: true, browserKey: 'test-key', mapId: 'DEMO_MAP_ID' };
const trip = {
  folio: 'RSV-DEMO-000001', passengerName: 'Pasajero de prueba', status: 'in_progress',
  scheduledAt: '2026-09-18T17:00:00Z', passengers: 1, luggage: 0, notes: null, cancellationReason: null,
  pickup: 'Parque Central, Ciudad Juárez', pickupLat: 31.691, pickupLng: -106.422,
  dropoff: 'Aeropuerto Internacional de Ciudad Juárez', dropoffLat: 31.636, dropoffLng: -106.429,
  driver: { name: 'Conductor de prueba' },
  vehicle: { brand: 'Nissan', model: 'Sentra', plate: 'DEMO-001', color: 'Gris', capacity: 3 },
};
const route = {
  path: [{ lat: trip.pickupLat, lng: trip.pickupLng }, { lat: 31.67, lng: -106.425 }, { lat: trip.dropoffLat, lng: trip.dropoffLng }],
  distanceMeters: 8300, durationSeconds: 1020, driverLocation: null, trail: [],
};

// Check the actual Caddy adapter output, including the two hostnames and API target.
const adapted = JSON.parse(execFileSync('docker', ['run', '--rm', '-v', `${root}/docker/Caddyfile.prod:/etc/caddy/Caddyfile:ro`,
  '-e', 'ACME_EMAIL=validation@example.com', 'caddy:2', 'caddy', 'adapt', '--config', '/etc/caddy/Caddyfile'], { encoding: 'utf8' }));
const hostRoute = adapted.apps.http.servers.srv0.routes.find(item => item.match?.some(match => match.host?.includes('pasajero.cdivoc.com')));
assert(hostRoute.match.some(match => match.host?.includes('pasajeros.cdivoc.com')));
function findMapHandler(value) {
  if (!value || typeof value !== 'object') return null;
  if (value.match?.some(match => match.path?.includes('/api/public/maps/config'))) return value;
  return Object.values(value).map(findMapHandler).find(Boolean);
}
assert(JSON.stringify(findMapHandler(hostRoute)).includes('divoc-api:3000'), 'Passenger map config must reach the API');

const mockSdk = `
(() => {
window.mapChecks = { fits: 0, paths: [], options: null };
class Map {
  constructor(container, options) { window.mapChecks.options = options; container.textContent = 'Mapa de prueba'; }
  setOptions() {}
  fitBounds() { window.mapChecks.fits++; }
}
class Polyline { constructor(options) { window.mapChecks.paths.push(options.path); } setMap() {} }
class LatLngBounds { constructor() { this.points = []; } extend(point) { this.points.push(point); } isEmpty() { return !this.points.length; } }
class AdvancedMarkerElement { constructor(options) { Object.assign(this, options); } }
window.google = { maps: { Map, Polyline, LatLngBounds, marker: { AdvancedMarkerElement },
  importLibrary: async () => ({ Map, AdvancedMarkerElement, ColorScheme: { LIGHT: 'LIGHT', DARK: 'DARK' } }),
  event: { addListenerOnce(map, name, callback) { const timer = setTimeout(callback, 100); return { remove() { clearTimeout(timer); } }; } }
} };
window.__divocGoogleMapsReady();
})();
`;

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const output = path.join(root, '.logs/passenger-map', String(Date.now()));
  fs.mkdirSync(output, { recursive: true });
  try {
    async function setup({ configFailure = false, scriptFailure = false, routeFailure = false, realConfig = null } = {}) {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'es-MX' });
      page.setDefaultTimeout(10000);
      await page.addInitScript(() => localStorage.setItem('divoc.locale', 'es-MX'));
      const errors = [];
      page.on('pageerror', error => { errors.push(error.message); console.error('Page error:', error.message); });
      let configCalls = 0, scriptCalls = 0;
      await page.route(`${origin}/**`, async request => {
        const pathname = new URL(request.request().url()).pathname;
        if (pathname === '/api/public/maps/config') {
          configCalls++;
          if (configFailure && configCalls === 1) return request.fulfill({ contentType: 'text/html', body: '<html>SPA fallback</html>' });
          return request.fulfill({ json: realConfig || config });
        }
        if (pathname.endsWith('/route')) {
          if (routeFailure) return request.fulfill({ status: 503, json: { error: 'Temporarily unavailable' } });
          // Exercise arrival of the route after map initialization.
          await new Promise(resolve => setTimeout(resolve, 700));
          return request.fulfill({ json: route });
        }
        if (pathname === `/api/public/passenger/${token}`) return request.fulfill({ json: trip });
        if (pathname.startsWith('/api/') || pathname.startsWith('/socket.io/')) return request.abort();
        if (production) return request.continue();
        const file = pathname.startsWith('/viaje/') ? 'index.html' : pathname.slice(1);
        const local = path.join(root, 'apps/divoc-passenger/dist', file);
        if (!fs.existsSync(local)) return request.fulfill({ status: 404, body: '' });
        return request.fulfill({ path: local, contentType: file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.svg') ? 'image/svg+xml' : 'text/html' });
      });
      if (!realConfig) await page.route('https://maps.googleapis.com/maps/api/js?**', request => {
        scriptCalls++;
        return scriptFailure && scriptCalls === 1 ? request.abort() : request.fulfill({ contentType: 'application/javascript', body: mockSdk });
      });
      await page.goto(`${origin}/viaje/${token}`);
      return { page, errors, counts: () => ({ configCalls, scriptCalls }) };
    }

    const first = await setup({ configFailure: true });
    await first.page.getByText('El mapa no está disponible en este momento.', { exact: true }).waitFor();
    assert.equal(await first.page.getByText('La línea dorada', { exact: false }).count(), 0);
    const fallback = first.page.locator('.workspace-route');
    assert((await fallback.boundingBox()).height < 680, 'Failure must not leave an empty map canvas');
    const external = new URL(await first.page.getByRole('link', { name: 'Abrir en Google Maps' }).getAttribute('href'));
    assert.equal(external.searchParams.get('origin'), `${trip.pickupLat},${trip.pickupLng}`);
    await fallback.screenshot({ path: path.join(output, 'mobile-fallback.png') });
    await first.page.getByRole('button', { name: 'Reintentar', exact: true }).click();
    await first.page.getByRole('button', { name: 'Ver trayecto' }).waitFor();
    await first.page.getByText('8.3 km · 17 min aprox.').waitFor();
    assert.equal(first.counts().configCalls, 2);
    assert.equal(await first.page.evaluate(() => window.mapChecks.options.gestureHandling), 'cooperative');
    assert.equal(await first.page.evaluate(() => window.mapChecks.options.colorScheme), 'DARK');
    const fits = await first.page.evaluate(() => window.mapChecks.fits);
    await first.page.getByRole('button', { name: 'Ver trayecto' }).click();
    await first.page.waitForFunction(count => window.mapChecks.fits > count, fits);
    assert.equal(await first.page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    assert.deepEqual(first.errors, []);
    await first.page.close();

    const scriptRetry = await setup({ scriptFailure: true });
    await scriptRetry.page.getByRole('button', { name: 'Reintentar', exact: true }).click();
    await scriptRetry.page.getByRole('button', { name: 'Ver trayecto' }).waitFor();
    assert.equal(scriptRetry.counts().scriptCalls, 2, 'Retry must request a new script after failure');
    assert.deepEqual(scriptRetry.errors, []);
    await scriptRetry.page.close();

    const delayed = await setup();
    await delayed.page.getByRole('button', { name: 'Ver trayecto' }).waitFor();
    await delayed.page.getByText('8.3 km · 17 min aprox.').waitFor();
    await delayed.page.waitForFunction(() => window.mapChecks.fits >= 2);
    assert(await delayed.page.evaluate(() => window.mapChecks.paths.some(points => points.length === 3)));
    await delayed.page.setViewportSize({ width: 320, height: 740 });
    assert.equal(await delayed.page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    assert.deepEqual(delayed.errors, []);
    await delayed.page.close();

    const partial = await setup({ routeFailure: true });
    await partial.page.getByRole('button', { name: 'Ver trayecto' }).waitFor();
    await partial.page.getByText('No pudimos calcular la ruta vial del servicio.', { exact: true }).waitFor();
    assert.equal(await partial.page.getByText('La línea dorada', { exact: false }).count(), 0);
    assert.deepEqual(partial.errors, []);
    await partial.page.close();

    if (process.argv.includes('--real-google')) {
      const response = await fetch('https://www.cdivoc.com/api/public/maps/config');
      const realConfig = await response.json();
      assert(realConfig.available && realConfig.browserKey);
      const live = await setup({ realConfig });
      await live.page.getByRole('button', { name: 'Ver trayecto' }).waitFor({ timeout: 35000 });
      assert.equal(await live.page.locator('.gm-err-container').count(), 0, 'Google must authorize this origin');
      await live.page.waitForTimeout(1000); // Let Google finish its tile fade before visual evidence.
      await live.page.locator('.workspace-route').screenshot({ path: path.join(output, 'mobile-google-map.png') });
      await live.page.setViewportSize({ width: 1440, height: 1000 });
      await live.page.getByRole('button', { name: 'Ver trayecto' }).click();
      await live.page.waitForTimeout(1000);
      await live.page.screenshot({ path: path.join(output, 'desktop-google-map.png'), fullPage: true });
      assert.deepEqual(live.errors, []);
      await live.page.close();
      console.log('PASS: Google Maps loaded real tiles for the passenger origin with local assets and synthetic trip data.');
    }
    console.log('PASS: Caddy routing, HTML config failure/retry, failed SDK retry, route failure, mobile layout, and recenter.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
