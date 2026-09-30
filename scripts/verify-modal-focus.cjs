// Isolated browser regression using the real shared Modal; no API requests.
// Set PLAYWRIGHT_MODULE when Playwright is installed outside this workspace.
const assert = require('node:assert/strict');
const path = require('node:path');
const { createRequire } = require('node:module');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(__dirname, '..');
const opsRequire = createRequire(path.join(root, 'apps/divoc-ops/package.json'));
const { build } = createRequire(opsRequire.resolve('vite'))('esbuild');

async function main() {
  const source = `
    import React, { StrictMode, useState } from 'react';
    import { createRoot } from 'react-dom/client';
    import Modal from './src/components/ui/Modal';
    function Harness() {
      const [open, setOpen] = useState(false);
      const [busy, setBusy] = useState(false);
      const [email, setEmail] = useState('');
      const [note, setNote] = useState('');
      return <><button onClick={() => setOpen(true)}>Abrir</button>{open &&
        <Modal title="Publicar cotizacion" onClose={() => !busy && setOpen(false)}>
          <label>Correo<input type="email" value={email} onChange={e => setEmail(e.target.value)} /></label>
          <label>Nota<textarea value={note} onChange={e => setNote(e.target.value)} /></label>
          <button onClick={() => setBusy(v => !v)}>{busy ? 'Terminar envio' : 'Simular envio'}</button>
          <button disabled={busy} onClick={() => setOpen(false)}>Cancelar</button>
        </Modal>}</>;
    }
    createRoot(document.getElementById('root')).render(<StrictMode><Harness /></StrictMode>);
  `;
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    for (const mode of ['development', 'production']) {
      const result = await build({
        stdin: { contents: source, loader: 'tsx', resolveDir: path.join(root, 'apps/divoc-ops') },
        bundle: true, write: false, format: 'iife', jsx: 'automatic',
        define: { 'process.env.NODE_ENV': JSON.stringify(mode) },
      });
      for (const width of [390, 1440]) {
        const page = await browser.newPage({ viewport: { width, height: 900 } });
        page.setDefaultTimeout(5000);
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route('**/*', route => route.abort());
        await page.setContent('<html><body><div id="root"></div></body></html>');
        await page.addScriptTag({ content: result.outputFiles[0].text });
        const opener = page.getByRole('button', { name: 'Abrir', exact: true });
        const close = page.getByRole('button', { name: 'Cerrar', exact: true });
        const focused = locator => locator.evaluate(element => document.activeElement === element);
        await opener.click();
        assert.equal(await focused(close), true, 'Initial focus stays on the close button');
        const email = page.getByRole('textbox', { name: 'Correo' });
        await email.click();
        await page.keyboard.type('abc@example.test', { delay: 20 });
        assert.equal(await email.inputValue(), 'abc@example.test');
        assert.equal(await focused(email), true, 'Typing retains focus');
        await page.keyboard.press('Home');
        await page.keyboard.press('ArrowRight');
        await page.keyboard.type('Z', { delay: 20 });
        await page.keyboard.press('Delete');
        assert.equal(await email.inputValue(), 'aZc@example.test', 'Caret stays in place when editing');
        assert.equal(await focused(email), true);
        const note = page.getByRole('textbox', { name: 'Nota' });
        await note.click();
        await page.keyboard.type('Cliente confirma por correo', { delay: 20 });
        assert.equal(await note.inputValue(), 'Cliente confirma por correo');
        assert.equal(await focused(note), true, 'Spaces must not activate Close');
        await page.keyboard.press('Enter');
        await page.keyboard.type('Segunda linea', { delay: 20 });
        assert.equal(await note.inputValue(), 'Cliente confirma por correo\nSegunda linea');
        await close.focus();
        await page.keyboard.press('Shift+Tab');
        const cancel = page.getByRole('button', { name: 'Cancelar' });
        assert.equal(await focused(cancel), true, 'Backward Tab wraps');
        await page.keyboard.press('Tab');
        assert.equal(await focused(close), true, 'Forward Tab wraps');
        await page.getByRole('button', { name: 'Simular envio' }).click();
        await page.keyboard.press('Escape');
        assert.equal(await page.getByRole('dialog').count(), 1, 'Latest busy callback blocks Escape');
        await close.click();
        assert.equal(await page.getByRole('dialog').count(), 1, 'Busy callback blocks close button');
        await close.focus();
        await page.keyboard.press('Shift+Tab');
        assert.equal(await focused(page.getByRole('button', { name: 'Terminar envio' })), true, 'Tab skips disabled controls');
        await page.getByRole('button', { name: 'Terminar envio' }).click();
        await page.keyboard.press('Escape');
        assert.equal(await page.getByRole('dialog').count(), 0, 'Updated callback allows Escape');
        assert.equal(await focused(opener), true, 'Closing restores original focus');
        await opener.click();
        assert.equal(await focused(close), true);
        await cancel.click();
        assert.equal(await focused(opener), true, 'Reopening preserves restoration');
        assert.deepEqual(errors, []);
        console.log('PASS', mode, width, 'typing, caret, multiline, Tab, busy callback, Escape, restore, reopen');
        await page.close();
      }
    }
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
