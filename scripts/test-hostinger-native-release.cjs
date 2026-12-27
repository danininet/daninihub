'use strict';
const assert=require('node:assert/strict');
const {spawn,spawnSync}=require('node:child_process');
const http=require('node:http');
const net=require('node:net');
const path=require('node:path');
const fs=require('node:fs');
const root=path.resolve('hostinger-release');
const staging='gleaming-orangered-crow-58.hostingersite.com';
function request(port,host,url,method='GET',body){
 return new Promise((resolve,reject)=>{
  const req=http.request({hostname:'127.0.0.1',port,path:url,method,headers:{Host:host,...(body?{'content-type':'application/json','content-length':Buffer.byteLength(body),Origin:'https://'+host}:{})}},res=>{
   let data='';res.setEncoding('utf8');res.on('data',s=>data+=s);res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:data}));
  });req.setTimeout(8000,()=>req.destroy(Error('request timeout')));req.on('error',reject);req.end(body);
 });
}
(async()=>{
 const marker=JSON.parse(fs.readFileSync(path.join(root,'_danini/build.json'),'utf8'));
 assert.equal(marker.mode,'production');
 const port=await new Promise(resolve=>{const s=net.createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});
 // No inherited service credentials, public features or external network requests.
 const env={PATH:process.env.PATH,PORT:String(port),NODE_ENV:'production',HOSTINGER_PUBLIC_DOMAIN_ENABLED:'true'};
 const job=spawnSync(process.execPath,[path.join(root,'hostinger-gmail-job.cjs')],{env,cwd:root,encoding:'utf8',timeout:10000});
 assert.equal(job.status,0,job.stderr);assert.deepEqual(JSON.parse(job.stdout),{event:'danini_gmail_job',status:'disabled',externalSends:0});
 const b2bCheck=spawnSync(process.execPath,[path.join(root,'hostinger-b2b-qa-check.cjs')],{env,cwd:root,encoding:'utf8',timeout:10000});
 assert.equal(b2bCheck.status,1,b2bCheck.stderr);
 assert.deepEqual(JSON.parse(b2bCheck.stderr),{event:'hostinger_b2b_qa',status:'error',code:'qa_check_failed'});
 const pilot=spawnSync(process.execPath,[path.join(root,'hostinger-native-test-pilot.cjs')],{env,cwd:root,encoding:'utf8',timeout:10000});
 assert.equal(pilot.status,1);assert.deepEqual(JSON.parse(pilot.stderr),{status:'failed',error:'isolated_test_pilot_failed'});
 const child=spawn(process.execPath,[path.join(root,'hostinger-preview.cjs')],{env,cwd:root,stdio:['ignore','pipe','pipe']});
 let logs='';child.stdout.on('data',v=>logs+=v);child.stderr.on('data',v=>logs+=v);
 try{
  let health;
  for(let i=0;i<100;i++){
   try{health=await request(port,staging,'/health');break}catch{}
   if(child.exitCode!==null)throw Error('Release exited: '+logs.slice(-3000));
   await new Promise(r=>setTimeout(r,100));
  }
  assert.equal(health?.status,200);assert.equal(JSON.parse(health.body).mode,'functional-frontend');
  for(const locale of ['de','sr']){
   for(const route of ['','auto-check/','business/','akademija/builder/']){
    const r=await request(port,staging,'/'+locale+'/'+route);
    assert.equal(r.status,200,locale+'/'+route);assert.match(r.headers['x-robots-tag'],/noindex/);
   }
   const r=await request(port,'daninihub.com','/'+locale+'/');assert.equal(r.status,200);assert.equal(r.headers['x-robots-tag'],undefined);
  }
  // Exercise actual HTTP delivery using the packaged release and no service credentials.
  for(const locale of ['de','sr']){
   const prefix='/'+locale+'/';
   const material=locale==='de'?'/de/materialien/7-fragen-vor-der-anzahlung.txt':'/sr/materiali/7-pitanja-pre-kapare.txt';
   const disclosure=locale==='de'?'KI-GESTÜTZT':'AI KORIŠĆEN';
   const file=await request(port,'daninihub.com',material);
   assert.equal(file.status,200,material);
   assert.match(file.headers['content-type'],/^text\/plain/i);
   assert.equal((file.body.match(/^[1-7]\. /gm)||[]).length,7);
   assert.ok(file.body.includes(locale==='de'?disclosure:'izrađeno uz podršku AI'),material+' AI disclosure missing');
   for(const slug of ['auto-check/','wissen/produkte/','wissen/auto-praxisfall-anzahlung/']){
    const page=await request(port,'daninihub.com',prefix+slug);
    assert.equal(page.status,200,prefix+slug);
    assert.ok(page.body.includes(material),'Missing free material link '+prefix+slug);
    assert.doesNotMatch(page.body,/danininet\.gumroad\.com/i);
   }
   const checklist=await request(port,'daninihub.com',prefix+'wissen/checkliste/');
   assert.equal(checklist.status,200);
   assert.match(checklist.body,/class="cl-ai-note"/);
   assert.ok(checklist.body.includes(disclosure));
   for(const slug of ['impressum/','datenschutz/','agb/','ai-transparenz/']){
    assert.equal((await request(port,'daninihub.com',prefix+slug)).status,200,prefix+slug);
   }
  }
  console.log('PASS DEMO DE/SR: first-party TXT downloads over HTTP, seven questions, AI disclosure, no Gumroad links, legal routes');
  for(const locale of ['de','sr']){
   const slug=locale==='de'?'ueber-danini':'o-danini';
   const page=await request(port,'daninihub.com','/'+locale+'/'+slug+'/');
   assert.equal(page.status,200,slug);
   assert.match(page.body,/manifesto-toc/);
   assert.match(page.body,/id="faq"/);
   assert.match(page.body,/id="ref-nist"/);
   assert.match(page.body,/application\/ld\+json/);
   assert.match(page.body,/property="og:type" content="article"/);
   assert.ok(page.body.includes(locale==='de'?'KI-GESTÜTZT':'AI KORIŠĆEN'));
   assert.equal((page.body.match(/<h1(?:\s|>)/g)||[]).length,1);
   const ids=new Set([...page.body.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]));
   for(const id of ['origin','method-idea','ai-tool','process','learning','applications','positioning','transparency','value','limits','mission','faq','sources']) {
    assert.ok(ids.has(id),slug+' missing '+id);
    assert.ok(page.body.includes('href="#'+id+'"'),slug+' missing TOC link '+id);
   }
   for(const route of ['akademija/','business/','auto-check/','wissen/','ai-transparenz/']){
    assert.equal((await request(port,'daninihub.com','/'+locale+'/'+route)).status,200,route);
   }
   assert.equal((await request(port,'daninihub.com','/images/danini-method-'+locale+'.svg')).status,200);
  }
  for(const route of ['/api/academy/ai/status','/api/academy/assistant/status','/api/assistant/status']){
   const r=await request(port,'daninihub.com',route);assert.equal(r.status,200,route);assert.equal(JSON.parse(r.body).enabled,false);
   assert.equal((await request(port,staging,route)).status,404,route);
  }
  for (const [route, locale] of [['/danini.html', 'de'], ['/danini-sr.html', 'sr']]) {
   const page = await request(port, staging, route);
   assert.equal(page.status, 200, route);
   assert.match(page.body, new RegExp('<html lang="' + locale + '"'));
   assert.ok(page.body.includes('rel="canonical" href="https://daninihub.com' + route + '"'));
   assert.match(page.headers['x-robots-tag'], /noindex/);
  }
  const tenant=await request(port,'daninihub.com','/api/tenant-config');assert.equal(JSON.parse(tenant.body).enabled,false);
  assert.equal((await request(port,'daninihub.com','/api/vehicle-analysis','POST','{}')).status,503);
  assert.equal((await request(port,'daninihub.com','/api/academy/config')).status,404);
  assert.equal((await request(port,'daninihub.com','/portal/gmail-intake')).status,503);
  for(const route of ['/hostinger-preview.cjs','/hostinger-gmail-job.cjs','/hostinger-b2b-qa-check.cjs','/hostinger-native-test-pilot.cjs','/.env','/_headers','/auto/admin.html'])assert.equal((await request(port,staging,route)).status,404,route);
  assert.match((await request(port,staging,'/robots.txt')).body,/Disallow: \//);
  console.log('PASS packaged Node release: eight DE/SR pages, canonical indexing, staging noindex, AI/Academy/Gmail/B2B closed without credentials, source protection');
 }finally{child.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
