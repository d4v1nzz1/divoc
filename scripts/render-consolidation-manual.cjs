// Tool-only dependencies may be supplied without changing application packages.
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
(async () => {
  const { marked } = await import(process.env.MARKED_MODULE || 'marked');
  const root = path.resolve(__dirname, '..');
  const source = fs.readFileSync(path.join(root, 'docs/MANUAL_CONSOLIDACION_TRASLADOS.md'), 'utf8');
  const target = path.join(root, 'apps/divoc-ops/public/manuales/consolidacion-traslados.html');
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const html = '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DIVOC | Manual de consolidación de traslados</title><style>body{font:16px/1.65 system-ui,sans-serif;color:#19263b;max-width:900px;margin:auto;padding:40px 24px}h1,h2,h3{line-height:1.2;break-after:avoid}h1{color:#007e9c}h2{margin-top:2em;border-bottom:1px solid #dbe3e9;padding-bottom:.4em}table{border-collapse:collapse;width:100%;font-size:.95em}th,td{padding:9px;border:1px solid #dbe3e9;text-align:left}th{background:#edf6f8}blockquote{margin:20px 0;border-left:4px solid #007e9c;padding:4px 20px;background:#edf6f8}tr{break-inside:avoid}a{color:#007e9c}@media print{body{font-size:10pt;padding:0}h2{margin-top:1.5em}}@media(max-width:600px){body{padding:24px 14px;font-size:15px}td,th{padding:5px;font-size:12px}}</style><body>' + marked.parse(source) + '</body></html>';
  fs.writeFileSync(target, html);
  if (process.env.PLAYWRIGHT_MODULE) {
    const { chromium } = require(process.env.PLAYWRIGHT_MODULE);
    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    try {
      const page = await browser.newPage();
      await page.goto(pathToFileURL(target).href);
      await page.pdf({ path: path.join(root, 'docs/MANUAL_CONSOLIDACION_TRASLADOS.pdf'), format: 'A4', printBackground: true, margin: { top: '18mm', bottom: '18mm', left: '17mm', right: '17mm' } });
    } finally { await browser.close(); }
  }
  console.log('Manual HTML/PDF rendered from the user manual source.');
})().catch(e => { console.error(e); process.exitCode = 1; });
