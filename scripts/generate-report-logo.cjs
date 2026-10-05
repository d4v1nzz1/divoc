// Rasterize the existing official SVG for Excel, which does not support SVG media.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
(async()=>{
 const root=path.resolve(__dirname,'..'),source=fs.readFileSync(path.join(root,'apps/divoc-ops/public/divoc-wordmark.svg'));
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:700,height:180},deviceScaleFactor:1});
  await page.setContent('<style>body{margin:0}img{width:694px;height:176px}</style><img src="data:image/svg+xml;base64,'+source.toString('base64')+'">');
  await page.locator('img').evaluate(img=>img.decode());
  const png=await page.locator('img').screenshot({omitBackground:true});
  fs.writeFileSync(path.join(root,'apps/divoc-api/src/assets/report-excel-logo.ts'),'// Generated from official divoc-wordmark.svg by scripts/generate-report-logo.cjs\n// Source SHA-256: '+crypto.createHash('sha256').update(source).digest('hex')+'\nexport const REPORT_EXCEL_LOGO = "'+png.toString('base64')+'"\n');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
