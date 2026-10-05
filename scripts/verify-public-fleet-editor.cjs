const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),out=path.join(root,'.logs/public-release');
const origin=process.env.OPS_REVIEW_URL||'https://ops-public.test';
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});try{
for(const width of [390,1440]){
 const page=await browser.newPage({viewport:{width,height:1000}});page.setDefaultTimeout(12000);const errors=[],writes=[];
 page.on('pageerror',e=>{ errors.push(e.message);console.error('PAGE ERROR',e.message) });
 await page.addInitScript(()=>{localStorage.setItem('divoc_user',JSON.stringify({id:'11111111-1111-4111-8111-111111111110',name:'Admin de prueba',email:'test@example.invalid',role:'admin'}));localStorage.setItem('divoc_token','fixture');});
 await page.routeWebSocket('**/*',ws=>ws.close());
 await page.route(origin+'/**',async route=>{
  const req=route.request(),p=new URL(req.url()).pathname;
  if(p.startsWith('/socket.io'))return route.abort();
  if(p.startsWith('/api/')){
   if(p==='/api/dashboard/today')return route.fulfill({status:503,json:{error:'Synthetic test: dashboard not used'}});
   if(req.method()==='POST'&&p==='/api/vehicles'){writes.push(req.postDataJSON());return route.fulfill({json:{vehicle:{id:'fixture'}}});}
   if(p==='/api/vehicles/summary')return route.fulfill({json:{generatedAt:new Date().toISOString(),fleet:{total:0,active:0,available:0,inService:0,maintenance:0,cleaning:0,incident:0,inactive:0,availabilityPct:0},interventions:{active:0,overdue:0,ready:0},maintenance:{upcoming30Days:0,overdue:0},economics:{monthlyRevenue:0,completedTripsThisMonth:0,averageRevenuePerTrip:0,estimatedIdleOpportunity:0,aquacarMonthlyCost:0}}});
   return route.fulfill({json:{data:[],meta:{total:0,page:1,limit:100,totalPages:0},unreadCount:0}});
  }
  if(origin!=='https://ops-public.test')return route.continue();
  const file=path.join(root,'apps/divoc-ops/dist',p.startsWith('/assets/')||p.endsWith('.svg')?p:'index.html');
  return route.fulfill({path:file,contentType:{'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml'}[path.extname(file)]});
 });
 await page.goto(origin+'/flotilla');
 await page.getByRole('button',{name:'Nueva unidad',exact:true}).click();
 const dialog=page.getByRole('dialog');
 for(const [label,value] of [['Placa *','TEST123'],['Marca *','Chevrolet'],['Modelo *','Suburban'],['Año *','2026'],['Nombre público (marca y modelo)','Chevrolet Suburban'],['Maletas de cabina (máximo 55 × 40 × 25 cm)','0']])await dialog.getByLabel(label,{exact:true}).fill(value);
 await dialog.getByRole('combobox',{name:/Tamaño de SUV/}).selectOption('full_size');
 assert.equal(await dialog.evaluate(el=>el.scrollWidth>el.clientWidth),false);
 await dialog.screenshot({path:path.join(out,`fleet-editor-${width}.png`)});
 await dialog.getByRole('button',{name:'Crear unidad',exact:true}).click();
 await dialog.waitFor({state:'hidden'});
 assert.equal(writes.length,1);assert.equal(writes[0].luggageCapacity,0);assert.equal(writes[0].publicSize,'full_size');assert.equal(writes[0].publicName,'Chevrolet Suburban');
 await page.getByRole('button',{name:'Nueva unidad',exact:true}).click();
 assert.equal(await page.getByRole('dialog').getByLabel('Maletas de cabina (máximo 55 × 40 × 25 cm)').inputValue(),'');
 assert.deepEqual(errors,[]);await page.close();
}
console.log('PASS: OPS public fleet fields at 390/1440, optional empty defaults, explicit zero, classification and exact save payload. All APIs mocked.');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
