// Actual published UI; every API request is intercepted with fictitious data.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),out=path.join(root,'docs/recursos/manuales-admin');
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const date='2026-10-05T16:00:00Z';
const actor={id:id(99),name:'Administrador de ejemplo',email:'admin@example.invalid',role:'admin'};
const users=[{...actor,active:true,driverId:null,profilePhoto:null,lastLogin:date},{id:id(2),name:'Ana Ejemplo',email:'ana@example.invalid',role:'ops',active:true,driverId:null,profilePhoto:null,lastLogin:date},{id:id(3),name:'Carlos Ejemplo',email:'carlos@example.invalid',role:'driver',active:true,driverId:null,profilePhoto:null,lastLogin:null}];
const driver={id:id(11),name:'Carlos Ejemplo',license:'LIC-DEMO-001',status:'available',commissionPct:'30'};
const vehicle={id:id(12),plate:'DEMO-001',brand:'Kia',model:'Forte',year:2025,capacity:4,status:'available'};
const source=fs.readFileSync(path.join(root,'apps/divoc-api/src/services/exports.service.ts'),'utf8');
const catalog=vm.runInNewContext(source.match(/export const exportCatalog: ExportCatalogItem\[\] = (\[[\s\S]*?\n\])/)[1]);
const report={captures:[],errors:[],interceptedCommands:[]};
(async()=>{
 fs.mkdirSync(out,{recursive:true});const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
 const page=await browser.newPage({viewport:{width:1440,height:1100},locale:'es-MX'});page.setDefaultTimeout(15000);
 await page.clock.setFixedTime(new Date(date));page.on('pageerror',e=>report.errors.push(e.message));
 await page.addInitScript(actor=>{localStorage.setItem('divoc_token','synthetic');localStorage.setItem('divoc_user',JSON.stringify(actor));localStorage.setItem('divoc.locale','es-MX')},actor);
 await page.routeWebSocket('**/socket.io/**',s=>{s.send('0'+JSON.stringify({sid:'training',upgrades:[],pingInterval:60000,pingTimeout:60000}));s.onMessage(m=>{if(String(m).startsWith('40/'))s.send(String(m).split(',')[0]+',{"sid":"training"}')})});
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),p=url.pathname;
  if(p.startsWith('/socket.io/'))return route.abort();
  if(!p.startsWith('/api/'))return url.hostname==='ops.cdivoc.com'?route.continue():route.abort();
  if(req.method()!=='GET')report.interceptedCommands.push(p);
  const list=data=>({data,meta:{total:data.length,page:1,totalPages:1,openCount:0,reservationRequestOpenCount:0}});
  let json=list([]);
  if(p==='/api/auth/me')json={user:actor};
  else if(p==='/api/dashboard/today')json={afterHoursTrips:[],morningTrips:[],afternoonTrips:[],kpis:{},alerts:{auto:[],manual:[]}};
  else if(p==='/api/internal-users')json=list(users);
  else if(p==='/api/drivers')json=list([driver]);
  else if(p==='/api/vehicles')json=list([vehicle]);
  else if(p==='/api/exports/catalog')json={data:catalog};
  else if(p==='/api/audit-logs')json=list([{id:id(44),timestamp:date,user:actor,action:'UPDATE',resource:'internal_user',resourceId:id(2),ip:'192.0.2.10',payload:{fields:['role'],previousRole:'ops',role:'coordinador',example:'Datos ficticios de capacitación'}}]);
  else if(p==='/api/reports/trips')json={summary:{total:2,completed:2,cancelled:0,revenue:2320},byCategory:{local:2},reservations:[1,2].map(n=>({id:id(70+n),folio:'RSV-DEMO-0'+n,scheduledAt:date,originalScheduledAt:date,actualServiceAt:date}))};
  else if(p==='/api/accounting/cash-flow')json={operating:{in:{total:2320,tripCollections:2320,tipCollections:0,otherIncome:0},out:{total:500,vehicleExpenses:100,fuel:200,patrimonial:0,generalExpenses:200,tipSettlements:0}},netCashFlow:1820,note:'Ejemplo ficticio: entradas $2,320 menos salidas $500 = flujo neto $1,820. Estado gerencial.'};
  else if(p==='/api/reports/commissions')json={rows:[{serviceId:id(71),reservationId:id(81),folio:'RSV-DEMO-01',driver:driver.name,regularized:true,total:'1160.00',collected:'580.00',base:'1000.00',percent:'30.00',commission:'150.00',state:'Reconocida al cobrar'},{serviceId:id(72),reservationId:id(82),folio:'RSV-DEMO-02',driver:driver.name,regularized:true,total:'1160.00',collected:'0.00',base:null,percent:null,commission:null,state:'Por definir'}],total:'150.00',rule:'La comisión se reconoce proporcionalmente al cobro. Los importes por definir requieren revisión.'};
  return route.fulfill({json});
 });
 async function shot(name,region){await page.evaluate(()=>document.fonts.ready);await page.addStyleTag({content:'.fixed.bottom-4,.fixed.bottom-6,.fixed.bottom-5,.fixed.bottom-3,.fixed.bottom-14{visibility:hidden}'});assert(!/\$NaN|undefined/.test(await page.locator('body').innerText()));await (region||page).screenshot({path:path.join(out,name+'.png'),animations:'disabled',...(region?{}:{fullPage:true})});report.captures.push({name,route:new URL(page.url()).pathname,synthetic:true});console.log('Captured '+name)}
 await page.goto('https://ops.cdivoc.com/reportes');await page.getByRole('button',{name:'Talento',exact:true}).click();await page.getByText('ana@example.invalid',{exact:true}).waitFor();
 await shot('admin-talento',page.getByRole('dialog'));
 await page.getByLabel('Nombre completo',{exact:true}).fill('Laura Ejemplo');await page.getByLabel('Correo de acceso',{exact:true}).fill('laura@example.invalid');await page.locator('form select').first().selectOption('coordinador');await page.getByLabel('Contraseña temporal',{exact:true}).fill('EjemploSinUso2026');await shot('admin-cuenta',page.getByRole('dialog'));
 await page.getByRole('button',{name:'Editar cuenta de Ana Ejemplo',exact:true}).click();await page.locator('form select').first().selectOption('coordinador');await shot('admin-editar',page.getByRole('dialog'));
 await page.getByRole('button',{name:'Editar cuenta de Carlos Ejemplo',exact:true}).click();await page.getByText('Vincular expediente existente (opcional)',{exact:true}).click();await page.getByLabel('Expediente de chofer',{exact:false}).selectOption(driver.id);await shot('admin-conductor',page.getByRole('dialog'));
 await page.getByRole('button',{name:'Cerrar Talento',exact:true}).click();await page.goto('https://ops.cdivoc.com/auditoria');await page.getByText('internal_user',{exact:false}).first().click();await shot('admin-auditoria',page.getByRole('dialog'));
 await page.goto('https://ops.cdivoc.com/reportes');await page.getByText('Centro integral de exportaciones',{exact:true}).waitFor();await page.getByText('Estados de cuenta',{exact:true}).waitFor();await page.setViewportSize({width:1440,height:2300});await shot('reportes-catalogo',page.locator('section').filter({has:page.getByText('Centro integral de exportaciones',{exact:true})}));await page.setViewportSize({width:1440,height:1100});
 await page.getByRole('button',{name:'Rango libre',exact:true}).click();await page.getByLabel('Desde',{exact:true}).fill('2026-10-01');await page.getByLabel('Hasta',{exact:true}).fill('2026-10-05');await page.getByRole('button',{name:'Generar',exact:true}).click();await page.getByText('RSV-DEMO-02',{exact:true}).scrollIntoViewIfNeeded();await shot('reportes-periodo');
 await page.goto('https://ops.cdivoc.com/contabilidad');await page.getByRole('button',{name:'Nuevo movimiento',exact:true}).click();await page.getByLabel('Categoría *',{exact:true}).selectOption('other');await page.getByLabel('Monto (MXN) *',{exact:true}).fill('200');await page.getByLabel('Descripción *',{exact:true}).fill('Papelería de oficina — ejemplo sin guardar');await shot('reportes-movimiento',page.getByRole('dialog'));await page.getByRole('button',{name:'Cancelar',exact:true}).click();
 await page.getByRole('button',{name:'Flujo de Efectivo',exact:true}).click();await page.getByText('Flujo neto',{exact:true}).waitFor();await shot('reportes-flujo');
 await page.goto('https://ops.cdivoc.com/reportes/comisiones');await page.getByText('RSV-DEMO-01',{exact:true}).first().waitFor();await shot('reportes-comisiones');
 fs.copyFileSync(path.join(root,'docs/evidencia/diseno-reportes/ingresos-preview.png'),path.join(out,'reportes-documento.png'));report.captures.push({name:'reportes-documento',source:'docs/evidencia/diseno-reportes/ingresos-preview.png',synthetic:true});
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.interceptedCommands,[]);fs.writeFileSync(path.join(out,'capturas.json'),JSON.stringify(report,null,2));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
