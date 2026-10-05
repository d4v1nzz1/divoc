// Published interfaces with synthetic fixtures; every API request is intercepted.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..'), out = path.join(root, 'docs/recursos/manuales-456');
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const date = '2026-10-05T16:00:00Z';
const actor = { id: id(99), name: 'Operador de ejemplo', email: 'operador@example.invalid', role: 'admin' };
const client = { id:id(10), name:'Empresa de ejemplo', commercialName:'Empresa de ejemplo', rfc:'XAXX010101000', email:'cliente@example.invalid', contactName:'Ana Ejemplo', phone:null, active:true, creditDays:15, creditLimit:'50000', paymentTerms:'Transferencia a 15 días', vatRate:'standard_16', contractType:'without_service', rateGroupId:id(60), rateGroup:{id:id(60),name:'CORP Ejemplo'}, createdAt:date };
const driver = { id:id(11),name:'Carlos Ejemplo',status:'available',commissionPct:'30' };
const vehicle = { id:id(12),plate:'DEMO-001',brand:'Kia',model:'Forte',year:2025,color:'Gris',capacity:4,status:'available',active:true,odometer:15000,odometerKm:15000,photos:[],insurance:null,sentriStatus:'not_registered',fuelType:'gasoline' };
const candidates = [1,3].map((pax,i)=>({id:id(i+1),folio:`RSV-${i?'B':'A'}`,clientId:client.id,clientName:client.name,passengers:pax,pickup:`Hotel de ejemplo ${i+1}`,dropoff:'Aeropuerto CJS',scheduledAt:date,budgetAmount:'2585.51',costCenter:i?'Producción':'Ventas',stops:[{id:id(20+i),address:`Hotel de ejemplo ${i+1}`,plannedAt:date},{id:id(30+i),address:'Aeropuerto CJS',plannedAt:'2026-10-05T17:00:00Z'}]}));
const proposal={driverId:driver.id,vehicleId:vehicle.id,clientId:client.id,startedAt:'2026-10-04T16:00:00Z',completedAt:'2026-10-04T17:00:00Z',pickup:'Hotel de ejemplo',dropoff:'Aeropuerto CJS',category:'local',passengers:[{name:'Ana Ejemplo'}],fare:1000,waitingMinutes:0,waitingAmount:0,extraKm:0,extraKmAmount:0,extras:[],servicePercent:0,nightPercent:0,commissionPercent:30,dueAt:'2026-10-19T17:00:00Z',reason:'Servicio realizado sin registrar la ejecución; evidencia de capacitación.',notes:'',evidenceIds:[]};
const review={previewHash:'a'.repeat(64),reservationId:id(1),folio:'RSV-EJEMPLO-01',previousStatus:'cancelled',total:'1160.00',paid:'0.00',balance:'1160.00',fare:'1000.00',vatAmount:'160.00',serviceAmount:'0.00',nightAmount:'0.00',commissionBase:'1000.00',commissionPercent:30,commissionPotential:'300.00',changes:[{field:'Estado',before:'Cancelado',after:'Realizado – regularización manual'},{field:'Chofer',before:'Sin asignar',after:driver.name}]};
const passenger={id:id(50),name:'Ana Ejemplo',email:'ana@example.invalid',phone:null,active:true,clientId:client.id,clientName:client.name,client,category:'frequent',costCenter:'Ventas'};
const summary={currentOdometerKm:15000,lastMovement:null,period:{requestedAmount:'0',loadedAmount:'0',litersLoaded:'0',distanceKm:0,averageEfficiencyKmL:null,movementCount:0,varianceKm:null}};
const report={captures:[],errors:[],interceptedCommands:[]};
(async()=>{
 fs.mkdirSync(out,{recursive:true}); const browser=await chromium.launch({channel:'chrome',headless:true});
 try {
 async function setup(kind='ops') {
  const page=await browser.newPage({viewport:kind==='passenger'?{width:430,height:1000}:{width:1440,height:1000}});page.setDefaultTimeout(12000);
  await page.clock.setFixedTime(new Date('2026-10-05T15:00:00Z'));
  page.on('pageerror',e=>{report.errors.push(e.message);console.error(e.message)});
  await page.addInitScript(({actor})=>{localStorage.setItem('divoc_token','synthetic');localStorage.setItem('divoc_client_token','synthetic');localStorage.setItem('divoc_user',JSON.stringify(actor));localStorage.setItem('divoc.locale','es-MX')},{actor});
  await page.routeWebSocket('**/socket.io/**',s=>{s.send('0'+JSON.stringify({sid:'training',upgrades:[],pingInterval:60000,pingTimeout:60000}));s.onMessage(m=>{if(String(m).startsWith('40/'))s.send(String(m).split(',')[0]+','+JSON.stringify({sid:'training'}))})});
  await page.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url()),p=url.pathname;
   if(p.startsWith('/socket.io/'))return route.abort();
   if(!p.startsWith('/api/'))return ['ops.cdivoc.com','clientes.cdivoc.com','pasajero.cdivoc.com'].includes(url.hostname)?route.continue():route.abort();
   if(req.method()!=='GET')report.interceptedCommands.push(p);
   let json={data:[],meta:{total:0,page:1,totalPages:1,openCount:0,reservationRequestOpenCount:0}};
   if(p==='/api/auth/me')json={user:kind==='client'?{...actor,role:'client',name:'Ana Ejemplo'}:actor};
   else if(p==='/api/dashboard/today')json={afterHoursTrips:[],morningTrips:[],afternoonTrips:[],kpis:{},alerts:{auto:[],manual:[]}};
   else if(p==='/api/clients')json={data:[client],meta:{total:1,totalPages:1}};
   else if(p==='/api/clients/'+client.id)json={client};
   else if(p==='/api/rate-groups')json={data:[{id:id(60),name:'CORP Ejemplo',active:true,rates:[]}]};
   else if(p==='/api/passengers')json={data:[passenger],meta:{total:1,totalPages:1}};
   else if(p==='/api/drivers')json={data:[driver],meta:{total:1,totalPages:1}};
   else if(p==='/api/drivers/'+driver.id)json={driver};
   else if(p==='/api/vehicles')json={data:[vehicle],meta:{total:1,totalPages:1}};
   else if(p==='/api/vehicles/summary')json={fleet:{total:1,active:1,available:1,inService:0,availabilityPct:100},interventions:{active:0,overdue:0,readyForRelease:0},economics:{monthlyRevenue:0,completedTripsThisMonth:0,estimatedIdleOpportunity:0,aquacarMonthlyCost:0},compliance:{}};
   else if(p==='/api/vehicles/'+vehicle.id)json={vehicle};
   else if(p.endsWith('/balance'))json={revenue:0,costs:0,utility:0};
   else if(p.endsWith('/performance/summary'))json=summary;
   else if(p.endsWith('/performance/context'))json={previousOdometerKm:15000,drivers:[driver],services:[]};
   else if(p.endsWith('/performance/analytics'))json={daily:[],byDriver:[],movements:[]};
   else if(p==='/api/consolidations/candidates')json={data:candidates};
   else if(p==='/api/consolidations/preview')json={preview:{previewHash:'a'.repeat(64),total:'2585.51',passengers:4,financials:{baseAmount:'2228.89',serviceAmount:'0.00',nightAmount:'0.00',vatAmount:'356.62'},participants:candidates.map((c,i)=>({reservationId:c.id,folio:c.folio,passengers:c.passengers,percentage:i?'75.00':'25.00',amount:i?'1939.13':'646.38',costCenter:c.costCenter}))}};
   else if(p.endsWith('/regularization/preview'))json=review;
   else if(p.endsWith('/regularization'))json={reservation:{id:id(1),folio:'RSV-EJEMPLO-01',status:'cancelled',paymentType:'cxc',clientName:client.name,driverName:driver.name,vehicleName:vehicle.plate,scheduledAt:proposal.startedAt,vatRate:'standard_16',stops:[],hasClose:false,total:null,paid:'0.00',balance:'1160.00',invoiced:false},proposal,issue:null,regularization:null};
   else if(p==='/api/client/me/passengers')json={data:[passenger],passengers:[passenger],total:1,meta:{total:1,totalPages:1}};
   else if(p==='/api/client/me/profile')json={profile:client};
   else if(p==='/api/client/me/service-requests')json={requests:[]};
   else if(p==='/api/client/me/itineraries')json={itineraries:[],total:0,page:1,limit:20};
   else if(p==='/api/client/me/statement')json={client,summary:{totalInvoiced:'0',totalPaid:'0',totalPending:'0',totalOverdue:'0',overdueBalance:0,balance:'0',overdue:'0',unbilledTotal:'0',unbilledNotesTotal:0,creditAvailable:'50000'},invoices:[],unbilledNotes:[],paymentRequests:[]};
   else if(p.endsWith('/maps/config'))json={available:false,browserKey:'',mapId:''};
   else if(p.startsWith('/api/public/passenger/'))json=p.endsWith('/route')?{path:[],distanceMeters:13300,durationSeconds:1740,driverLocation:null,trail:[]}:{folio:'RSV-EJEMPLO-01',passengerName:passenger.name,status:'in_progress',scheduledAt:date,passengers:1,luggage:1,notes:'Ejemplo de capacitación',cancellationReason:null,pickup:'Hotel de ejemplo',pickupLat:31.693,pickupLng:-106.421,dropoff:'Aeropuerto CJS',dropoffLat:31.636,dropoffLng:-106.429,driver:{name:driver.name,profilePhoto:null,phone:null},vehicle:{...vehicle,photoUrl:null}};
   return route.fulfill({json});
  });return page;
 }
 async function capture(page,name,region){const original=page.viewportSize();if(region&&name!=='especial-reparto')await page.setViewportSize({...original,height:2200});await page.evaluate(()=>document.fonts.ready);await page.addStyleTag({content:'.fixed.bottom-4,.fixed.bottom-6,.fixed.bottom-5,.fixed.bottom-3,.fixed.bottom-14{visibility:hidden}'});assert(!/\$NaN|undefined/.test(await page.locator('body').innerText()),'Invalid example '+name+' '+await page.locator('body').innerText());await (region||page).screenshot({animations:'disabled',path:path.join(out,name+'.png'),...(region?{}:{fullPage:true})});await page.setViewportSize(original);report.captures.push({name,route:new URL(page.url()).pathname,synthetic:true});console.log('Captured '+name)}
 const page=await setup();
 await page.goto('https://ops.cdivoc.com/reservaciones/consolidaciones');
 await page.getByRole('checkbox',{name:/RSV-A/}).check();await page.getByRole('checkbox',{name:/RSV-B/}).check();
 await page.getByLabel(/^Unidad/).selectOption(vehicle.id);await page.getByLabel(/^Chofer/).selectOption(driver.id);
 await page.getByLabel('Total final autorizado (MXN)').fill('2585.51');await page.getByLabel('Contacto que autoriza').fill('Ana Ejemplo');
 await page.getByLabel('Evidencia o referencia verificable').fill('Correo de ejemplo: autoriza cuatro pasajeros, horario y reparto 25/75.');await page.getByRole('checkbox',{name:/El cliente autorizó/}).check();
 await capture(page,'especial-consolidar');await page.getByRole('button',{name:'Validar consolidación',exact:true}).click();await page.getByText('Reparto validado',{exact:false}).waitFor();
 await capture(page,'especial-reparto',page.getByText('Reparto validado',{exact:false}).locator('..'));
 await page.goto('https://ops.cdivoc.com/reservaciones/'+id(1)+'/regularizar');await page.getByLabel('Motivo obligatorio').waitFor();await capture(page,'especial-regularizar');
 await page.getByRole('button',{name:'Revisar regularización',exact:true}).click();await page.getByRole('button',{name:'Confirmar regularización',exact:true}).waitFor();await capture(page,'especial-revision');
 await page.goto('https://ops.cdivoc.com/reservaciones/extemporaneo');await page.getByLabel('Motivo de captura tardía').fill('Servicio del 4 de octubre no registrado; ejemplo de capacitación.');await page.getByLabel('Nombre del pasajero',{exact:true}).fill('Ana Ejemplo');await page.getByLabel('Origen',{exact:true}).fill('Hotel de ejemplo');await page.getByLabel('Destino',{exact:true}).fill('Aeropuerto CJS');await capture(page,'especial-extemporaneo');
 await page.goto('https://ops.cdivoc.com/flotilla');await page.getByRole('button',{name:'Nueva unidad',exact:true}).waitFor();await page.getByText(vehicle.plate,{exact:false}).first().waitFor();await capture(page,'flotilla-panel');
 await page.getByRole('button',{name:'Nueva unidad',exact:true}).click();await page.getByLabel('Placa *',{exact:true}).fill('DEMO-002');await page.getByLabel('Marca *',{exact:true}).fill('Kia');await page.getByLabel('Modelo *',{exact:true}).fill('Forte');await capture(page,'flotilla-unidad',page.getByText('Nueva unidad',{exact:true}).last().locator('../..'));
 await page.goto('https://ops.cdivoc.com/divoc-patrimonial');await page.getByRole('button',{name:'Nueva intervención',exact:true}).click();await page.getByLabel('Unidad *',{exact:true}).selectOption(vehicle.id);await page.getByLabel('Proveedor',{exact:true}).fill('Taller de ejemplo');await page.getByLabel('Costo estimado',{exact:true}).fill('1500');await capture(page,'flotilla-intervencion',page.getByText('Nueva intervención patrimonial',{exact:true}).locator('../..'));
 await page.goto('https://ops.cdivoc.com/divoc-patrimonial');await page.getByRole('button',{name:'Nuevo gasto',exact:true}).click();await page.getByLabel('Unidad *',{exact:true}).selectOption(vehicle.id);await page.getByLabel('Monto (MXN) *',{exact:true}).fill('100');await page.getByLabel('Descripción',{exact:true}).fill('Estacionamiento del servicio de ejemplo');await capture(page,'flotilla-gasto',page.getByText('Nuevo gasto de unidad',{exact:true}).locator('../..'));
 await page.goto('https://ops.cdivoc.com/flotilla/'+vehicle.id+'/rendimiento');await page.getByRole('button',{name:'Registrar carga',exact:true}).click();await page.getByLabel('Chofer responsable *').selectOption(driver.id);await page.getByLabel('Nivel antes de la carga *').selectOption('2');await page.getByLabel('Monto solicitado',{exact:true}).fill('1000');await page.getByLabel('Monto cargado *').fill('1000');await page.getByLabel('Litros cargados *').fill('40');await page.getByLabel('Odómetro actual *').fill('15400');await capture(page,'flotilla-combustible',page.getByRole('button',{name:'Guardar movimiento',exact:true}).locator('../..'));
 await page.goto('https://ops.cdivoc.com/clientes');await page.getByText(client.name,{exact:true}).first().click();await page.getByRole('button',{name:'Datos de cobranza',exact:true}).waitFor();await capture(page,'clientes-expediente',page.getByRole('button',{name:'Datos de cobranza',exact:true}).locator('../..'));
 await page.getByRole('button',{name:'Datos de cobranza',exact:true}).click();await page.getByLabel('Nombre',{exact:true}).fill('Ana Ejemplo');await page.getByLabel('Correo',{exact:true}).fill('pagos@example.invalid');await capture(page,'clientes-cobranza',page.getByRole('button',{name:'Datos de cobranza',exact:true}).locator('../..'));
 await page.goto('https://ops.cdivoc.com/pasajeros');await page.getByRole('button',{name:'Nuevo pasajero',exact:true}).click();await page.getByLabel('Nombre completo *',{exact:true}).fill('Ana Ejemplo');await page.getByLabel('Cliente / empresa',{exact:true}).selectOption(client.id);await capture(page,'clientes-pasajero',page.getByText('Nuevo pasajero',{exact:true}).last().locator('../..'));await page.close();
 const cp=await setup('client');await cp.goto('https://clientes.cdivoc.com/solicitar');await cp.getByLabel('Nombre del pasajero *',{exact:true}).fill('Ana Ejemplo');await capture(cp,'clientes-solicitar');await cp.goto('https://clientes.cdivoc.com/cuenta');await cp.getByRole('heading',{name:'Estado de cuenta',exact:true}).waitFor();await capture(cp,'clientes-cuenta');await cp.close();
 const pp=await setup('passenger');await pp.goto('https://pasajero.cdivoc.com/viaje/'+'a'.repeat(64));await pp.getByText('RSV-EJEMPLO-01',{exact:false}).first().waitFor();await capture(pp,'clientes-seguimiento');await pp.close();
 assert.deepEqual(report.errors,[]);fs.writeFileSync(path.join(out,'capturas.json'),JSON.stringify(report,null,2));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
