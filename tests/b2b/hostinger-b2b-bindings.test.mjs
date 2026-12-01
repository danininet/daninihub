import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {request as httpRequest} from 'node:http';
import * as core from '../../src/request-handler.ts';
import {env, valid} from './helpers.mjs';
import qaDatabase from '../../hostinger-b2b-qa-db.cjs';
import qaWorkflow from '../../hostinger-b2b-qa-workflow.cjs';
import {digest, hmac} from '../../src/security/http.ts';
const {handleRequest}=core;
import d1 from '../../hostinger-b2b-d1.cjs';
import services from '../../hostinger-b2b-services.cjs';
import runtime from '../../hostinger-b2b-runtime.cjs';

const id='12345678-1234-4234-8234-123456789abc';
const decision='87654321-1234-4234-8234-123456789abc';
const key='cases/'+id+'/draft.json';
const select='SELECT reference,status,created_at,expires_at,draft_hash FROM cases WHERE id=? AND expires_at>?';
const write="UPDATE cases SET status='received' WHERE id=? AND status='storing'";
const result=(data)=>Response.json({success:true,result:data});
const config={
 HOSTINGER_PUBLIC_DOMAIN_ENABLED:'true',HOSTINGER_B2B_PUBLIC_ENABLED:'true',
 DB_HOST:'127.0.0.1',DB_USER:'test',DB_NAME:'test',
 TOKEN_SECRET:'a'.repeat(48),RATE_SECRET:'b'.repeat(48),DIRECTOR_HMAC_SECRET:'c'.repeat(48),
 ACCESS_TEAM_DOMAIN:'https://test.cloudflareaccess.com',ACCESS_AUD:'aud-test',DIRECTOR_EMAIL:'owner@example.test',
 DANINI_TURNSTILE_SECRET:'captcha-test',DANINI_TURNSTILE_SITEKEY:'site-test',
 BREVO_API_KEY:'brevo-test',DANINI_BREVO_SENDER:'sender@example.test',DANINI_NOTIFY_TO:'owner@example.test',
 DANINI_PACKAGE_D1_READ_TOKEN:'premium-read'
};
test('B2B is locked to canonical host, explicit gates and independent credentials',()=>{
 const bindings={production:{storage:{db:{},documents:{}}},loadCore:()=>core};
 const context=runtime.createB2BContext(config,'daninihub.com',bindings);
 assert.equal(context.B2B_DELIVERY_HOLD,'true');
 assert.equal(context.BREVO_API_KEY,undefined);
 assert.equal(context.MAIL_TEST_RECIPIENT,undefined);
 for(const host of ['www.daninihub.com','gleaming-orangered-crow-58.hostingersite.com','evil.test'])assert.equal(runtime.createB2BContext(config,host,bindings),null);
 for(const patch of [{HOSTINGER_PUBLIC_DOMAIN_ENABLED:'false'},{HOSTINGER_B2B_PUBLIC_ENABLED:'false'},{TOKEN_SECRET:'short'},{RATE_SECRET:config.TOKEN_SECRET},{ACCESS_AUD:''}])assert.equal(runtime.createB2BContext({...config,...patch},'daninihub.com',bindings),null);
 assert.equal(runtime.routeMethod('/api/danini/digital/status'),null);
 assert.equal(runtime.routeMethod('/api/academy/config'),null);
 assert.equal(runtime.routeMethod('/portal/gmail-intake'),null);
 assert.equal(runtime.routeMethod('/portal/approve/'+id),'POST');
 assert.equal(runtime.routeMethod('/api/case/'+id),'GET');
 assert.equal(runtime.routeMethod('/portal/approve/../../x'),null);
});
test('D1 uses parameter binding and separate credentials, rejects arbitrary SQL',async()=>{
 const calls=[];
 const db=d1.createB2BD1({readToken:'read',writeToken:'write',fetcher:async(url,opts)=>{
  assert.equal(url,d1.D1_URL);assert.equal(opts.redirect,'error');
  const body=JSON.parse(opts.body);calls.push({body,auth:opts.headers.Authorization});
  return result((body.batch||[body]).map(x=>({success:true,results:x.sql.startsWith('SELECT ')?[{status:'received'}]:[],meta:{changes:1}})));
 }});
 assert.deepEqual(await db.prepare(select).bind(id,42).first(),{status:'received'});
 assert.equal(calls[0].auth,'Bearer read');
 assert.deepEqual(calls[0].body.params,[id,42]);
 assert.equal((await db.prepare(write).bind(id).run()).meta.changes,1);
 assert.equal(calls[1].auth,'Bearer write');
 assert.equal((await db.batch([db.prepare(select).bind(id,42),db.prepare(write).bind(id)])).length,2);
 assert.equal(calls[2].auth,'Bearer write');
 assert.throws(()=>db.prepare('DELETE FROM cases'));
 assert.throws(()=>db.prepare(select).bind(id));
 await assert.rejects(db.batch([{}]));
 assert.equal(calls.length,3);
});
test('D1 fails closed on provider refusal or malformed batch responses',async()=>{
 for(const response of [()=>new Response('denied',{status:403}),()=>result([{success:false,results:[],meta:{changes:0}}]),()=>result([])]){
  const db=d1.createB2BD1({readToken:'read',writeToken:'write',fetcher:async()=>response()});
  await assert.rejects(db.prepare(select).bind(id,42).first());
 }
});
test('private R2 accepts only bounded case JSON and exact acknowledged writes',async()=>{
 const calls=[];
 const r2=services.createB2BR2({readToken:'read',writeToken:'write',fetcher:async(url,opts)=>{
  calls.push({url,opts});assert.equal(opts.redirect,'error');
  assert.equal(url,services.R2+key);
  if(opts.method==='PUT')return result({key});
  return Response.json({summary:'example'});
 }});
 assert.deepEqual(await (await r2.get(key)).json(),{summary:'example'});
 await r2.put(key,'{"summary":"new"}');
 assert.equal(calls[0].opts.headers.Authorization,'Bearer read');
 assert.equal(calls[1].opts.headers.Authorization,'Bearer write');
 await assert.rejects(r2.get('cases/../private.json'));
 await assert.rejects(r2.put(key,'invalid-json'));
 await assert.rejects(r2.put(key,JSON.stringify({data:'x'.repeat(300000)})));
 assert.equal(calls.length,2);
 const wrong=services.createB2BR2({readToken:'read',writeToken:'write',fetcher:async()=>result({key:'wrong'})});
 await assert.rejects(wrong.put(key,'{}'));
});
test('workflow validates creation, existing status and decision acknowledgment',async()=>{
 const calls=[];
 const wf=services.createB2BWorkflow({readToken:'read',writeToken:'write',fetcher:async(url,opts)=>{
  calls.push({url,opts});
  if(url.endsWith('/events/director-decision'))return result({instanceId:id});
  if(opts.method==='POST')return result({id,status:'queued'});
  return result({status:'waiting'});
 }});
 const instance=await wf.create({id,params:{caseId:id}});
 assert.equal(calls[0].url,services.WORKFLOW);
 assert.deepEqual(JSON.parse(calls[0].opts.body),{instance_id:id,params:JSON.stringify({caseId:id})});
 assert.deepEqual(await instance.status(),{status:'waiting'});
 await instance.sendEvent({type:'director-decision',payload:{decisionId:decision}});
 assert.deepEqual(JSON.parse(calls[2].opts.body),{decisionId:decision});
 await assert.rejects(instance.sendEvent({type:'other',payload:{decisionId:decision}}));
 await assert.rejects(wf.create({id,params:{caseId:decision}}));
 await assert.rejects(wf.get('../escape'));
 assert.equal(calls.length,3);
 const wrong=services.createB2BWorkflow({readToken:'read',writeToken:'write',fetcher:async()=>result({instanceId:decision})});
 await assert.rejects((await wrong.get(id)).sendEvent({type:'director-decision',payload:{decisionId:decision}}));
});
test('Express dispatch preserves staging and protected routes; invalid credentials never read a case',async t=>{
 const app=express();
 let invoked=0;
 runtime.mountHostingerB2B(app,express,config,()=>({handleRequest:(request,env)=>{invoked++;return handleRequest(request,env);}}));
 app.use((_req,res)=>res.status(404).json({fallback:true}));
 const server=app.listen(0,'127.0.0.1');
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 if(!server.listening)await new Promise(resolve=>server.once('listening',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 // Fetch implementations may rewrite Host; use the HTTP transport directly.
 const get=(path,init={},host='daninihub.com')=>new Promise((resolve,reject)=>{
  const req=httpRequest(base+path,{method:init.method||'GET',headers:{Host:host,...init.headers,...(init.body?{'Content-Length':Buffer.byteLength(init.body)}:{})}},res=>{
   const chunks=[];res.on('data',chunk=>chunks.push(chunk));res.on('error',reject);
   res.on('end',()=>resolve(new Response(Buffer.concat(chunks),{status:res.statusCode,headers:res.headers})));
  });
  req.on('error',reject);req.setTimeout(5000,()=>req.destroy(new Error('test timeout')));
  req.end(init.body);
 });
 assert.equal((await get('/api/tenant-config',{},'gleaming-orangered-crow-58.hostingersite.com')).status,404);
 assert.equal(invoked,0);
 const cfg=await get('/api/tenant-config');
 assert.equal(cfg.status,200);
 assert.equal((await cfg.json()).enabled,true);
 assert.match(cfg.headers.get('x-robots-tag'),/noindex/);
 assert.equal((await get('/portal/')).status,401);
 assert.equal((await get('/portal/cases')).status,401);
 assert.equal((await get('/api/case/'+id)).status,404);
 assert.equal((await get('/api/intake',{method:'POST',headers:{origin:'https://evil.test','content-type':'application/json'},body:'{}'})).status,403);
 assert.equal((await get('/portal/approve/'+id,{method:'GET'})).status,405);
 assert.equal((await get('/api/danini/digital/status')).status,404);
 assert.equal(invoked,4);
});

test('no-send B2B QA never calls provider and fails closed outside dedicated staging',async t=>{
 const {mail}=await import('../../src/lib/mail.ts');
 const {ready}=await import('../../src/api/intake.ts');
 t.mock.method(globalThis,'fetch',async()=>assert.fail('no external mail in QA'));
 const rows=new Map();
 const qa={...config,B2B_ACTIVE:'true',B2B_QA_NO_SEND:'true',AI_ENABLED:'false',
 SITE_ORIGIN:'https://danini-b2b-staging.dragangaganet.workers.dev',
 MAIL_TEST_RECIPIENT:'qa@example.test',DANINI_NOTIFY_TO:'qa@example.test',
 BREVO_API_KEY:undefined,DOCUMENTS:{},INTAKE_WORKFLOW:{},
 DANINI_DB:{prepare(sql){assert.match(sql,/qa_suppressed/);return {bind(key,caseId,created){return {async run(){rows.set(key,{caseId,created});return {meta:{changes:1}}}}}}}}};
 assert.equal(ready(qa),true);
 for(const kind of ['receipt','director','final']){
  assert.equal(await mail(qa,id,kind,{to:[{email:'qa@example.test'}]}),false);
 }
 assert.equal(rows.size,3);
 await mail(qa,id,'final',{to:[{email:'qa@example.test'}]});
 assert.equal(rows.size,3);
 await assert.rejects(mail(qa,id,'receipt',{to:[{email:'other@example.test'}]}),/TEST_RECIPIENT_ONLY/);
 for(const patch of [{SITE_ORIGIN:'https://daninihub.com'},{AI_ENABLED:'true'},{MAIL_TEST_RECIPIENT:undefined}]){
  assert.equal(ready({...qa,...patch}),false);
  await assert.rejects(mail({...qa,...patch},id,'receipt',{to:[{email:'qa@example.test'}]}),/QA_SCOPE_INVALID/);
 }
 assert.equal(ready({...qa,DANINI_NOTIFY_TO:'other@example.test'}),false);
});

for(const production of [false,true])test('Hostinger '+(production?'production recovery and atomic storage':'staging intake and approval')+' suppresses mail', async t => {
 const host=production?'daninihub.com':'gleaming-orangered-crow-58.hostingersite.com';
 const prefix=production?'danini_b2b_prod_':'danini_b2b_qa_';
 const hold=production?'authorization_hold':'qa_suppressed';
 let interruptStorage=production;
 let interruptRelease=production;
 const settings={
  ...config,
  HOSTINGER_B2B_STAGING_NO_SEND_VERIFIED:'true',
  MAIL_TEST_RECIPIENT:'qa@example.test',
 };
 const {DANINI_DB:{db}}=env();
 db.exec('CREATE TABLE objects (object_key TEXT PRIMARY KEY, body TEXT NOT NULL)');
 const sqlCalls=[];
 const fixturePool={
  async execute(sql,params=[]){
   sqlCalls.push(sql);
   if(sql.startsWith('SELECT GET_LOCK'))return [[{acquired:1}]];
   if(sql.startsWith('SELECT RELEASE_LOCK'))return [[{released:1}]];
   assert.ok(sql.includes(prefix),sql);
   if(interruptStorage&&sql.startsWith('INSERT INTO '+prefix+'objects')){interruptStorage=false;throw Error('interrupted storage');}
   if(sql.startsWith('CREATE TABLE'))return [{}];
   const translated=sql.replaceAll(prefix,'').replace(/^INSERT IGNORE /,'INSERT OR IGNORE ')
    .replace(' ORDER BY review_deadline LIMIT 100','')
    .replace('ON DUPLICATE KEY UPDATE count=count+1','ON CONFLICT(key) DO UPDATE SET count=count+1')
    .replace('ON DUPLICATE KEY UPDATE body=VALUES(body)','ON CONFLICT(object_key) DO UPDATE SET body=excluded.body');
   const stmt=db.prepare(translated);
   return sql.startsWith('SELECT ')?[stmt.all(...params)]:[{affectedRows:Number(stmt.run(...params).changes)}];
  },
  async getConnection(){
   return {...fixturePool,async beginTransaction(){db.exec('BEGIN');},async commit(){db.exec('COMMIT');},async rollback(){db.exec('ROLLBACK');},release(){},destroy(){}};
  }
 };
 const fetchCalls=[];
 const fetcher=async(url)=>{
  fetchCalls.push(url);
  assert.equal(url,'https://challenges.cloudflare.com/turnstile/v0/siteverify');
  return Response.json({success:true,hostname:host,action:'b2b-intake'});
 };
 t.mock.method(globalThis,'fetch',fetcher);
 const bound={storage:qaDatabase.createStorage(fixturePool,production),withLock:qaWorkflow.createQaLock(fixturePool,production)};
 const deps={[production?'production':'qa']:bound,loadCore:()=>({...core,async releaseReport(...args){
  if(interruptRelease){interruptRelease=false;throw Error('interrupted release');}
  return core.releaseReport(...args);
 }})};
 const context=runtime.createB2BContext(settings,host,deps);
 const {ready}=await import('../../src/api/intake.ts');
 assert.equal(ready(context),true);
 assert.equal(context.BREVO_API_KEY,undefined);
 const origin='https://'+host;
 const intakeBody=JSON.stringify({...valid(),email:'qa@example.test'});
 const intake=()=>handleRequest(new Request(origin+'/api/intake',{method:'POST',headers:{
  origin,'content-type':'application/json','idempotency-key':'hostinger-qa-idempotency-test',
 },body:intakeBody}),context);
 if(production){
  assert.equal((await intake()).status,503);
  assert.equal(db.prepare('SELECT count(*) AS n FROM cases').get().n,0);
 }
 const first=await intake();
 assert.equal(first.status,202);
 const {caseId,accessToken}=await first.json();
 const repeat=await intake();
 assert.equal(repeat.status,202);
 assert.equal((await repeat.json()).caseId,caseId);
 const status=async()=>handleRequest(new Request(origin+'/api/case/'+caseId,{headers:{authorization:'Bearer '+accessToken}}),context);
 const waiting=await (await status()).json();
 assert.equal(waiting.status,'awaiting_approval');
 assert.equal(waiting.preliminary.generatedBy,'rules');
 assert.equal(db.prepare('SELECT count(*) AS n FROM cases').get().n,1);
 const draftHash=db.prepare('SELECT draft_hash FROM cases WHERE id=?').get(caseId).draft_hash;
 const approvalPath='/portal/approve/'+caseId;
 const approvalBody=JSON.stringify({decision:'approve',draftHash});
 const time=String(Math.floor(Date.now()/1000)),nonce='hostinger-qa-approval-0001';
 const signature=await hmac(context.DIRECTOR_HMAC_SECRET,['POST',approvalPath,time,nonce,await digest(approvalBody)].join('\n'));
 const approved=await handleRequest(new Request(origin+approvalPath,{method:'POST',headers:{origin,
  'content-type':'application/json','x-danini-timestamp':time,'x-danini-nonce':nonce,'x-danini-signature':signature,
 },body:approvalBody}),context);
 assert.equal(approved.status,production?202:200);
 assert.deepEqual(await approved.json(),{recorded:true,eventDelivered:!production});
 if(production){
  assert.equal(db.prepare('SELECT delivery_status FROM cases WHERE id=?').get(caseId).delivery_status,'not_sent');
  assert.equal((await qaWorkflow.recoverProduction(context)).checked,1);
  assert.equal((await qaWorkflow.recoverProduction(context)).checked,0);
 }
 assert.equal((await (await status()).json()).status,'approved');
 assert.equal(db.prepare('SELECT delivery_status FROM cases WHERE id=?').get(caseId).delivery_status,hold);
 const outbox=db.prepare('SELECT state,provider_id FROM mail_outbox').all();
 assert.equal(outbox.length,3);
 assert.ok(outbox.every(row=>row.state===hold&&row.provider_id===null));
 assert.ok(sqlCalls.some(sql=>sql.startsWith('INSERT INTO '+prefix+'objects')));
 assert.equal(fetchCalls.length,production?3:2);
 if(production)return;
 for(const overrides of [
  {HOSTINGER_B2B_STAGING_NO_SEND_VERIFIED:'false'},
  {DIRECTOR_HMAC_SECRET:'too-short'},
  {MAIL_TEST_RECIPIENT:'qa@example.test,other@example.test'},
  {DANINI_TURNSTILE_SITEKEY:''},
 ])assert.equal(runtime.createB2BContext({...settings,...overrides},host,deps),null);
 assert.equal(runtime.createB2BContext(settings,host),null);

});
