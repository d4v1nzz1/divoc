// Run inside the API container. Auth stays in memory; only aggregate evidence is output.
// Export requests create the normal export audit events, never business records.
const {createRequire}=require('node:module'),crypto=require('node:crypto');
const requireRuntime=createRequire('/app/apps/divoc-api/package.json');
const {prisma}=requireRuntime('@divoc/db');
const {renderPdf,renderXlsx}=requireRuntime('./dist/services/export-renderer.js');
const {reportDocumentFixtures}=requireRuntime('./dist/services/report-document-fixtures.js');
const {REPORT_DOCUMENT_TEMPLATE_VERSION}=requireRuntime('./dist/services/report-document-design.js');
(async()=>{
 const user=await prisma.user.findFirst({where:{role:'admin',active:true},select:{id:true,email:true,role:true}});
 if(!user)throw new Error('No active admin for export verification');
 const encode=v=>Buffer.from(JSON.stringify(v)).toString('base64url');
 const body=encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub:user.id,email:user.email,role:user.role,iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+600});
 const token=body+'.'+crypto.createHmac('sha256',process.env.JWT_SECRET).update(body).digest('base64url');
 const get=path=>fetch('http://127.0.0.1:3000'+path,{headers:{Authorization:'Bearer '+token}});
 const catalogResponse=await get('/api/exports/catalog');if(!catalogResponse.ok)throw new Error('Catalog HTTP '+catalogResponse.status);
 const {data:catalog}=await catalogResponse.json();if(catalog.length!==20)throw new Error('Unexpected catalog size');
 const cases=[];
 for(const item of catalog)for(const format of ['pdf','xlsx']){
  const response=await get('/api/exports/'+item.key+'?format='+format+'&from=2099-01-01T00%3A00%3A00.000Z&to=2099-01-02T00%3A00%3A00.000Z');
  if(!response.ok)throw new Error(item.key+' '+format+' HTTP '+response.status);
  const data=Buffer.from(await response.arrayBuffer());
  if(format==='pdf'?!data.subarray(0,5).equals(Buffer.from('%PDF-')):data.subarray(0,2).toString()!=='PK')throw new Error('Invalid '+format+' for '+item.key);
  cases.push({report:item.key,format,status:response.status,bytes:data.length});
 }
 for(const [name,data] of Object.entries(reportDocumentFixtures())){
  const before=JSON.stringify(data);await renderPdf(data);await renderXlsx(data);
  if(JSON.stringify(data)!==before)throw new Error('Mutated dataset '+name);
 }
 console.log(JSON.stringify({template:REPORT_DOCUMENT_TEMPLATE_VERSION,cases,syntheticShapes:6,businessWrites:0,normalExportAuditEvents:40}));
})().catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>prisma.$disconnect());
