const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {stageConfig,sendStageResponse}=require('../hostinger-autocheck-stage.cjs');
const {stageStarterPackConfig}=require('../hostinger-starter-pack-stage.cjs');
const {stageRfqCreditConfig}=require('../hostinger-rfq-credit-stage.cjs');
const ctx={production:false,origin:'https://gleaming-orangered-crow-58.hostingersite.com'};
const env={HOSTINGER_AUTOCHECK_SANDBOX_ENABLED:'true',HOSTINGER_AUTOCHECK_SANDBOX_APPROVED:'true',HOSTINGER_AUTOCHECK_FIXTURE_ONLY:'true',HOSTINGER_AUTOCHECK_SANDBOX_TAX_APPROVED:'true',HOSTINGER_AUTOCHECK_SANDBOX_TAX_MODE:'none',HOSTINGER_AUTOCHECK_STRIPE_TEST_KEY:'sk_test_fixture',HOSTINGER_AUTOCHECK_STRIPE_ACCOUNT:'acct_fixture',HOSTINGER_AUTOCHECK_STRIPE_TEST_PRICE:'price_fixture',HOSTINGER_AUTOCHECK_STRIPE_WEBHOOK_SECRET:'whsec_fixture'};
test('actual stage config never enables public or missing flags, live secret or unapproved tax',()=>{assert.equal(stageConfig(env,ctx).config.production,false);assert.equal(stageConfig(env,ctx).config.taxMode,'none');for(const patch of [{HOSTINGER_AUTOCHECK_SANDBOX_ENABLED:'false'},{HOSTINGER_AUTOCHECK_SANDBOX_APPROVED:''},{HOSTINGER_AUTOCHECK_FIXTURE_ONLY:'false'},{HOSTINGER_AUTOCHECK_SANDBOX_TAX_APPROVED:'false'},{HOSTINGER_AUTOCHECK_SANDBOX_TAX_MODE:'inclusive'},{HOSTINGER_AUTOCHECK_STRIPE_TEST_KEY:'sk_live_fixture'}])assert.equal(stageConfig({...env,...patch},ctx),null);assert.equal(stageConfig(env,{...ctx,production:true}),null);assert.equal(stageConfig(env,{...ctx,origin:'https://daninihub.com'}),null);});
test('binary response goes through Express as Buffer without text conversion, security headers intact',async()=>{const bytes=Buffer.from([37,80,68,70,45,255,0,254]);const response=new Response(bytes,{headers:{'content-type':'application/pdf','cache-control':'private, no-store','content-disposition':'attachment; filename="fixture.pdf"'}});const out={set(v){this.headers=v},status(v){this.code=v;return this},send(v){this.body=v;return this}};await sendStageResponse(out,response);assert.equal(out.code,200);assert.ok(Buffer.isBuffer(out.body));assert.deepEqual(out.body,bytes);assert.equal(out.headers['cache-control'],'private, no-store');});
test('hostinger existing academy mount routes to stage-only module and preserves legacy text response',()=>{const s=fs.readFileSync('hostinger-academy.cjs','utf8');assert.match(s,/stageConfig\(env,\s*ctx\)/);assert.match(s,/autocheck\/.*webhook/);assert.match(s,/stripe-signature/);assert.match(s,/sendStageResponse\(res,\s*response\)/);assert.match(s,/res.status\(response.status\).send\(await response.text\(\)\)/);});
test('mount registers actual stage path with bounded raw middleware, rejects public and wrong origin before parsing',()=>{
 const vm=require('node:vm');const source=fs.readFileSync('hostinger-academy.cjs','utf8'),registrations=[];
 const mod={exports:{}},loads=[];const fakeRequire=name=>{
  loads.push(name);
  if(name==='./importos-store.js')return {createImportOSStore:()=>({connectionOptions:{}})};
  if(name==='./hostinger-academy-db.cjs')return {initializeAcademy:()=>{throw Error('must not DB before gating')}};
  if(name==='./hostinger-assets.cjs')return {publicDomainEnabled:()=>true};
  if(name==='./hostinger-membership.cjs')return require('../hostinger-membership.cjs');
  if(name==='./hostinger-commerce-qa.cjs')return require('../hostinger-commerce-qa.cjs');
  if(name==='./hostinger-starter-pack-stage.cjs')return {stageStarterPackConfig,createStarterPackStageDependencies:()=>{throw Error('must not stage deps before gate')}};
  if(name==='./hostinger-rfq-credit-stage.cjs')return {stageRfqCreditConfig,createRfqCreditStageDependencies:()=>{throw Error('must not RFQ stage deps before gate')}};
  if(name==='./hostinger-autocheck-stage.cjs')return {stageConfig,createStageDependencies:()=>{throw Error('must not stage deps before gate')},sendStageResponse};
  throw Error('unexpected '+name);
 };
 vm.runInNewContext(source,{require:fakeRequire,module:mod,exports:mod.exports,Headers,Request,Response,Map,Promise,process});
 const app={all(pattern,...handlers){registrations.push({pattern,handlers})}},parsed=[];
 const express={raw(opts){return (req,res,next)=>{parsed.push(opts);next()}}};
 mod.exports.mountHostingerAcademy(app,express,{...env,HOSTINGER_STARTER_PACK_SANDBOX_ENABLED:'true',HOSTINGER_STARTER_PACK_SANDBOX_APPROVED:'true',HOSTINGER_STARTER_PACK_SANDBOX_TAX_APPROVED:'true',HOSTINGER_STARTER_PACK_SANDBOX_TAX_MODE:'none',HOSTINGER_STARTER_PACK_STRIPE_TEST_KEY:'sk_test_example',HOSTINGER_STARTER_PACK_STRIPE_ACCOUNT:'acct_fixture',HOSTINGER_STARTER_PACK_STRIPE_TEST_PRICE:'price_fixture_starter',HOSTINGER_STARTER_PACK_STRIPE_WEBHOOK_SECRET:'whsec_fixture',HOSTINGER_STARTER_PACK_TEST_AMOUNT_CENTS:'1234',HOSTINGER_STARTER_PACK_PRIVATE_ZIP:'/var/lib/danini/pack.zip',HOSTINGER_ACADEMY_TEST_ENABLED:'true',MAIL_TEST_RECIPIENT:'test@example.invalid',ACADEMY_AUTH_SECRET:'x'.repeat(50)});
 const prefix='/api/academy/autocheck/',reg=registrations.find(x=>x.pattern.test(prefix+'webhook'));assert.ok(reg);
 for(const a of ['candidate','candidate-pdf','generate-candidate'])assert.ok(reg.pattern.test(prefix+'orders/00000000-0000-4000-8000-000000000001/'+a),a);
 function invoke(path,hostname,method,origin,selected=reg){let called=0;const res={code:200,sendStatus(v){this.code=v},status(v){this.code=v;return this},json(v){this.value=v}};selected.handlers[0]({path,hostname,method,get(n){return n==='origin'?origin:undefined}},res,()=>called++);return {res,called}}
 assert.equal(invoke(prefix+'webhook','daninihub.com','POST',null).res.code,404);assert.equal(parsed.length,0);
 assert.equal(invoke(prefix+'orders','gleaming-orangered-crow-58.hostingersite.com','POST','https://evil.invalid').res.code,403);assert.equal(parsed.length,0);
 assert.equal(invoke(prefix+'webhook','gleaming-orangered-crow-58.hostingersite.com','GET',null).res.code,405);
 assert.equal(invoke(prefix+'webhook','gleaming-orangered-crow-58.hostingersite.com','POST',null).called,1);assert.equal(parsed.at(-1).limit,100000);assert.equal(parsed.at(-1).inflate,false);
 assert.equal(invoke(prefix+'orders','gleaming-orangered-crow-58.hostingersite.com','POST',ctx.origin).called,1);assert.equal(parsed.at(-1).limit,15000);
 const starter=registrations.find(x=>x.pattern.test('/api/academy/starter-pack/webhook'));assert.ok(starter);
 const prev=parsed.length;assert.equal(invoke('/api/academy/starter-pack/webhook','daninihub.com','POST',null,starter).res.code,404);assert.equal(parsed.length,prev);
 assert.equal(invoke('/api/academy/starter-pack/orders','gleaming-orangered-crow-58.hostingersite.com','POST','https://evil.invalid',starter).res.code,403);
 assert.equal(invoke('/api/academy/starter-pack/webhook','gleaming-orangered-crow-58.hostingersite.com','POST',null,starter).called,1);assert.equal(parsed.at(-1).limit,100000);
 const rfq=registrations.find(x=>x.pattern.test('/api/academy/rfq-credit/webhook'));assert.ok(rfq);
 const prevRfq=parsed.length;assert.equal(invoke('/api/academy/rfq-credit/webhook','daninihub.com','POST',null,rfq).res.code,404);assert.equal(invoke('/api/academy/rfq-credit/webhook','gleaming-orangered-crow-58.hostingersite.com','POST',null,rfq).res.code,404);assert.equal(parsed.length,prevRfq);
 for(const plan of ['office','team']){const path='/api/academy/'+plan+'-membership/webhook';const route=registrations.find(x=>x.pattern.test(path));assert.ok(route);assert.equal(invoke(path,'daninihub.com','POST',null,route).res.code,404);assert.equal(invoke(path,'gleaming-orangered-crow-58.hostingersite.com','POST',null,route).res.code,404);}
 assert.equal(registrations.filter(x=>x.pattern.test('/api/academy/projects')).length,1);assert.equal(registrations.filter(x=>x.pattern.test('/api/academy/rfq')).length,1);
});
test('private AI candidate review requires independent opt-in and cannot be mounted on production',()=>{assert.equal(stageConfig(env,ctx).config.aiCandidateDeliveryApproved,false);const e={...env,HOSTINGER_AUTOCHECK_AI_CANDIDATE_REVIEW_APPROVED:'true'};assert.equal(stageConfig(e,ctx).config.aiCandidateDeliveryApproved,true);assert.equal(stageConfig(e,ctx).config.aiCandidateApproved,true);assert.equal(stageConfig(e,{...ctx,production:true}),null);});
test('AI generation requires independent explicit approval and server-only credentials',()=>{
 const review={...env,HOSTINGER_AUTOCHECK_AI_CANDIDATE_REVIEW_APPROVED:'true'};
 assert.equal(stageConfig(review,ctx).config.aiCandidateGenerationApproved,false);
 const approved={...review,HOSTINGER_AUTOCHECK_AI_CANDIDATE_GENERATION_APPROVED:'true',HOSTINGER_AUTOCHECK_OPENROUTER_KEY:'sk-or-v1-fixture',DANINI_TURNSTILE_SECRET:'q'.repeat(48)};
 assert.equal(stageConfig(approved,ctx).config.aiCandidateGenerationApproved,true);
 assert.equal(stageConfig({...approved,DANINI_TURNSTILE_SECRET:''},ctx).config.aiCandidateGenerationApproved,false);
 assert.equal(stageConfig({...approved,HOSTINGER_AUTOCHECK_OPENROUTER_KEY:''},ctx).config.aiCandidateGenerationApproved,false);
 assert.equal(stageConfig({...approved,HOSTINGER_AUTOCHECK_AI_CANDIDATE_REVIEW_APPROVED:'false'},ctx).config.aiCandidateGenerationApproved,false);
});

test('canonical public host QA is explicit, owner-only, and never enables live billing',()=>{
 const h={production:true,hostname:'daninihub.com',origin:'https://daninihub.com'};
 const q={HOSTINGER_COMMERCE_QA_ON_PUBLIC_HOST:'true',HOSTINGER_COMMERCE_QA_OWNER_ID:'a1111111-2222-4333-8444-555555555555',HOSTINGER_COMMERCE_QA_ACTOR_ID:'b1111111-2222-4333-8444-555555555555'};
 assert.equal(stageConfig(env,h),null);
 assert.equal(stageConfig({...env,...q,HOSTINGER_COMMERCE_QA_ACTOR_ID:q.HOSTINGER_COMMERCE_QA_OWNER_ID},h),null);
 assert.equal(stageConfig({...env,...q,HOSTINGER_AUTOCHECK_STRIPE_TEST_KEY:'sk_live_fixture'},h),null);
 assert.equal(stageConfig({...env,...q},{...h,hostname:'www.daninihub.com'}),null);
 const c=stageConfig({...env,...q},h).config;
 assert.equal(c.mode,'sandbox');assert.equal(c.production,false);assert.equal(c.fixtureOnly,true);
 assert.equal(c.sandboxOrigin,h.origin);assert.equal(c.qaOwnerId,q.HOSTINGER_COMMERCE_QA_OWNER_ID);assert.equal(c.qaActorId,q.HOSTINGER_COMMERCE_QA_ACTOR_ID);
});
