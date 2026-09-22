// API interception makes both local and --production browser checks non-destructive.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const production = process.argv.includes('--production');
const base = production ? 'https://ops.cdivoc.com' : 'http://localhost:5188';
fs.mkdirSync('.logs/talent-delete', { recursive: true });
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    for (const width of [1440, 390, 320]) {
      const users = ['admin', 'coordinador', 'driver'].map((role, i) => ({
        id: `11111111-1111-4111-8111-11111111111${i}`, name: `Equipo ${role}`, email: `${role}@example.test`,
        role, active: true, lastLogin: null, profilePhoto: null, driverId: null, driver: null,
      }));
      const page = await browser.newPage({ viewport: { width, height: 1000 } });
      let deletes = 0, reject = true;
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(user => {
        localStorage.setItem('divoc_user', JSON.stringify(user)); localStorage.setItem('divoc_token', 'fixture');
      }, users[0]);
      await page.route('**/socket.io/**', route => route.abort());
      await page.routeWebSocket('**/*', ws => ws.close());
      await page.route('**/api/**', async route => {
        const req = route.request(), path = new URL(req.url()).pathname;
        if (path === '/api/auth/me') return route.fulfill({ json: { user: users[0] } });
        if (req.method() === 'DELETE') {
          deletes++;
          assert.equal(req.postDataJSON().confirmationEmail, 'coordinador@example.test');
          if (reject) return route.fulfill({ status: 409, json: { error: 'Esta cuenta tiene documentos. Desactive su acceso.' } });
          users.splice(1, 1);
          return route.fulfill({ json: { deleted: true } });
        }
        if (path === '/api/internal-users') return route.fulfill({ json: { data: users, meta: { total: users.length } } });
        return route.fulfill({ json: { data: [], meta: { total: 0 }, unreadCount: 0 } });
      });
      await page.goto(`${base}/choferes`);
      await page.getByRole('button', { name: 'Talento', exact: true }).click();
      const talent = page.getByRole('dialog', { name: 'Talento', exact: true });
      assert(await talent.getByRole('button', { name: 'Eliminar cuenta de Equipo admin', exact: true }).isDisabled());
      const openDelete = () => talent.getByRole('button', { name: 'Eliminar cuenta de Equipo coordinador', exact: true }).click();
      await openDelete();
      const confirm = page.getByRole('alertdialog');
      const submit = confirm.getByRole('button', { name: 'Eliminar definitivamente' });
      assert(await submit.isDisabled());
      await confirm.getByRole('textbox').fill('wrong@example.test');
      assert(await submit.isDisabled());
      await confirm.getByRole('button', { name: 'Cancelar' }).click();
      assert.equal(deletes, 0);
      await openDelete();
      await confirm.getByRole('textbox').fill('coordinador@example.test');
      await submit.click();
      await confirm.getByRole('alert').waitFor();
      assert.equal(deletes, 1);
      assert.equal(await confirm.evaluate(el => el.scrollWidth > el.clientWidth), false);
      await page.screenshot({ path: `.logs/talent-delete/${production ? 'production' : 'local'}-${width}.png` });
      reject = false;
      await submit.click();
      await talent.getByRole('status').filter({ hasText: 'eliminada' }).waitFor();
      assert.equal(await talent.getByRole('button', { name: 'Eliminar cuenta de Equipo coordinador', exact: true }).count(), 0);
      assert.equal(deletes, 2);
      assert.deepEqual(errors, []);
      await page.close();
      console.log(JSON.stringify({ width, selfBlocked: true, confirmation: true, cancel: true, conflict: true, deletion: true, errors }));
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
