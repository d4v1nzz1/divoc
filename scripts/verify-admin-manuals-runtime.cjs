// Run inside the API container. Read-only account lookup; no credentials in output.
const {createRequire}=require('node:module'),crypto=require('node:crypto'),fs=require('node:fs'),assert=require('node:assert/strict');
const runtime=createRequire('/app/apps/divoc-api/package.json'),{prisma}=runtime('@divoc/db');
const origin=process.env.VERIFY_ORIGIN||'http://127.0.0.1:3000';
const filenames=['administracion-talento-y-permisos.v1.html','reportes-y-control-administrativo.v1.html'];
const results={origin,cases:[],missingRoles:[],businessWrites:0};
function sign(user,role=user.role){const encode=v=>Buffer.from(JSON.stringify(v)).toString('base64url');const body=encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub:user.id,role,email:user.email,iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+120});return body+'.'+crypto.createHmac('sha256',process.env.JWT_SECRET).update(body).digest('base64url')}
async function check(file,label,expected,token){const response=await fetch(origin+'/api/learning/manuals/'+file,{headers:token?{Authorization:'Bearer '+token}:{}});const body=await response.text();assert.equal(response.status,expected,label);assert.equal(response.headers.get('cache-control'),'private, no-store');if(expected===200){assert.equal(body,fs.readFileSync('/app/apps/divoc-api/private/manuals/'+file,'utf8'));assert(response.headers.get('content-type').includes('text/html'))}else assert(!body.includes('<html'));results.cases.push({file,role:label,status:response.status,...(expected===200?{sha256:crypto.createHash('sha256').update(body).digest('hex')}:{})})}
(async()=>{
 for(const file of filenames)await check(file,'anonymous',401);
 for(const role of ['admin','ops','coordinador','driver','client']){
  const user=await prisma.user.findFirst({where:{active:true,role},select:{id:true,email:true,role:true}});
  if(!user){results.missingRoles.push(role);continue}
  for(const file of filenames)await check(file,role,role==='admin'?200:403,sign(user));
  if(role!=='admin')await check(filenames[0],role+' claiming admin',401,sign(user,'admin'));
 }
 assert(!results.missingRoles.includes('admin'),'An active admin is required');
 assert(results.cases.some(c=>c.status===403),'An existing non-admin is required');
 console.log(JSON.stringify(results,null,2));
})().catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>prisma.$disconnect());
