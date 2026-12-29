import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,randomUUID} from 'node:crypto';
import Stripe from 'stripe';
import {embeddedPool} from './qa-pool.mjs';
import academy from '../../hostinger-academy-db.cjs';
import {authenticate} from '../../src/academy/auth.mjs';
import {prepareAutoCheckMock} from '../../core/autocheck-sandbox.mjs';
import {daniniBrandLogo} from '../../src/lib/danini-brand-logo.ts';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createSandboxOrderStore,initializeSandboxOrders} from '../../core/autocheck-sandbox-orders.mjs';
const a='a1111111-2222-4333-8444-555555555555',b='b1111111-2222-4333-8444-555555555555', secret='fixture-secret-'.repeat(6),tokenA='a'.repeat(64),tokenB='b'.repeat(64);
const request=t=>new Request('https://fixture.invalid/api/academy/autocheck',{headers:{cookie:'danini_academy_session='+t}});
const stripe=new Stripe('sk_test_fixture_only'),config={mode:'sandbox',taxMode:'none',taxApproved:true,production:false,enabled:true,account:'acct_fixture_danini',priceId:'price_fixture_auto',signingSecret:'whsec_fixture_only'};
let pool,db,store,env;
async function setup(){pool=embeddedPool();db=await academy.initializeAcademy(pool,false);await initializeSandboxOrders(pool,config);store=createSandboxOrderStore(pool,config);env={ACADEMY_AUTH_ENABLED:'true',ACADEMY_AUTH_SECRET:secret,SITE_ORIGIN:'https://fixture.invalid',DANINI_TURNSTILE_SITEKEY:'fixture',DANINI_TURNSTILE_SECRET:'fixture',BREVO_API_KEY:'fixture',DANINI_BREVO_SENDER:'fixture',ACADEMY_INVITE_ONLY:'true',MAIL_TEST_RECIPIENT:'fixture@example.invalid',DANINI_DB:db};}
before(async()=>{await setup();for(const [id,t] of [[a,tokenA],[b,tokenB]]){await pool.execute('INSERT IGNORE INTO academy_users(id,created_at) VALUES (?,?)',[id,1]);await pool.execute('INSERT INTO academy_sessions(id,user_id,token_hash,expires_at,created_at) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE expires_at=VALUES(expires_at),revoked_at=NULL',[randomUUID(),id,createHmac('sha256',secret).update('session:'+t).digest('hex'),Math.floor(Date.now()/1000)+3600,1]);}});
after(async()=>{if(pool)await pool.end()});
const signed=e=>{const body=Buffer.from(JSON.stringify(e));return {rawBody:body,signature:stripe.webhooks.generateTestHeaderString({payload:body.toString(),secret:config.signingSecret,timestamp:Math.floor(Date.now()/1000)})}};
async function prepare(owner,locale,label){const actor=await authenticate(request(owner),env);const draft=prepareAutoCheckMock(actor,{language:locale,listing:label,sourceUrl:'https://www.mobile.de/',priceCents:locale==='sr'?890000:1200000,travelCents:20000,budgetCents:1500000,answers:{documents:null,seller:null,condition:locale==='sr'?'Prodavac navodi da vozilo nema oštećenja; nije nezavisno provereno.':'Verkäufer gibt einen reparierten Seitenschaden an; nicht unabhängig geprüft.',costs:null}},{mode:'MOCK',language:locale,questions:[{field:'documents',text:locale==='sr'?'Da li je dostupan važeći tehnički izveštaj?':'Ist ein gültiger HU-Bericht vorhanden?'}]});const order=await store.create(actor,{...draft,language:locale});return {actor,order:await store.bindCheckout(actor,order.id,'cs_test_'+order.id)}}
function fixture(o,patch={}){const intent='pi_fixture_'+o.id,charge='ch_fixture_'+o.id;const metadata={order_id:o.id,owner_id:o.ownerId,sku:o.sku};const pi={id:intent,livemode:false,status:'succeeded',amount_received:2900,currency:'eur',latest_charge:{id:charge,object:'charge',livemode:false,paid:true,refunded:false,amount_refunded:0,payment_intent:intent,amount:2900,currency:'eur'}};
 const sess={id:o.sessionId,livemode:false,mode:'payment',status:'complete',payment_status:'paid',currency:'eur',amount_total:2900,automatic_tax:{enabled:false},total_details:{amount_tax:0},metadata,payment_intent:pi,line_items:{has_more:false,data:[{quantity:1,price:{id:config.priceId,livemode:false,currency:'eur',unit_amount:2900,type:'one_time'}}]},...patch};
 const e={id:'evt_fixture_'+o.id,type:'checkout.session.completed',livemode:false,data:{object:{id:o.sessionId,object:'checkout.session',metadata,payment_intent:sess.payment_intent.id}}};
 let refunded=false;const client={webhooks:stripe.webhooks,accounts:{retrieveCurrent:async()=>({id:config.account})},checkout:{sessions:{retrieve:async()=>structuredClone(sess)}},charges:{retrieve:async()=>({...pi.latest_charge,refunded,amount_refunded:refunded?2900:0})}};
 return {client,e,read:()=>structuredClone(sess),refund(){refunded=true;return {id:'evt_refund_'+o.id,type:'charge.refunded',livemode:false,data:{object:{...pi.latest_charge,refunded:true,amount_refunded:2900}}}}};
}
test('real InnoDB persists two signed synthetic purchases across engine restart with existing authenticated ownership',async()=>{const x=await prepare(tokenA,'sr','FIKTIVNI GOLF'),y=await prepare(tokenB,'de','FIKTIVER MERCEDES');for(const z of [x,y]){const f=fixture(z.order);await store.verifyPay(z.order.id,f.client,signed(f.e));}
 await pool.end();await setup();const alice=await authenticate(request(tokenA),env),bob=await authenticate(request(tokenB),env);assert.equal((await store.result(alice,x.order.id)).listing,'FIKTIVNI GOLF');assert.equal((await store.result(bob,y.order.id)).listing,'FIKTIVER MERCEDES');await assert.rejects(store.result(bob,x.order.id),{code:'not_found'});await assert.rejects(store.result(null,y.order.id),{code:'verified_identity_required'});});
test('unpaid, bad signature and ownership cannot unlock or write transactions',async()=>{const a=await prepare(tokenA,'sr','FAIL FIKTIVNI'),f=fixture(a.order,{payment_status:'unpaid'});await assert.rejects(store.result(a.actor,a.order.id),{code:'entitlement_required'});await assert.rejects(store.verifyPay(a.order.id,f.client,signed(f.e)),{code:'checkout_mismatch'});const g=fixture(a.order);await assert.rejects(store.verifyPay(a.order.id,g.client,{...signed(g.e),signature:'wrong'}),{code:'signature_invalid'});await assert.rejects(store.result(a.actor,a.order.id),{code:'entitlement_required'});});
test('replay same event cannot increment delivery; event conflict and intent conflict roll back atomically',async()=>{const a=await prepare(tokenA,'sr','ONE FIKTIVNI'),b=await prepare(tokenB,'de','TWO FIKTIVNI');const f=fixture(a.order);await store.verifyPay(a.order.id,f.client,signed(f.e));await store.verifyPay(a.order.id,f.client,signed(f.e));assert.equal((await store.read(a.actor,a.order.id)).deliveryCount,1);
 const g=fixture(b.order);await assert.rejects(store.verifyPay(b.order.id,g.client,signed({...g.e,id:f.e.id})),{code:'event_collision'});
 const s=g.read(),other=f.read().payment_intent;s.payment_intent=other;
 const h=fixture(b.order,{payment_intent:other});await assert.rejects(store.verifyPay(b.order.id,h.client,signed(h.e)));await assert.rejects(store.result(b.actor,b.order.id),{code:'entitlement_required'});
 await store.verifyPay(b.order.id,g.client,signed(g.e));assert.equal((await store.result(b.actor,b.order.id)).listing,'TWO FIKTIVNI');});
test('signed refund with provider readback durably revokes; late payment never restores',async()=>{const a=await prepare(tokenA,'sr','REFUND FIKTIVNI'),f=fixture(a.order);await store.verifyPay(a.order.id,f.client,signed(f.e));const r=f.refund();await store.verifyRefund(a.order.id,f.client,signed(r));await store.verifyRefund(a.order.id,f.client,signed(r));await pool.end();await setup();const alice=await authenticate(request(tokenA),env);await assert.rejects(store.result(alice,a.order.id),{code:'entitlement_required'});await assert.rejects(store.verifyPay(a.order.id,f.client,signed({...f.e,id:'evt_late_'+a.order.id})),{code:'revoked'});});
test('unsafe config and unauthorized binding rejected',async()=>{assert.throws(()=>createSandboxOrderStore(pool,{...config,production:true}),{code:'sandbox_required'});const a=await prepare(tokenA,'sr','BOUND FIKTIVNI');await assert.rejects(store.bindCheckout(await authenticate(request(tokenB),env),a.order.id,'cs_test_other'),{code:'not_found'});await assert.rejects(store.bindCheckout(a.actor,a.order.id,'cs_test_other'),{code:'session_already_bound'});});
test('public order status never returns private report before payment, nor leaks payment provider internals',async()=>{const a=await prepare(tokenA,'sr','SECRET-FIXTURE');const r=await store.read(a.actor,a.order.id);assert.equal(r.report,undefined);assert.equal(r.intent,undefined);assert.equal(r.charge,undefined);assert.equal(a.order.report,undefined);});
test('untrusted event input cannot override the server-resolved Stripe adapter, order or configuration',async()=>{const a=await prepare(tokenA,'sr','INJECT FIKTIVNI'),b=await prepare(tokenB,'de','OTHER FIKTIVNI');const f=fixture(b.order);await assert.rejects(store.verifyPay(a.order.id,fixture(a.order).client,{...signed(f.e),stripe:f.client,config,order:b.order}),{code:'event_mismatch'});await assert.rejects(store.result(a.actor,a.order.id),{code:'entitlement_required'});});
test('refund only after valid signed event and provider-confirmed funds returned; bad signature/zero refund leaves paid',async()=>{const a=await prepare(tokenA,'sr','REFUND CHECK'),f=fixture(a.order);await store.verifyPay(a.order.id,f.client,signed(f.e));const r=f.refund();await assert.rejects(store.verifyRefund(a.order.id,f.client,{...signed(r),signature:'wrong'}),{code:'signature_invalid'});const noRefund={...f.client,charges:{retrieve:async()=>({...r.data.object,amount_refunded:0,refunded:false})}};await assert.rejects(store.verifyRefund(a.order.id,noRefund,signed(r)),{code:'refund_mismatch'});assert.equal((await store.result(a.actor,a.order.id)).listing,'REFUND CHECK');});
test('real schema uses InnoDB and links owner to existing academy_users',async()=>{const [rows]=await pool.execute("SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('academy_autocheck_sandbox_orders','academy_autocheck_sandbox_events')");assert.equal(rows.length,2);assert.ok(rows.every(x=>x.ENGINE==='InnoDB'));const [fk]=await pool.execute("SELECT REFERENCED_TABLE_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='academy_autocheck_sandbox_orders' AND REFERENCED_TABLE_NAME IS NOT NULL");assert.equal(fk[0].REFERENCED_TABLE_NAME,'academy_users');});

test('verified synthetic payment unlocks actual private PDF from reopened InnoDB only, with refund revocation',async()=>{
 const x=await prepare(tokenA,'sr','FIKTIVNI DOSIJE Golf čćž'),y=await prepare(tokenB,'de','FIKTIVER DOSSIER Mercedes üöä');
 const assets={regular:readFileSync('private/autocheck-assets/DejaVuSans.ttf'),bold:readFileSync('private/autocheck-assets/DejaVuSans-Bold.ttf'),logo:Buffer.from(daniniBrandLogo.split(',')[1],'base64')};
 await assert.rejects(store.download(x.actor,x.order.id,assets),{code:'entitlement_required'});
 const fx=fixture(x.order),fy=fixture(y.order);await store.verifyPay(x.order.id,fx.client,signed(fx.e));await store.verifyPay(y.order.id,fy.client,signed(fy.e));
 await pool.end();await setup();const alice=await authenticate(request(tokenA),env),bob=await authenticate(request(tokenB),env);
 const p=await store.download(alice,x.order.id,assets),q=await store.download(bob,y.order.id,assets);
 assert.equal(p.body.subarray(0,5).toString(),'%PDF-');assert.equal(q.body.subarray(0,5).toString(),'%PDF-');assert.notDeepEqual(p.body,q.body);assert.match(p.cacheControl,/private.*no-store/);
 mkdirSync('outputs/autocheck',{recursive:true});writeFileSync('outputs/autocheck/SR-AUTO-CHECK-INNODB-MOCK.pdf',p.body);writeFileSync('outputs/autocheck/DE-AUTO-CHECK-INNODB-MOCK.pdf',q.body);
 const asText=path=>execFileSync('pdftotext',['-layout',path,'-'],{encoding:'utf8'});
 const sr=asText('outputs/autocheck/SR-AUTO-CHECK-INNODB-MOCK.pdf'),de=asText('outputs/autocheck/DE-AUTO-CHECK-INNODB-MOCK.pdf');
 assert.match(sr,/Golf čćž/);assert.match(de,/Mercedes üöä/);assert.doesNotMatch(sr,/Mercedes/);assert.doesNotMatch(de,/Golf/);assert.match(sr,/MOCK/);assert.match(de,/MOCK/);assert.match(sr,/9\.100,00/);assert.match(de,/12\.200,00/);
 await assert.rejects(store.download(bob,x.order.id,assets),{code:'not_found'});
 await store.verifyRefund(x.order.id,fx.client,signed(fx.refund()));await assert.rejects(store.download(alice,x.order.id,assets),{code:'entitlement_required'});
});
test('order creation rejects arbitrary fixture data instead of accepting a server-generated prepared dossier',async()=>{const alice=await authenticate(request(tokenA),env);await assert.rejects(store.create(alice,{ownerId:alice.userId,language:'sr',report:{mode:'MOCK',language:'sr',listing:'forged'}}),{code:'fixture_only'});});
test('concurrent duplicate signed callbacks use real InnoDB row lock: one delivery and one replay',async()=>{
 const x=await prepare(tokenA,'sr','CONCURRENT FIKTIVNI'),f=fixture(x.order),v=signed(f.e);
 const results=await Promise.all([store.verifyPay(x.order.id,f.client,v),store.verifyPay(x.order.id,f.client,v)]);
 assert.equal(results.filter(r=>r.duplicate).length,1);assert.equal((await store.read(x.actor,x.order.id)).deliveryCount,1);
 const [rows]=await pool.execute('SELECT COUNT(*) AS n FROM academy_autocheck_sandbox_events WHERE order_id=?',[x.order.id]);assert.equal(Number(rows[0].n),1);
});
test('concurrent refund and late payment leave final order revoked, never restore access',async()=>{
 const x=await prepare(tokenA,'sr','RACE REFUND FIKTIVNI'),f=fixture(x.order);
 await store.verifyPay(x.order.id,f.client,signed(f.e));
 const refund=signed(f.refund()),late=signed({...f.e,id:'evt_late_race_'+x.order.id});
 const results=await Promise.allSettled([store.verifyRefund(x.order.id,f.client,refund),store.verifyPay(x.order.id,f.client,late)]);
 assert.equal(results[0].status,'fulfilled');assert.equal((await store.read(x.actor,x.order.id)).status,'revoked');await assert.rejects(store.result(x.actor,x.order.id),{code:'entitlement_required'});
});
test('concurrent repeated prepare for same owner and immutable draft returns same order, altered report rejected',async()=>{
 const actor=await authenticate(request(tokenA),env);
 const raw=prepareAutoCheckMock(actor,{language:'sr',listing:'FIKTIVNI ponovljeni predmet',sourceUrl:'https://www.mobile.de/',priceCents:890000,travelCents:20000,budgetCents:1500000,answers:{documents:null,seller:null,condition:null,costs:null}},{mode:'MOCK',language:'sr',questions:[{field:'documents',text:'Da li postoji servisni račun?'}]});
 const d={...raw,language:'sr'};
 const [x,y]=await Promise.all([store.create(actor,d),store.create(actor,d)]);
 assert.equal(x.id,y.id);
 await assert.rejects(store.create(actor,{...d,report:{...d.report,listing:'Changed FIKTIVNI'} }),{code:'draft_conflict'});
});

test('AI candidate cannot run unpaid; one paid reservation persists across duplicate requests and restart; refund revokes candidate',async()=>{
 const x=await prepare(tokenA,'sr','AI PRIVATE FIKTIVNI');let calls=0;
 const candidateStore=()=>createSandboxOrderStore(pool,{...config,aiCandidateApproved:true},{candidateProvider:{async suggest(facts){calls++;assert.equal(facts.language,'sr');assert.equal(facts.listing,undefined);return {mode:'AI_CANDIDATE',language:'sr',questions:[{field:'documents',text:'Koja dokumenta postoje?'}],model:'test/model:free',usage:{cost:0,promptTokens:10,completionTokens:5}};}}});
 let cs=candidateStore();await assert.rejects(cs.generateCandidate(x.actor,x.order.id),{code:'entitlement_required'});assert.equal(calls,0);
 const f=fixture(x.order);await store.verifyPay(x.order.id,f.client,signed(f.e));await Promise.all([cs.generateCandidate(x.actor,x.order.id),cs.generateCandidate(x.actor,x.order.id)]);assert.equal(calls,1);
 await pool.end();await setup();cs=candidateStore();const alice=await authenticate(request(tokenA),env),bob=await authenticate(request(tokenB),env);assert.equal((await cs.readCandidate(alice,x.order.id)).mode,'AI_CANDIDATE');await assert.rejects(cs.readCandidate(bob,x.order.id),{code:'not_found'});
 await cs.generateCandidate(alice,x.order.id);assert.equal(calls,1);await store.verifyRefund(x.order.id,f.client,signed(f.refund()));await assert.rejects(cs.readCandidate(alice,x.order.id),{code:'entitlement_required'});
});
test('refund during pending AI response prevents candidate persistence or delivery',async()=>{
 const x=await prepare(tokenA,'de','AI REFUND FIKTIVER');const f=fixture(x.order);await store.verifyPay(x.order.id,f.client,signed(f.e));let respond,started;const begin=new Promise(r=>started=r);
 const cs=createSandboxOrderStore(pool,{...config,aiCandidateApproved:true},{candidateProvider:{async suggest(){started();return new Promise(r=>respond=r);}}});
 const pending=cs.generateCandidate(x.actor,x.order.id);await begin;await store.verifyRefund(x.order.id,f.client,signed(f.refund()));respond({mode:'AI_CANDIDATE',language:'de',questions:[{field:'documents',text:'Welche Unterlagen liegen vor?'}],model:'test/model:free',usage:{cost:0,promptTokens:10,completionTokens:5}});
 await assert.rejects(pending,{code:'entitlement_required'});await assert.rejects(cs.readCandidate(x.actor,x.order.id),{code:'entitlement_required'});
 const [rows]=await pool.execute('SELECT result_json FROM academy_autocheck_sandbox_candidates WHERE order_id=?',[x.order.id]);assert.equal(rows[0].result_json,null);
});

test('private candidate review uses real InnoDB paid owner row and stays separate from MOCK PDF; refund revokes both',async()=>{
 const x=await prepare(tokenA,'sr','CANDIDATE TEST GOLF'),f=fixture(x.order);await store.verifyPay(x.order.id,f.client,signed(f.e));
 const flags={...config,aiCandidateApproved:true,aiCandidateDeliveryApproved:true};const cs=createSandboxOrderStore(pool,flags,{candidateProvider:{async suggest(){return {mode:'AI_CANDIDATE',language:'sr',questions:[{field:'documents',text:'Da li postoje originalna dokumenta?'}],model:'injected/test:free',usage:{cost:0,promptTokens:10,completionTokens:5}};}}});
 const assets={regular:readFileSync('private/autocheck-assets/DejaVuSans.ttf'),bold:readFileSync('private/autocheck-assets/DejaVuSans-Bold.ttf'),logo:Buffer.from(daniniBrandLogo.split(',')[1],'base64')};
 await cs.generateCandidate(x.actor,x.order.id);const r=await cs.candidateReview(x.actor,x.order.id);assert.equal(r.provenance.commercialDelivery,false);assert.equal(r.report.mode,'MOCK');
 const mock=await store.download(x.actor,x.order.id,assets),candidate=await cs.downloadCandidate(x.actor,x.order.id,assets);assert.match(mock.disposition,/-MOCK.pdf/);assert.match(candidate.disposition,/-AI-CANDIDATE-TEST.pdf/);assert.notDeepEqual(mock.body,candidate.body);
 await assert.rejects(cs.downloadCandidate(await authenticate(request(tokenB),env),x.order.id,assets),{code:'not_found'});
 await cs.verifyRefund(x.order.id,f.client,signed(f.refund()));await assert.rejects(cs.candidateReview(x.actor,x.order.id),{code:'entitlement_required'});await assert.rejects(cs.downloadCandidate(x.actor,x.order.id,assets),{code:'entitlement_required'});
});

test('Starter Pack uses the same real InnoDB account/order ledger, verifies SKU and revokes after signed synthetic refund; missing private file denies delivery',async()=>{
 const {starterPackPrepared,STARTER_PACK_SHA}=await import('../../core/academy-starter-pack.mjs');
 const {createHash}=await import('node:crypto');
 const alice=await authenticate(request(tokenA),env),bob=await authenticate(request(tokenB),env);
 const packConfig={...config,sku:'ACADEMY-STARTER',amount:1234,taxApproved:true,taxMode:'none',priceId:'price_fixture_starter',privateZipPath:'/not-provisioned/fixture.zip'};
 const pc=()=>createSandboxOrderStore(pool,packConfig);
 const prepared=starterPackPrepared(alice,'sr');
 assert.deepEqual(prepared.report,starterPackPrepared(alice,'de').report);
 // The private commercial ZIP is intentionally not present in public CI.
 // Assert normal checkout cannot even create an order without exact private file.
 await assert.rejects(pc().create(alice,prepared),{code:'package_unavailable'});
 // Seed a synthetic order using the exact server-generated package identity; this
 // exercises real transaction isolation and signed payment/refund ledger only.
 const id=randomUUID(),now=Date.now(),report=JSON.stringify(prepared.report);
 await pool.execute('INSERT INTO academy_autocheck_sandbox_orders(id,owner_user_id,draft_id,report_hash,language,sku,account_id,price_id,amount_cents,currency,state,report_json,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',[id,alice.userId,prepared.id,createHash('sha256').update(report).digest('hex'),'sr',packConfig.sku,packConfig.account,packConfig.priceId,packConfig.amount,'eur','pending',report,now,now]);
 const order=await pc().bindCheckout(alice,id,'cs_test_'+id);
 await assert.rejects(pc().result(alice,id),{code:'entitlement_required'});
 await assert.rejects(pc().read(bob,id),{code:'not_found'});
 await assert.rejects(store.read(alice,id),{code:'not_found'});
 const intent='pi_fixture_'+id,charge='ch_fixture_'+id,metadata={order_id:id,owner_id:alice.userId,sku:packConfig.sku};
 const ch={id:charge,object:'charge',livemode:false,paid:true,refunded:false,amount_refunded:0,payment_intent:intent,amount:1234,currency:'eur'};
 const session={id:order.sessionId,livemode:false,mode:'payment',status:'complete',payment_status:'paid',currency:'eur',amount_total:1234,automatic_tax:{enabled:false},total_details:{amount_tax:0},metadata,payment_intent:{id:intent,livemode:false,status:'succeeded',amount_received:1234,currency:'eur',latest_charge:ch},line_items:{has_more:false,data:[{quantity:1,price:{id:packConfig.priceId,livemode:false,currency:'eur',unit_amount:1234,type:'one_time'}}]}};
 const client={webhooks:stripe.webhooks,accounts:{retrieveCurrent:async()=>({id:packConfig.account})},checkout:{sessions:{retrieve:async()=>structuredClone(session)}},charges:{retrieve:async()=>structuredClone(ch)}};
 const event={id:'evt_fixture_'+id,type:'checkout.session.completed',livemode:false,data:{object:{id:order.sessionId,object:'checkout.session',metadata,payment_intent:intent}}};
 const outcomes=await Promise.all([pc().verifyPay(id,client,signed(event)),pc().verifyPay(id,client,signed(event))]);
 assert.equal(outcomes.filter(x=>x.duplicate).length,1);assert.equal((await pc().read(alice,id)).deliveryCount,1);
 await pool.end();await setup();
 const actualActor=await authenticate(request(tokenA),env);
 assert.equal((await pc().result(actualActor,id)).packageSha,STARTER_PACK_SHA);
 await assert.rejects(pc().download(actualActor,id),{code:'package_unavailable'});
 await assert.rejects(pc().download(await authenticate(request(tokenB),env),id),{code:'not_found'});
 Object.assign(ch,{refunded:true,amount_refunded:1234});
 await pc().verifyRefund(id,client,signed({id:'evt_refund_'+id,type:'charge.refunded',livemode:false,data:{object:ch}}));
 await assert.rejects(pc().result(actualActor,id),{code:'entitlement_required'});
 await assert.rejects(pc().download(actualActor,id),{code:'entitlement_required'});
 await assert.rejects(pc().verifyPay(id,client,signed({...event,id:'evt_late_'+id})),{code:'revoked'});
});

test('same account recovers paid order after new browser login and never sees other owners or Starter Pack orders',async()=>{
 const x=await prepare(tokenA,'sr','RECOVER EXISTING GOLF'),y=await prepare(tokenB,'de','OTHER PRIVATE MERCEDES');
 const f=fixture(x.order);await store.verifyPay(x.order.id,f.client,signed(f.e));
 await pool.end();await setup();
 const alice=await authenticate(request(tokenA),env),bob=await authenticate(request(tokenB),env);
 const aa=await store.listRecent(alice),bb=await store.listRecent(bob);
 const recovered=aa.find(o=>o.id===x.order.id);
 assert.equal(recovered.status,'paid');assert.equal(recovered.language,'sr');assert.deepEqual(Object.keys(recovered).sort(),['createdAt','id','language','status']);
 assert.ok(!aa.some(o=>o.id===y.order.id));assert.ok(!bb.some(o=>o.id===x.order.id));assert.ok(bb.some(o=>o.id===y.order.id));
 assert.ok(aa.length<=20&&bb.length<=20);
 await store.verifyRefund(x.order.id,f.client,signed(f.refund()));
 assert.equal((await store.listRecent(alice)).find(o=>o.id===x.order.id).status,'revoked');
});
test('RFQ-10 signed Stripe TEST fixture, credit grant and order share one real InnoDB transaction; replay and refund',async()=>{
 const {rfqCreditPrepared,runSandboxRfqProduct}=await import('../../core/rfq-sandbox-product.mjs');
 const credit=(await import('../../hostinger-sandbox-credit-ledger.cjs')).default;
 const c={...config,sku:'RFQ-10',amount:1234,taxApproved:true,taxMode:'none',priceId:'price_fixture_rfq'};
 await initializeSandboxOrders(pool,c);
 const rfqStore=createSandboxOrderStore(pool,c),ownerId=randomUUID(),otherId=randomUUID(),actor={authenticated:true,userId:ownerId},other={authenticated:true,userId:otherId};
 await pool.execute('INSERT INTO academy_users(id,created_at) VALUES (?,?)',[ownerId,1]);
 await pool.execute('INSERT INTO academy_users(id,created_at) VALUES (?,?)',[otherId,1]);
 const draftId=randomUUID(),prepared=rfqCreditPrepared(actor,'sr',draftId);
 const base=await rfqStore.create(actor,prepared);assert.equal(base.id,(await rfqStore.create(actor,rfqCreditPrepared(actor,'de',draftId))).id);
 const order=await rfqStore.bindCheckout(actor,base.id,'cs_test_'+base.id),intent='pi_fixture_'+base.id,charge='ch_fixture_'+base.id,metadata={order_id:base.id,owner_id:ownerId,sku:c.sku};
 const ch={id:charge,object:'charge',livemode:false,paid:true,refunded:false,amount_refunded:0,payment_intent:intent,currency:'eur',amount:1234};
 const pi={id:intent,livemode:false,status:'succeeded',amount_received:1234,currency:'eur',latest_charge:ch};
 const sess={id:order.sessionId,livemode:false,status:'complete',payment_status:'paid',mode:'payment',currency:'eur',automatic_tax:{enabled:false},total_details:{amount_tax:0},amount_total:1234,metadata,payment_intent:pi,line_items:{has_more:false,data:[{quantity:1,price:{id:c.priceId,livemode:false,currency:'eur',unit_amount:1234,type:'one_time'}}]}};
 const client={webhooks:stripe.webhooks,accounts:{retrieveCurrent:async()=>({id:c.account})},checkout:{sessions:{retrieve:async()=>structuredClone(sess)}},charges:{retrieve:async()=>structuredClone(ch)}};
 const e={id:'evt_fixture_'+base.id,type:'checkout.session.completed',livemode:false,data:{object:{id:order.sessionId,object:'checkout.session',metadata,payment_intent:intent}}};
 const l=credit.sandboxLedger(pool,{enabled:true});
 assert.equal(await l.balance(actor),0);assert.equal(await l.balance(other),0);
 await assert.rejects(rfqStore.verifyPay(order.id,client,{...signed(e),signature:'wrong'}),{code:'signature_invalid'});
 const pay=await Promise.all([rfqStore.verifyPay(order.id,client,signed(e)),rfqStore.verifyPay(order.id,client,signed(e))]);assert.equal(pay.filter(x=>x.duplicate).length,1);assert.equal(await l.balance(actor),10);assert.equal(await l.balance(other),0);
 await assert.rejects(rfqStore.read(other,order.id),{code:'not_found'});
 const input={language:'sr',service:'CNC kućište MP-042',quantity:'120',unit:'8.40',extra:'32',destination:'Dortmund',requestedDate:'22.01.2027'};
 const first=await runSandboxRfqProduct({pool,actor,input,enabled:true});assert.equal(first.balance,9);assert.match(first.draft.text,/Dortmund/);
 assert.equal((await runSandboxRfqProduct({pool,actor,input:{...input,language:'de'},enabled:true})).balance,9);
 await pool.end();await setup();
 const reopened=createSandboxOrderStore(pool,c),balance=credit.sandboxLedger(pool,{enabled:true});assert.equal(await balance.balance(actor),9);
 ch.refunded=true;ch.amount_refunded=1234;const refund=signed({id:'evt_refund_'+base.id,type:'charge.refunded',livemode:false,data:{object:ch}});
 assert.equal((await reopened.verifyRefund(order.id,client,refund)).status,'revoked');assert.equal(await balance.balance(actor),0);
 assert.equal((await reopened.verifyRefund(order.id,client,refund)).duplicate,true);await assert.rejects(reopened.verifyPay(order.id,client,signed(e)),{code:'revoked'});
 await assert.rejects(runSandboxRfqProduct({pool,actor,input,enabled:true}),/review_required/);
});
