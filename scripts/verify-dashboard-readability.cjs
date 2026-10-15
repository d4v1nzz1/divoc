// Run against local Ops. API fixtures exist only inside isolated browser contexts.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const origin = process.env.OPS_REVIEW_ORIGIN || 'http://127.0.0.1:5173';
const out = path.resolve(__dirname, '../tmp/roboto-review');
const at = (date, hour = '09:00') => `${date}T${hour}:00-06:00`;
const events = [
  { id: 'reservation-1', kind: 'reservation', title: 'Traslado ejecutivo · María Hernández', detail: 'Aeropuerto Internacional de Ciudad Juárez → Centro de convenciones · 3 pasajeros', startAt: at('2026-10-15'), endAt: at('2026-10-15', '10:30'), status: 'confirmed', href: '/reservaciones?open=reservation-1', allDay: false },
  { id: 'invoice-1', kind: 'invoice_due', title: 'Factura DIV-2026-1045 · Cliente corporativo', detail: 'Saldo pendiente: $18,500.00 MXN', startAt: at('2026-10-15', '12:00'), status: 'overdue', amount: '18500.00', currency: 'MXN', href: '/facturacion?open=invoice-1', allDay: true },
  { id: 'collection-1', kind: 'cxc_collection', title: 'Cobro programado · Servicios de octubre', detail: 'Seguimiento de cuenta · $1,250.00 USD', startAt: at('2026-10-15', '13:00'), status: 'scheduled', amount: '1250.00', currency: 'USD', href: '/reservaciones?open=collection-1', allDay: false },
  { id: 'patrimonial-1', kind: 'patrimonial', title: 'Mantenimiento preventivo · DIV-104', detail: 'Inspección de frenos y servicio de aceite', startAt: at('2026-10-15'), endAt: at('2026-10-17', '18:00'), status: 'in_maintenance', href: '/divoc-patrimonial?open=patrimonial-1', allDay: true },
  { id: 'reservation-2', kind: 'reservation', title: 'Reunión de dirección · Regreso al aeropuerto', detail: 'Hotel ejecutivo → Aeropuerto', startAt: at('2026-10-16', '17:00'), status: 'assigned', href: '/reservaciones?open=reservation-2', allDay: false },
  { id: 'november-1', kind: 'reservation', title: 'Servicio de noviembre', startAt: at('2026-11-01'), status: 'confirmed', href: '/reservaciones?open=november-1', allDay: false },
];
const user = { id: 'visual-test', name: 'Administración DIVOC', email: 'review@example.invalid', role: 'admin' };
const kpis = {
  revenue: { today: '18500', thisWeek: '98500', thisMonth: '428750' },
  fleet: { available: 12, inService: 8, maintenance: 2, inactive: 0, total: 22 },
  drivers: { available: 10, busy: 8, offDuty: 3, vacation: 1, total: 22 },
  reservations: { scheduledToday: 24, pending: 4, confirmed: 8, assigned: 6, inProgress: 3, completedToday: 9, cancelledToday: 1,
    upcoming: [0, 1, 2].map(i => ({ id: `r-${i}`, folio: `RSV-${100 + i}`, passengerName: ['María Hernández', 'Carlos Rodríguez', 'Alejandra Fernández'][i], pickup: 'Aeropuerto Internacional de Ciudad Juárez', dropoff: 'Hotel ejecutivo · Centro de la ciudad', scheduledAt: at('2026-10-15', `${10 + i}:30`), status: 'confirmed', driver: { id: 'd', name: 'José Ramírez' } })) },
};

async function assertLayout(page) {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'page must not overflow horizontally');
  assert.equal(await page.locator('main.ops-workspace').evaluate(el => el.scrollWidth > el.clientWidth), false, 'workspace must not overflow horizontally');
  const typography = await page.locator('body').evaluate(el => ({ font: getComputedStyle(el).fontFamily, size: getComputedStyle(el).fontSize }));
  assert.match(typography.font, /Roboto/);
  assert.equal(typography.size, '16px');
  assert.equal(await page.evaluate(() => document.fonts.check('400 16px Roboto', 'ÁÉÍÓÚ ñ $')), true);
  const small = await page.locator('#business-calendar').evaluate(root => [...root.querySelectorAll('*')].filter(el =>
    el.children.length === 0 && el.textContent.trim() && el.getBoundingClientRect().width > 0 && parseFloat(getComputedStyle(el).fontSize) < 14
  ).map(el => el.textContent));
  assert.deepEqual(small, [], 'visible calendar information must be at least 14px');
}

async function captureCalendar(page, calendar, filename) {
  // The app scrolls inside main; element screenshots taller than that viewport
  // contain clipped blank areas. Capture the actual visible UI instead.
  await calendar.evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
  await page.screenshot({ path: path.join(out, filename) });
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const results = [];
  try {
    for (const width of [1440, 768, 390, 320]) {
      const context = await browser.newContext({ viewport: { width, height: 1000 }, timezoneId: 'America/Denver' });
      const page = await context.newPage();
      const errors = [], ranges = [];
      let failCalendar = false;
      page.setDefaultTimeout(30000);
      page.on('pageerror', e => errors.push(e.message));
      await page.clock.setFixedTime(new Date(at('2026-10-15')));
      await page.addInitScript(u => {
        localStorage.setItem('divoc_token', 'browser-test-only');
        localStorage.setItem('divoc_user', JSON.stringify(u));
        localStorage.setItem('divoc_sidebar_collapsed', matchMedia('(max-width: 1023px)').matches ? '1' : '0');
      }, user);
      await page.route('**/socket.io/**', r => r.abort());
      await page.routeWebSocket('**/socket.io/**', socket => socket.close());
      await page.route('**/api/**', async route => {
        const url = new URL(route.request().url());
        if (url.pathname === '/api/dashboard/kpis') return route.fulfill({ json: kpis });
        if (url.pathname === '/api/dashboard/today') return route.fulfill({ json: {
          afterHoursTrips: [], morningTrips: [], afternoonTrips: [],
          alerts: { auto: [], manual: [] }, kpis: { pendingCollectionCount: 0 },
        } });
        if (url.pathname === '/api/dashboard/calendar') {
          const from = url.searchParams.get('from'), to = url.searchParams.get('to');
          ranges.push({ from, to });
          if (failCalendar) return route.fulfill({ status: 503, json: { error: 'Prueba de recuperación' } });
          const filtered = events.filter(e => e.startAt.slice(0, 10) <= to && (e.endAt || e.startAt).slice(0, 10) >= from);
          const counts = Object.fromEntries(['reservation', 'invoice_due', 'cxc_collection', 'patrimonial'].map(k => [k, filtered.filter(e => e.kind === k).length]));
          return route.fulfill({ json: { events: filtered, counts } });
        }
        if (url.pathname === '/api/auth/me') return route.fulfill({ json: { user } });
        return route.fulfill({ json: { data: [], meta: { total: 0, totalPages: 1, openCount: 0, reservationRequestOpenCount: 0 } } });
      });
      await page.goto(origin);
      const calendar = page.locator('#business-calendar');
      await calendar.getByRole('heading', { name: 'Calendario general DIVOC' }).waitFor();
      await calendar.getByText('Actualizando calendario', { exact: true }).waitFor({ state: 'hidden' });
      await page.evaluate(() => document.fonts.ready);
      await assertLayout(page);
      assert.equal(await calendar.getByRole('button', { name: width < 768 ? 'Agenda' : 'Mes', exact: true }).getAttribute('aria-pressed'), 'true');
      await page.screenshot({ path: path.join(out, `dashboard-${width}.png`), fullPage: true });
      await captureCalendar(page, calendar, `calendar-${width}.png`);
      await calendar.getByRole('button', { name: 'Agenda', exact: true }).click();
      await calendar.getByText('María Hernández', { exact: false }).first().waitFor();
      await calendar.getByText('$18,500.00 MXN', { exact: true }).waitFor();
      await calendar.getByText('$1,250.00 USD', { exact: true }).waitFor();
      await calendar.locator('[aria-label="Filtros del calendario"]').getByRole('button', { name: /^Vencimientos/ }).click();
      assert.equal(await calendar.getByText('Factura DIV-2026-1045 · Cliente corporativo', { exact: true }).count(), 0);
      await calendar.locator('[aria-label="Filtros del calendario"]').getByRole('button', { name: /^Vencimientos/ }).click();
      await calendar.getByText('Factura DIV-2026-1045 · Cliente corporativo', { exact: true }).waitFor();
      await calendar.getByRole('button', { name: 'Semana', exact: true }).click();
      await calendar.getByRole('button', { name: 'viernes, 16 de octubre de 2026', exact: true }).click();
      await calendar.getByText('Reunión de dirección · Regreso al aeropuerto', { exact: true }).waitFor();
      // A multi-day intervention remains visible on its second day.
      await calendar.getByText('Mantenimiento preventivo · DIV-104', { exact: true }).waitFor();
      await assertLayout(page);
      await calendar.getByRole('button', { name: 'Semana siguiente', exact: true }).click();
      await calendar.getByText('Día sin compromisos', { exact: true }).waitFor();
      await calendar.getByRole('button', { name: 'Hoy', exact: true }).click();
      await calendar.getByRole('button', { name: 'Mes', exact: true }).click();
      await assertLayout(page);
      await calendar.getByRole('button', { name: 'jueves, 15 de octubre de 2026, 4 eventos', exact: true }).click();
      await calendar.locator('[aria-label="Agenda del día seleccionado"]').getByText('Traslado ejecutivo · María Hernández', { exact: true }).waitFor();
      await captureCalendar(page, calendar, `month-${width}.png`);
      await calendar.getByRole('button', { name: 'Mes siguiente', exact: true }).click();
      await calendar.getByRole('button', { name: 'Agenda', exact: true }).click();
      await calendar.getByText('Servicio de noviembre', { exact: true }).waitFor();
      failCalendar = true;
      await calendar.getByRole('button', { name: 'Mes siguiente', exact: true }).click();
      await calendar.getByRole('alert').waitFor();
      failCalendar = false;
      await calendar.getByRole('button', { name: 'Reintentar', exact: true }).click();
      await calendar.getByRole('alert').waitFor({ state: 'hidden' });
      await calendar.getByText('Sin compromisos en este período', { exact: true }).waitFor();
      await calendar.getByRole('button', { name: 'Hoy', exact: true }).click();
      // Simulate the available width at 200% browser zoom on a 1440px screen.
      if (width === 1440) {
        await page.setViewportSize({ width: 720, height: 500 });
        await assertLayout(page);
        await captureCalendar(page, calendar, 'calendar-zoom-200.png');
      }
      assert.equal(await page.locator('a[href="/reservaciones?open=r-0"]').count() > 0, true);
      const eventNavigation = page.waitForURL('**/reservaciones?open=reservation-1');
      await calendar.getByRole('button', { name: /Reservaciones Traslado ejecutivo/ }).click();
      await eventNavigation;
      await page.goto(`${origin}/?calendarDate=2026-11-01`);
      await page.locator('#business-calendar').getByText('Servicio de noviembre', { exact: true }).first().waitFor();
      await assertLayout(page);
      const fontFailures = await page.evaluate(() => performance.getEntriesByType('resource').filter(e => /fonts\.(googleapis|gstatic)\.com/.test(e.name)).map(e => e.name));
      assert.deepEqual(fontFailures, [], 'font assets must be self-hosted');
      assert.deepEqual(errors, []);
      assert(ranges.some(r => r.from === '2026-10-11' && r.to === '2026-10-17'), 'week requests its actual range');
      assert(ranges.some(r => r.from === '2026-11-01' && r.to === '2026-11-30'), 'agenda requests its month');
      results.push({ width, passed: true, calendarRequests: ranges.length });
      await context.close();
    }
    fs.writeFileSync(path.join(out, 'browser-results.json'), JSON.stringify(results, null, 2));
    console.log(JSON.stringify(results, null, 2));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
