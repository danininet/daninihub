import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {createHmac} from 'node:crypto';
import express from 'express';
import provider from '../../hostinger-ai-provider.cjs';
import runtime from '../../hostinger-ai-runtime.cjs';
import counters from '../../hostinger-vehicle-counters.cjs';
import {handleRequest} from '../../src/request-handler.ts';
const cfg={HOSTINGER_AI_FINANCIAL_GUARD:'true',HOSTINGER_AI_DAILY_MICRO_EUR:'1000',HOSTINGER_AI_MONTHLY_MICRO_EUR:'2000',HOSTINGER_AI_QUALITY_MAX_MICRO_EUR:'100',HOSTINGER_AI_TEXT_MAX_MICRO_EUR:'100',HOSTINGER_PUBLIC_DOMAIN_ENABLED:'true',HOSTINGER_AI_PUBLIC_ENABLED:'true',HOSTINGER_AI_SPEND_APPROVED:'true',HOSTINGER_WORKERS_AI_TOKEN:'fake-token',HOSTINGER_SITE_ASSISTANT_ENABLED:'true',DANINI_TURNSTILE_SITEKEY:'site',DANINI_TURNSTILE_SECRET:'secret'};
test('AI routes require canonical host and explicit spend approval',()=>{
 assert.equal(runtime.aiContext(cfg,'daninihub.com').AI_ENABLED,'true');
 assert.equal(runtime.aiContext(cfg,'gleaming-orangered-crow-58.hostingersite.com'),null);
 for(const patch of [{HOSTINGER_AI_FINANCIAL_GUARD:'false'},{HOSTINGER_AI_FINANCIAL_GUARD:undefined},{HOSTINGER_AI_SPEND_APPROVED:'false'},{HOSTINGER_WORKERS_AI_TOKEN:''},{HOSTINGER_AI_PUBLIC_ENABLED:'false'}])assert.equal(runtime.aiContext({...cfg,...patch},'daninihub.com').AI_ENABLED,'false');
 assert.equal(runtime.aiContext(cfg,'daninihub.com').HOSTINGER_VEHICLE_ENABLED,'false');
 assert.equal(runtime.ROUTES.get('/api/vehicle-analysis')[1],'vehicle');
});
test('provider reserves before inference and blocks unapproved model, excessive tokens and exhausted quota',async()=>{
 const calls=[];
 const ai=provider.createWorkersAI({token:'fake',reserve:async m=>{calls.push('reserve');return true},fetcher:async(u,o)=>{calls.push('fetch');assert.equal(u,provider.BASE+provider.TEXT);assert.equal(o.redirect,'error');return Response.json({success:true,result:{response:'ok'}})}});
 const input={messages:[{role:'system',content:'test'},{role:'user',content:'test'}],max_tokens:380};
 assert.deepEqual(await ai.run(provider.TEXT,input),{response:'ok'});
 await assert.rejects(ai.run('unknown',input));
 await assert.rejects(ai.run(provider.TEXT,{...input,max_tokens:521}));
 assert.deepEqual(calls,['reserve','fetch']);
 const exhausted=provider.createWorkersAI({token:'fake',reserve:async()=>false,fetcher:async()=>assert.fail('unexpected inference')});
 await assert.rejects(exhausted.run(provider.TEXT,input));
});
test('vehicle counter reserves once before handler comparison and rejects arbitrary keys',async()=>{
 let used=0;
 const conn={async beginTransaction(){},async commit(){},async rollback(){},release(){},async execute(sql,args){
 if(sql.startsWith('UPDATE')&&sql.includes('used=used+1')){if(used>=args[1])return [{affectedRows:0}];used++;return [{affectedRows:1}]}
 if(sql.startsWith('SELECT'))return [[{used}]];
 return [{affectedRows:0}];
 }};
 const db=counters.createVehicleCounters({async getConnection(){return conn}});
 const key='vehicle-vision-daily:2026-11-28';
 for(let i=0;i<6;i++){assert.equal(await db.get(key),String(i));await db.put(key,String(i+1),{expirationTtl:90000})}
 assert.equal(await db.get(key),'6');assert.equal(used,6);
 await assert.rejects(db.get('arbitrary'));
});
test('shared handler keeps both assistant paths disabled without configuration',async()=>{
 for(const path of ['/api/assistant/status','/api/academy/assistant/status']){
 const r=await handleRequest(new Request('https://daninihub.com'+path),{});
 assert.equal(r.status,200);assert.equal((await r.json()).enabled,false);
 }
});

test('isolated AI staging requires its own gates and keeps vehicle disabled',async()=>{
 const host='gleaming-orangered-crow-58.hostingersite.com';
 const env={...cfg,HOSTINGER_AI_TEST_ENABLED:'true',HOSTINGER_ACADEMY_TEST_ENABLED:'true',ACADEMY_AUTH_SECRET:'x'.repeat(48),MAIL_TEST_RECIPIENT:'qa@example.test',HOSTINGER_VEHICLE_ANALYSIS_ENABLED:'true'};
 assert.equal(runtime.aiContext(env,host).AI_ENABLED,'false');
 const enabled={...env,HOSTINGER_AI_TEST_SPEND_APPROVED:'true'};
 const ctx=runtime.aiContext(enabled,host);
 assert.equal(ctx.AI_ENABLED,'true');
 assert.equal(ctx.HOSTINGER_AI_TEST_CONTEXT,true);
 assert.equal(ctx.HOSTINGER_VEHICLE_ENABLED,'false');
 assert.equal(ctx.HOSTINGER_SHARED_RATE_KEY,'hostinger-shared-test');
 assert.equal(runtime.aiContext({...enabled,HOSTINGER_AI_PUBLIC_ENABLED:'false'},'daninihub.com').AI_ENABLED,'false');
 assert.equal(runtime.aiContext(enabled,'other.hostingersite.com'),null);
 for(const patch of [{HOSTINGER_AI_FINANCIAL_GUARD:'false'},{HOSTINGER_AI_FINANCIAL_GUARD:undefined},{HOSTINGER_ACADEMY_TEST_ENABLED:'false'},{HOSTINGER_WORKERS_AI_TOKEN:''},{MAIL_TEST_RECIPIENT:''}])assert.equal(runtime.aiContext({...enabled,...patch},host).AI_ENABLED,'false');
 const {originAllowed}=await import('../../workers/danini-academy-ai.mjs');
 assert.equal(originAllowed('https://'+host,ctx),true);
 assert.equal(originAllowed('https://daninihub.com',ctx),false);
 assert.equal(originAllowed('https://'+host,{}),false);
 assert.equal(originAllowed('https://daninihub.com',{}),true);
});

test('staging HTTP AI reads only authenticated test workspace and rejects other projects before inference',async t=>{
 const host='gleaming-orangered-crow-58.hostingersite.com';
 const origin='https://'+host;
 const secret='s'.repeat(64),token='a'.repeat(64);
 const owner='11111111-1111-4111-8111-111111111111';
 const own='22222222-2222-4222-8222-222222222222';
 const other='33333333-3333-4333-8333-333333333333';
 const tokenHash=createHmac('sha256',secret).update('session:'+token).digest('hex');
 const project={id:own,title:'QA ONLY',language:'sr',status:'draft',created_at:1,updated_at:2};
 const env={...cfg,HOSTINGER_PUBLIC_DOMAIN_ENABLED:'false',HOSTINGER_AI_TEST_ENABLED:'true',
  HOSTINGER_AI_TEST_SPEND_APPROVED:'true',HOSTINGER_ACADEMY_TEST_ENABLED:'true',
  ACADEMY_AUTH_SECRET:secret,MAIL_TEST_RECIPIENT:'qa@example.test',BREVO_API_KEY:'fake-mail',
  DANINI_BREVO_SENDER:'qa@example.test',DB_HOST:'mock.invalid',DB_USER:'mock',DB_NAME:'mock'};
 const calls=[],counts=new Map();
 let providerCalls=0,verifyCalls=0,verificationHost=host;
 const pool={
  async execute(sql,args=[]){
   calls.push(sql);
   assert.doesNotMatch(sql,/danini_public_academy_/);
   if(sql.startsWith('CREATE TABLE'))return [{affectedRows:0}];
   if(sql.startsWith('SELECT user_id FROM academy_sessions'))return [args[0]===tokenHash?[{user_id:owner}]:[]];
   if(sql.startsWith('SELECT id,title,language,status')&&sql.includes('WHERE owner_user_id=?'))return [args[0]===owner?[project]:[]];
   if(sql.startsWith('SELECT id,title,language,status')&&sql.includes('WHERE id=? AND owner_user_id=?'))return [args[0]===own&&args[1]===owner?[project]:[]];
   if(sql.startsWith('SELECT step,content_json')){assert.deepEqual(args,[own,own,owner]);return [[{step:'niche',content_json:JSON.stringify({a:'QA only, unverified'}),updated_at:2}]];}
   if(sql.startsWith('INSERT INTO academy_rate_buckets')){counts.set(args[0],(counts.get(args[0])||0)+1);return [{affectedRows:1}];}
   if(sql.startsWith('SELECT count FROM academy_rate_buckets'))return [[{count:counts.get(args[0])}]];
   if(sql.startsWith('INSERT IGNORE INTO danini_ai_daily_quota')){if(!counts.has(args[0]))counts.set(args[0],0);return [{affectedRows:1}];}
   if(sql.startsWith('UPDATE danini_ai_daily_quota SET used=used+1')){const used=counts.get(args[0]);if(used>=args[1])return [{affectedRows:0}];counts.set(args[0],used+1);return [{affectedRows:1}];}
   if(sql.startsWith('UPDATE danini_ai_daily_quota SET used=used+?')){const [cost,key,limit]=args;const used=counts.get(key);if(used>limit)return [{affectedRows:0}];counts.set(key,used+cost);return [{affectedRows:1}];}
   throw Error('Unexpected mock query: '+sql);
  },
  async getConnection(){return {...this,async beginTransaction(){},async commit(){},async rollback(){},release(){}};},
  async end(){}
 };
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  if(url==='https://challenges.cloudflare.com/turnstile/v0/siteverify'){
   verifyCalls++;
   return Response.json({success:true,hostname:verificationHost,action:'danini-assistant'});
  }
  assert.equal(url,provider.BASE+provider.QUALITY_TEXT);
  providerCalls++;
  const body=JSON.parse(options.body);
  assert.equal(body.response_format.type,'json_schema');
  const selected=JSON.parse(body.messages.at(-1).content).selectedProject;
  assert.equal(selected.title,project.title);
  assert.equal(selected.steps[0].fields.a,'QA only, unverified');
  return Response.json({success:true,result:{response:JSON.stringify({answer:'Podatak QA only, unverified nije tržišni dokaz. Potrebno je razgovarati sa potencijalnim kupcima i izmeriti njihov interes za ponuđenu uslugu.',nextStep:'Zabeleži odgovore pet potencijalnih kupaca.',requiresHuman:false,evidence:{step:'niche',field:'a',quote:'QA only, unverified'}})}});
 });
 const app=express();
 runtime.mountHostingerAI(app,express,env,{poolFactory:()=>pool});
 app.use((req,res)=>res.sendStatus(404));
 const server=app.listen(0,'127.0.0.1');
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 if(!server.listening)await new Promise(resolve=>server.once('listening',resolve));
 const port=server.address().port;
 function request(path,{method='GET',cookie=true,requestHost=host,requestOrigin=origin,body}={}){
  return new Promise((resolve,reject)=>{
   const data=body===undefined?undefined:JSON.stringify(body);
   const req=http.request({hostname:'127.0.0.1',port,path,method,headers:{Host:requestHost,
    ...(cookie?{Cookie:'danini_academy_session='+token}:{}),
    ...(data===undefined?{}:{Origin:requestOrigin,'Content-Type':'application/json','Content-Length':Buffer.byteLength(data)})}},res=>{
    let raw='';res.setEncoding('utf8');res.on('data',v=>raw+=v);res.on('end',()=>{let json;try{json=JSON.parse(raw)}catch{}resolve({status:res.statusCode,json,headers:res.headers});});
   });req.on('error',reject);req.setTimeout(5000,()=>req.destroy(Error('timeout')));req.end(data);
  });
 }
 const base='/api/academy/assistant/';
 assert.equal((await request(base+'status',{cookie:false})).status,401);
 assert.equal((await request(base+'projects',{cookie:false})).status,401);
 assert.equal((await request('/api/assistant/status')).status,404);
 assert.equal((await request('/api/vehicle-analysis',{method:'POST',body:{}})).status,404);
 assert.equal((await request(base+'status',{requestHost:'daninihub.com'})).status,404);
 const status=await request(base+'status');
 assert.equal(status.status,200);
 assert.equal(status.json.enabled,true);
 assert.match(status.headers['cache-control'],/no-store/);
 const projects=await request(base+'projects');
 assert.deepEqual(projects.json,{authenticated:true,projects:[{id:own,title:'QA ONLY',language:'sr'}]});
 const prompt={language:'sr',context:'academy',field:'',question:'Proveri pretpostavku iz testnog projekta.',history:[],projectId:own,turnstileToken:'qa-turnstile-token'};
 assert.equal((await request(base+'ask',{method:'POST',body:prompt,cookie:false})).status,401);
 assert.equal((await request(base+'ask',{method:'POST',body:prompt,requestOrigin:'https://daninihub.com'})).status,403);
 assert.equal((await request(base+'ask',{method:'POST',body:{...prompt,projectId:other}})).status,404);
 assert.equal(providerCalls,0);
 assert.equal(verifyCalls,0);
 verificationHost='daninihub.com';
 assert.equal((await request(base+'ask',{method:'POST',body:prompt})).status,403);
 assert.equal(providerCalls,0);
 verificationHost=host;
 for(let i=0;i<8;i++){const r=await request(base+'ask',{method:'POST',body:prompt});assert.equal(r.status,200,JSON.stringify(r.json));assert.equal(r.json.aiUsed,true);}
 assert.equal((await request(base+'ask',{method:'POST',body:prompt})).status,429);
 assert.equal(providerCalls,8);
 assert.ok([...counts.keys()].some(k=>k.startsWith('academy:text:')));
});


test('assistant accepts bounded structured provider formats and rejects invalid output',async()=>{
 const {checked}=await import('../../workers/danini-site-assistant.mjs');
 const answer='Potražnja još nije potvrđena stvarnim dokazima.';
 const nextStep='Razgovaraj sa potencijalnim kupcima.';
 const value={answer,nextStep,requiresHuman:false};
 for(const raw of [value,{response:value},{response:JSON.stringify(value)},{choices:[{message:{content:JSON.stringify(value)}}]},{result:{response:value}},'\x60\x60\x60json\n'+JSON.stringify(value)+'\n\x60\x60\x60',{answer,next_step:nextStep}]){
  const out=checked(raw);assert.equal(out?.answer,answer);assert.equal(out?.nextStep,nextStep);assert.equal(out.unverified,true);
 }
 assert.equal(checked('Odgovor: '+answer+'\nSledeći korak: '+nextStep)?.requiresHuman,true);
 for(const raw of [null,'error','arbitrary text',{answer},{error:'provider failure',response:value},{success:false,result:value},{answer:'short',nextStep},'x'.repeat(65537)])assert.equal(checked(raw),null);
});

 test('staging quality gate rejects question echo and fabricated project evidence',async()=>{
 const {qualityCheck}=await import('../../workers/danini-site-assistant.mjs');
 const question='Koje pretpostavke iz projekta treba prvo proveriti i kako da proverim potraznju?';
 const project={steps:[{step:'offer',fields:{c:'Probni paket od 99 EUR za pet sati rada.'}}]};
 const raw={answer:'Cena od 99 EUR je nepotvrđena hipoteza. Utvrdi da li kupci žele pet sati administrativne podrške i da li taj obim rešava njihov konkretan problem.',nextStep:'Zabeleži reakcije pet potencijalnih kupaca na ponudu.',requiresHuman:false,evidence:{step:'offer',field:'c',quote:'Probni paket od 99 EUR'}};
 assert.ok(qualityCheck(raw,question,project));
 assert.equal(qualityCheck({...raw,answer:question},question,project),null);
 assert.equal(qualityCheck({...raw,evidence:{...raw.evidence,quote:'Potvrđenih 100 kupaca'}},question,project),null);
 assert.equal(qualityCheck({...raw,evidence:undefined},question,project),null);
 const ai=provider.createWorkersAI({token:'fake',reserve:async()=>true,fetcher:async()=>assert.fail('quality model must not run without staging scope')});
 await assert.rejects(ai.run(provider.QUALITY_TEXT,{messages:[{role:'system',content:'test'},{role:'user',content:'test'}],max_tokens:420}));
});

test('production visitor identity persists, stays distinct and rejects tampering',()=>{
 const first=runtime.visitorQuota('', 'test-key');
 const second=runtime.visitorQuota('', 'test-key');
 const token=first.cookie.split(';')[0];
 assert.notEqual(first.key,second.key);
 assert.match(first.cookie,/Path=\/; HttpOnly; Secure; SameSite=Strict/);
 assert.deepEqual(runtime.visitorQuota(token,'test-key'),{key:first.key});
 const forged=token.slice(0,-1)+(token.endsWith('0')?'1':'0');
 assert.notEqual(runtime.visitorQuota(forged,'test-key').key,first.key);
 assert.notEqual(runtime.visitorQuota(token,'different-key').key,first.key);
});

test('limited production visitor cannot consume a shared AI slot',async()=>{
 const {quota}=await import('../../workers/danini-academy-ai.mjs');
 const counts=new Map();
 const env={HOSTINGER_VISITOR_RATE_KEY:'visitor-one',DANINI_DB:{
  prepare:()=>({bind:key=>({first:async()=>{
   const count=(counts.get(key)||0)+1;
   counts.set(key,count);
   return {count};
  }})})
 }};
 assert.equal(await quota(env,'visitor-one'),'ok');
 assert.equal(await quota(env,'visitor-one'),'ok');
 assert.equal(await quota(env,'visitor-one'),'limited');
 assert.equal(await quota(env,'visitor-two'),'ok');
 const global=[...counts.entries()].find(([key])=>key.startsWith('academy-ai-global:'));
 assert.equal(global[1],3);
});
