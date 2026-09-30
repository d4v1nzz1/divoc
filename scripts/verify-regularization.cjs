// UI checks use intercepted API fixtures; --production verifies published assets.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {randomUUID}=require('node:crypto');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),out=path.join(root,'.logs/regularization');fs.mkdirSync(out,{recursive:true});
const production=process.argv.includes('--production'),origin=production?'https://ops.cdivoc.com':'https://regularization.example.test';
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 for(const mobile of [false,true]){
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:1000}});
  const id=randomUUID(),actorId=randomUUID(),driverId=randomUUID(),vehicleId=randomUUID(),clientId=randomUUID();
  let confirmed=false,previewPayload,commands=[],receipts=[],paid=false,loseResponse=true,loseReceiptResponse=true,reportMode='data';
  const proposal={driverId,vehicleId,clientId,startedAt:'2025-08-01T15:00:00.000Z',completedAt:'2025-08-01T16:00:00.000Z',pickup:'Hotel real',dropoff:'Aeropuerto real',category:'local',passengers:[{name:'Pasajero real'}],fare:100,waitingMinutes:0,waitingAmount:0,extraKm:0,extraKmAmount:0,extras:[],servicePercent:0,nightPercent:0,commissionPercent:30,dueAt:'2025-08-15T18:00:00.000Z',reason:'',notes:'',evidenceIds:[]};
  const preview={previewHash:'a'.repeat(64),reservationId:id,folio:'RSV-PRUEBA',previousStatus:'cancelled',total:'116.00',paid:'0.00',balance:'116.00',fare:'100.00',vatAmount:'16.00',serviceAmount:'0.00',nightAmount:'0.00',commissionBase:'100.00',commissionPercent:30,commissionPotential:'30.00',changes:[{field:'Estado',before:'Cancelado',after:'Realizado – regularización manual'},{field:'Chofer',before:'Sin asignar',after:'Chofer de prueba'}]};
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(({actorId})=>{localStorage.setItem('divoc_token','fixture-token');localStorage.setItem('divoc_user',JSON.stringify({id:actorId,name:'ADMIN prueba',email:'test@example.invalid',role:'admin'}))},{actorId});
  await page.route('**/socket.io/**',r=>r.abort());
  await page.route(`${origin}/**`,async route=>{
   const req=route.request(),u=new URL(req.url()),p=u.pathname;
   if(p===`/api/reservations/${id}/regularization`&&req.method()==='GET')return route.fulfill({json:{reservation:{id,folio:'RSV-PRUEBA',status:confirmed?'completed':'cancelled',paymentType:'direct',clientName:'Cliente de prueba',driverName:'Chofer de prueba',vehicleName:'DIV-101',scheduledAt:'2025-08-01T15:00:00.000Z',vatRate:'standard_16',stops:[],hasClose:confirmed,total:confirmed?'116.00':null,paid:paid?'116.00':'0.00',balance:paid?'0.00':'116.00',invoiced:false},proposal,issue:confirmed?'Ya regularizado':null,regularization:confirmed?{id:randomUUID(),actorName:'ADMIN prueba',createdAt:new Date().toISOString(),reason:previewPayload.reason,notes:'',proposal:previewPayload,evidence:[]}:null}});
   if(p.endsWith('/regularization/preview')){previewPayload=req.postDataJSON();assert.equal(previewPayload.reason,'El chofer realizó el servicio sin programación');assert.equal(previewPayload.startedAt,proposal.startedAt);return route.fulfill({json:preview});}
   if(p===`/api/reservations/${id}/regularization`&&req.method()==='POST'){
    commands.push(req.postDataJSON());if(loseResponse){loseResponse=false;return route.abort('failed');}confirmed=true;return route.fulfill({json:{reservationId:id,folio:'RSV-PRUEBA',regularizationId:randomUUID()}});
   }
   if(p.endsWith('/regularization/collect')){const data=req.postDataJSON();receipts.push(data);if(loseReceiptResponse){loseReceiptResponse=false;paid=true;return route.abort('failed');}assert.equal(data.amount,116);assert.equal(data.reference,'Recibo verificado');paid=true;return route.fulfill({json:{balance:'0.00'}});}
   if(p==='/api/reports/commissions') {
    if(reportMode==='error')return route.fulfill({status:500,json:{error:'Error de consulta de prueba'}});
    return route.fulfill({json:{rows:reportMode==='empty'?[]:[{serviceId:randomUUID(),reservationId:id,folio:'RSV-PRUEBA',driver:'Chofer de prueba',regularized:true,total:'116.00',collected:'116.00',base:'100.00',percent:'30',commission:'30.00',state:'Reconocida'},{serviceId:randomUUID(),reservationId:id,folio:'RSV-PENDIENTE',driver:'Otro chofer',regularized:false,total:'116.00',collected:'0.00',base:null,percent:null,commission:null,state:'Pendiente de regla'}],total:reportMode==='empty'?'0.00':'30.00',rule:'Base sin IVA ni propina; proporcional a los cobros.'}});
   }
   if(p===`/api/drivers/${driverId}`)return route.fulfill({json:{driver:{id:driverId,name:'Chofer de prueba',commissionPct:'30'}}});
   if(p==='/api/drivers')return route.fulfill({json:{data:[{id:driverId,name:'Chofer de prueba'}],meta:{total:1}}});
   if(p==='/api/vehicles')return route.fulfill({json:{data:[{id:vehicleId,plate:'DIV-101',brand:'Kia',model:'Sorento'}],meta:{total:1}}});
   if(p==='/api/clients')return route.fulfill({json:{data:[{id:clientId,name:'Cliente de prueba'}],meta:{total:1}}});
   if(p.startsWith('/api/'))return route.fulfill({json:{data:[],meta:{total:0,totalPages:1,openCount:0,reservationRequestOpenCount:0}}});
   if(production)return route.continue();
   const file=p.startsWith('/assets/')||p.endsWith('.svg')?p.slice(1):'index.html';
   return route.fulfill({path:path.join(root,'apps/divoc-ops/dist',file),contentType:file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':'text/html'});
  });
  await page.goto(`${origin}/reservaciones/${id}/regularizar`);
  // Search and commit a catalog option using only the keyboard.
  await page.getByRole('combobox',{name:'Chofer',exact:true}).fill('Chofer');
  await page.getByRole('option',{name:'Chofer de prueba'}).waitFor();
  await page.getByRole('combobox',{name:'Chofer',exact:true}).press('ArrowDown');
  await page.getByRole('combobox',{name:'Chofer',exact:true}).press('Enter');
  await page.getByRole('combobox',{name:'Chofer',exact:true}).press('Tab');
  await page.getByLabel('Motivo obligatorio').fill('El chofer realizó el servicio sin programación');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.equal(await page.locator('main').first().evaluate(el=>el.scrollWidth>el.clientWidth),false,'App content must not overflow horizontally');
  if(mobile){for(const width of [360,768,390]){await page.setViewportSize({width,height:844});assert.equal(await page.locator('main').first().evaluate(el=>el.scrollWidth>el.clientWidth),false,`Overflow at ${width}px`);}}
  await page.locator('main').first().evaluate(el=>el.scrollTo(0,0));
  await page.screenshot({path:path.join(out,`${production?'published':'local'}-${mobile?'mobile':'desktop'}-form.png`),fullPage:false});
  await page.getByRole('button',{name:'Revisar regularización',exact:true}).click();
  await page.getByText('Comisión: 30%',{exact:false}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Confirmar regularización',exact:true}).isDisabled(),true);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.equal(await page.locator('main').first().evaluate(el=>el.scrollWidth>el.clientWidth),false,'App content must not overflow horizontally');
  if(mobile){for(const width of [360,768,390]){await page.setViewportSize({width,height:844});assert.equal(await page.locator('main').first().evaluate(el=>el.scrollWidth>el.clientWidth),false,`Overflow at ${width}px`);}}
  await page.locator('main').first().evaluate(el=>el.scrollTo(0,0));
  await page.screenshot({path:path.join(out,`${production?'published':'local'}-${mobile?'mobile':'desktop'}-review.png`),fullPage:false});
  await page.getByRole('checkbox').check();await page.getByRole('button',{name:'Confirmar regularización',exact:true}).click();
  await page.getByRole('alert').waitFor();
  await page.reload();await page.getByRole('checkbox').check();await page.getByRole('button',{name:'Confirmar regularización',exact:true}).click();
  await page.getByRole('heading',{name:'Realizado – regularización manual',exact:true}).waitFor();
  assert.equal(commands.length,2);assert.equal(commands[0].idempotencyKey,commands[1].idempotencyKey);
  await page.getByLabel('Importe recibido').fill('116');await page.getByLabel('Referencia del cobro').fill('Recibo verificado');
  await page.locator('main').first().evaluate(el=>el.scrollTo(0,0));
  await page.screenshot({path:path.join(out,`${production?'published':'local'}-${mobile?'mobile':'desktop'}-collection.png`),fullPage:false});
  await page.getByRole('button',{name:'Registrar cobro',exact:true}).click();
  await page.getByRole('alert').waitFor();
  assert.equal(await page.getByLabel('Importe recibido').isDisabled(),true);
  await page.reload();
  await page.getByRole('button',{name:'Verificar cobro registrado',exact:true}).click();
  await page.getByRole('heading',{name:'Servicio liquidado',exact:true}).waitFor();
  assert.equal(receipts.length,2);assert.deepEqual(receipts[0],receipts[1]);
  assert.deepEqual(errors,[]);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.equal(await page.locator('main').first().evaluate(el=>el.scrollWidth>el.clientWidth),false,'App content must not overflow horizontally');
  if(mobile){for(const width of [360,768,390]){await page.setViewportSize({width,height:844});assert.equal(await page.locator('main').first().evaluate(el=>el.scrollWidth>el.clientWidth),false,`Overflow at ${width}px`);}}
  await page.locator('main').first().evaluate(el=>el.scrollTo(0,0));
  await page.screenshot({path:path.join(out,`${production?'published':'local'}-${mobile?'mobile':'desktop'}-complete.png`),fullPage:false});
  await page.getByRole('link',{name:'Ver comisiones al cobrar'}).click();
  await page.getByRole('heading',{name:'Detalle por servicio'}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Exportar CSV'}).isEnabled(),true);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.equal(await page.locator('main').first().evaluate(el=>el.scrollWidth>el.clientWidth),false,'App content must not overflow horizontally');
  if(mobile){for(const width of [360,768,390]){await page.setViewportSize({width,height:844});assert.equal(await page.locator('main').first().evaluate(el=>el.scrollWidth>el.clientWidth),false,`Overflow at ${width}px`);}}
  await page.locator('main').first().evaluate(el=>el.scrollTo(0,0));
  await page.screenshot({path:path.join(out,`${production?'published':'local'}-${mobile?'mobile':'desktop'}-commissions.png`),fullPage:false});
  const downloadPromise=page.waitForEvent('download');await page.getByRole('button',{name:'Exportar CSV'}).click();
  const download=await downloadPromise;assert.match(download.suggestedFilename(),/^comisiones-.*\.csv$/);
  reportMode='empty';await page.getByLabel('Desde',{exact:true}).fill('2025-08-01');await page.getByRole('heading',{name:'Sin movimientos en este período'}).waitFor();
  reportMode='error';await page.getByLabel('Desde',{exact:true}).fill('2025-08-02');await page.getByRole('button',{name:'Reintentar',exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Exportar CSV'}).isDisabled(),true);
  reportMode='data';await page.getByRole('button',{name:'Reintentar',exact:true}).click();await page.getByRole('heading',{name:'Detalle por servicio'}).waitFor();
  await page.getByLabel('Desde',{exact:true}).fill('2030-01-01');await page.getByRole('alert').waitFor();assert.equal(await page.getByRole('button',{name:'Exportar CSV'}).isDisabled(),true);
  assert.deepEqual(errors,[]);
  console.log(`PASS ${production?'published':'local'} ${mobile?'mobile':'desktop'}: keyboard catalog, responsive form/review/receipt, persisted confirmation + payment retries, commission data/empty/error/date range and CSV.`);await page.close();
 }
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
