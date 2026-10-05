// Built OPS + isolated API fixtures. API authorization itself is tested in learning.test.ts.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),dist=process.env.OPS_DIST,out=path.join(root,'.logs/admin-manuals-browser');
if(!dist)throw Error('OPS_DIST required');
const manuals=JSON.parse(fs.readFileSync(path.join(root,'docs/recursos/manuales-admin/manuales.json'),'utf8'));
const report={cases:[],errors:[],writes:[]};
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 for(const m of manuals)assert(!fs.existsSync(path.join(dist,'manuales',m.slug+'.v1.html')),'Private guide must not be bundled into OPS');
 const server=http.createServer((req,res)=>{const rel=new URL(req.url,'http://localhost').pathname.slice(1);const file=rel&&fs.existsSync(path.join(dist,rel))&&!fs.statSync(path.join(dist,rel)).isDirectory()?rel:'index.html';res.setHeader('Content-Type',file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':'text/html');res.setHeader('X-Frame-Options','DENY');fs.createReadStream(path.join(dist,file)).pipe(res)});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}`;
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
 for(const width of [1440,390])for(const role of ['admin','ops','coordinador']){
  const page=await browser.newPage({viewport:{width,height:1000},acceptDownloads:true,locale:'es-MX'});page.setDefaultTimeout(15000);
  let denied=false,requests=0;page.on('pageerror',e=>report.errors.push(e.message));
  await page.addInitScript(role=>{if(!localStorage.getItem('divoc_user')){localStorage.setItem('divoc_token','synthetic-'+role);localStorage.setItem('divoc_user',JSON.stringify({id:'example',role,name:'Administrador de ejemplo',email:'user@example.invalid'}))}window.revokedManuals=[];const revoke=URL.revokeObjectURL;URL.revokeObjectURL=url=>{window.revokedManuals.push(url);revoke(url)}},role);
  await page.routeWebSocket('**/*',s=>s.close());
  await page.route('**/api/**',route=>{
   const req=route.request(),p=new URL(req.url()).pathname;if(req.method()!=='GET')report.writes.push(p);
   if(p.startsWith('/api/learning/manuals/')){
    requests++;assert.equal(req.headers().authorization,'Bearer synthetic-'+role);
    if(denied||role!=='admin')return route.fulfill({status:403,json:{error:'Forbidden'}});
    const file=p.split('/').pop();assert(manuals.some(m=>file===m.slug+'.v1.html'));
    return route.fulfill({contentType:'text/html;charset=utf-8',headers:{'Cache-Control':'private, no-store'},body:fs.readFileSync(path.join(root,'apps/divoc-api/private/manuals',file))});
   }
   let json={data:[],meta:{total:0,page:1,totalPages:1}};
   if(p==='/api/dashboard/today')json={afterHoursTrips:[],morningTrips:[],afternoonTrips:[],kpis:{},alerts:{auto:[],manual:[]}};
   if(p==='/api/invoice-accounts/clients')json={clients:[]};
   if(p==='/api/invoice-accounts')json={data:[],total:0,page:1,limit:20,summary:[],viewCounts:{all:0,operation:0,closing:0,collection:0,reconciliation:0}};
   return route.fulfill({json});
  });
  await page.goto(base+'/invoice');await page.getByRole('button',{name:'Centro de Aprendizaje',exact:true}).click();
  const modal=page.getByRole('dialog',{name:'Centro de Aprendizaje',exact:true});
  assert.equal(await modal.locator('article').count(),role==='admin'?9:7);assert.equal(requests,0);
  await page.screenshot({path:path.join(out,`catalog-${role}-${width}.png`)});
  for(const manual of manuals){
   const name=manual.title.replace('Manual de Usuario - ','').replace(' · DIVOC','');
   await modal.getByRole('searchbox').fill(name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase());
   if(role!=='admin'){assert.equal(await modal.locator('article').count(),0);continue}
   assert.equal(await modal.locator('article').count(),1);await modal.getByRole('button',{name:'Leer manual: '+name,exact:true}).click();
   const frame=page.frameLocator('iframe');await frame.locator('h1').waitFor();
   await frame.locator('.zoom img').evaluateAll(async imgs=>{imgs.forEach(i=>i.loading='eager');await Promise.all(imgs.map(i=>i.decode()))});
   assert.equal(await frame.locator('.chapter').count(),manual.chapters);assert.equal(await frame.locator('.zoom img').count(),manual.screenshots);
   assert.equal(await frame.locator('html').evaluate(el=>el.scrollWidth>el.clientWidth),false);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   const link=modal.getByRole('link',{name:'Descargar HTML',exact:true});await link.waitFor();assert((await link.getAttribute('href')).startsWith('blob:'));
   assert.deepEqual(await frame.locator('nav a').evaluateAll(ls=>ls.filter(a=>!document.getElementById(a.hash.slice(1))).map(a=>a.hash)),[]);
   await page.screenshot({path:path.join(out,`${manual.slug}-${width}.png`)});
   await frame.locator('a[href="#paso-1"]').first().click();await frame.locator('.zoom').first().click();await frame.locator('dialog[open]').waitFor();await page.keyboard.press('Escape');await frame.locator('dialog[open]').waitFor({state:'hidden'});assert(await modal.isVisible());
   await frame.locator('body').evaluate(()=>{window.print=()=>window.printCalled=true});await frame.locator('#print').click();await page.waitForFunction(()=>document.querySelector('iframe')?.contentWindow?.printCalled===true);
   const pending=page.waitForEvent('download');await link.click();const download=await pending,file=path.join(out,manual.slug+'.html');await download.saveAs(file);assert.equal(crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'),manual.sha256);
   const standalone=await browser.newPage();const network=[];standalone.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())});await standalone.goto('file:///'+file.replaceAll('\\','/'));assert.equal(await standalone.title(),manual.title);await standalone.locator('.zoom img').evaluateAll(async imgs=>{imgs.forEach(i=>i.loading='eager');await Promise.all(imgs.map(i=>i.decode()))});assert.deepEqual(network,[]);await standalone.close();
   const popupPromise=page.context().waitForEvent('page');await modal.getByRole('link',{name:'Abrir en otra pestaña',exact:true}).click();const popup=await popupPromise;await popup.waitForLoadState();assert.equal(await popup.title(),manual.title);await popup.close();
   const url=await link.getAttribute('href');await modal.getByRole('button',{name:'Biblioteca',exact:true}).click();await page.waitForFunction(url=>window.revokedManuals.includes(url),url);await page.waitForFunction(()=>document.activeElement?.id==='learning-search');
   report.cases.push({role,width,manual:manual.slug,reader:true,images:manual.screenshots,hash:true,offline:true,openTab:true,zoom:true,print:true,urlRevoked:true});
  }
  if(role==='admin'){
   denied=true;await modal.getByRole('button',{name:/Leer manual:/}).click();await modal.getByRole('alert').waitFor();assert.equal(await modal.getByRole('link',{name:'Descargar HTML'}).count(),0);assert.equal(await page.locator('iframe').count(),0);
   denied=false;await modal.getByRole('button',{name:'Intentar de nuevo'}).click();await page.frameLocator('iframe').locator('h1').waitFor();
   await page.evaluate(()=>{const u=JSON.parse(localStorage.getItem('divoc_user'));u.role='ops';localStorage.setItem('divoc_user',JSON.stringify(u));localStorage.setItem('divoc_token','synthetic-ops')});await page.reload();await page.getByRole('button',{name:'Centro de Aprendizaje',exact:true}).click();assert.equal(await modal.locator('article').count(),7);
  }else assert.equal(requests,0);
  report.cases.push({role,width,catalog:role==='admin'?9:7,hiddenForNonAdmin:role!=='admin',deniedRetry:role==='admin',roleReload:role==='admin'});await page.close();
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.writes,[]);fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
 }finally{await browser.close();server.closeAllConnections();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
