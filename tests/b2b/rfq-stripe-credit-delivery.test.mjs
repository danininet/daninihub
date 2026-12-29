import test from 'node:test';
import assert from 'node:assert/strict';
import Stripe from 'stripe';
import {createSandboxOrderStore} from '../../core/autocheck-sandbox-orders.mjs';
import {sandboxProductPolicy} from '../../core/academy-starter-pack.mjs';
import ledger from '../../hostinger-sandbox-credit-ledger.cjs';
import {runSandboxRfqProduct} from '../../core/rfq-sandbox-product.mjs';
const a={authenticated:true,userId:'11111111-1111-4111-8111-111111111111'},b={authenticated:true,userId:'22222222-2222-4222-8222-222222222222'};
const sku='RFQ-10',config={mode:'sandbox',enabled:true,production:false,sku,amount:1990,taxMode:'none',taxApproved:true,account:'acct_fixture_danini',priceId:'price_fixture_rfq',signingSecret:'whsec_fixture_only'};
const orderId='33333333-3333-4333-8333-333333333333',draftId='44444444-4444-4444-8444-444444444444';
const input={language:'sr',service:'CNC kućište MP-042',quantity:'120',unit:'8.40',extra:'32',destination:'Dortmund',requestedDate:'22.01.2027'};
test('RFQ-10 policy is fixed to the configured existing test price and tax gate',()=>{
 assert.deepEqual(sandboxProductPolicy(config),{sku,amount:1990});
 for(const change of [{amount:1},{amount:1234},{taxApproved:false},{taxMode:'auto'},{sku:'ENTRY'}])assert.throws(()=>sandboxProductPolicy({...config,...change}),{code:'sandbox_required'});
});
function fixturePool(){
 let order={id:orderId,owner_user_id:a.userId,draft_id:draftId,sku,account_id:config.account,price_id:config.priceId,amount_cents:1990,currency:'eur',state:'pending',language:'sr',session_id:'cs_test_rfq_fixture',intent_id:null,charge_id:null,delivery_count:0,report_json:JSON.stringify({schema:'danini.rfq.credit-pack.v1',mode:'RFQ_CREDIT',units:10})};
 let accounts=new Map(),credits=new Map(),events=new Map(),snapshot;
 async function execute(sql,p){
  if(sql.startsWith('SELECT * FROM academy_autocheck_sandbox_orders'))return [order.id===p[0]&&(!p[1]||order.owner_user_id===p[1])?[structuredClone(order)]:[]];
  if(sql.startsWith('SELECT order_id,event_type,fingerprint'))return [events.has(p[0])?[events.get(p[0])]:[]];
  if(sql.startsWith('INSERT INTO academy_autocheck_sandbox_events')){events.set(p[0],{order_id:p[1],event_type:p[2],fingerprint:p[3]});return [{affectedRows:1}];}
  if(sql.startsWith('UPDATE academy_autocheck_sandbox_orders SET state=?,intent_id=')){Object.assign(order,{state:p[0],intent_id:p[1],charge_id:p[2],delivery_count:1});return [{affectedRows:1}];}
  if(sql.startsWith('UPDATE academy_autocheck_sandbox_orders SET state=?,updated_at=')){order.state=p[0];return [{affectedRows:1}];}
  if(sql.startsWith('INSERT INTO danini_sandbox_credit_accounts')){if(!accounts.has(p[0]))accounts.set(p[0],0);return [{affectedRows:1}];}
  if(sql.startsWith('SELECT COALESCE'))return [[{balance:accounts.get(p[0])??0,refund_review_required:Number([...credits.values()].some(e=>e.user_id===p[1]&&e.event_type==='refund_full'))}]];
  if(sql.startsWith('SELECT balance'))return [accounts.has(p[0])?[{balance:accounts.get(p[0])}]:[]];
  if(sql.startsWith('INSERT IGNORE INTO danini_sandbox_credit_events')){if(credits.has(p[0]))return [{affectedRows:0}];credits.set(p[0],{user_id:p[1],event_type:p[2],units:p[3],reference_id:p[4]});return [{affectedRows:1}];}
  if(sql.startsWith('SELECT event_key'))return [[...credits.values()].filter(e=>e.user_id===p[0]&&e.event_type==='refund_full')];
  if(sql.startsWith('SELECT user_id,event_type,units,reference_id'))return [credits.has(p[0])?[credits.get(p[0])]:[]];
  if(sql.startsWith('UPDATE danini_sandbox_credit_accounts')){accounts.set(p[1],p[0]);return [{affectedRows:1}];}
  throw Error('unexpected SQL '+sql);
 }
 return {execute,async getConnection(){return {execute,async beginTransaction(){snapshot=structuredClone({order,accounts,credits,events})},async commit(){},async rollback(){({order,accounts,credits,events}=snapshot)},release(){}}}};
}
const sdk=new Stripe('sk_test_fixture_only');
function proof({amount=1990,owner=a.userId,product=sku}={}){
 const meta={order_id:orderId,owner_id:owner,sku:product};
 const charge={id:'ch_fixture_rfq',object:'charge',livemode:false,paid:true,refunded:false,amount_refunded:0,payment_intent:'pi_fixture_rfq',currency:'eur',amount:1990};
 const pi={id:'pi_fixture_rfq',livemode:false,status:'succeeded',amount_received:amount,currency:'eur',latest_charge:charge};
 const session={id:'cs_test_rfq_fixture',livemode:false,status:'complete',payment_status:'paid',mode:'payment',currency:'eur',amount_total:amount,automatic_tax:{enabled:false},total_details:{amount_tax:0},metadata:meta,payment_intent:pi,line_items:{has_more:false,data:[{quantity:1,price:{id:config.priceId,livemode:false,currency:'eur',unit_amount:amount,type:'one_time'}}]}};
 const client={webhooks:sdk.webhooks,accounts:{retrieveCurrent:async()=>({id:config.account})},checkout:{sessions:{retrieve:async()=>session}},charges:{retrieve:async()=>charge}};
 const event={id:'evt_fixture_rfq',type:'checkout.session.completed',livemode:false,data:{object:{id:session.id,object:'checkout.session',metadata:meta,payment_intent:pi.id}}};
 const sign=e=>{const rawBody=Buffer.from(JSON.stringify(e));return {rawBody,signature:sdk.webhooks.generateTestHeaderString({payload:rawBody.toString(),secret:config.signingSecret})};};
 return {client,pay:sign(event),refund(){charge.refunded=true;charge.amount_refunded=1990;return sign({id:'evt_rfq_refund',type:'charge.refunded',livemode:false,data:{object:structuredClone(charge)}});}};
}
test('signed synthetic Stripe payment atomically grants ten existing RFQ credits, consumes one per result, and reversed order freezes only this account',async()=>{
 const pool=fixturePool(),store=createSandboxOrderStore(pool,config),l=ledger.sandboxLedger(pool,{enabled:true}),f=proof();
 await assert.rejects(runSandboxRfqProduct({pool,actor:a,input,enabled:true}),/insufficient/);
 await assert.rejects(store.verifyPay(orderId,f.client,{...f.pay,signature:'wrong'}),{code:'signature_invalid'});
 assert.equal(await l.balance(a),0);
 await assert.rejects(store.verifyPay(orderId,proof({amount:1}).client,f.pay),{code:'checkout_mismatch'});
 assert.equal(await l.balance(a),0);
 await assert.rejects(store.verifyPay(orderId,proof({owner:b.userId}).client,f.pay),{code:'checkout_mismatch'});
 assert.equal(await l.balance(a),0);
 assert.equal((await store.verifyPay(orderId,f.client,f.pay)).status,'paid');
 assert.equal(await l.balance(a),10);assert.equal(await l.balance(b),0);
 assert.equal((await store.verifyPay(orderId,f.client,f.pay)).duplicate,true);assert.equal(await l.balance(a),10);
 const first=await runSandboxRfqProduct({pool,actor:a,input,enabled:true});assert.equal(first.balance,9);assert.match(first.draft.text,/Dortmund/);
 assert.equal((await runSandboxRfqProduct({pool,actor:a,input:{...input,language:'de'},enabled:true})).balance,9);
 await assert.rejects(store.read(b,orderId),{code:'not_found'});
 const r=f.refund();assert.equal((await store.verifyRefund(orderId,f.client,r)).status,'revoked');
 assert.equal(await l.balance(a),0);assert.equal((await store.verifyRefund(orderId,f.client,r)).duplicate,true);
 await assert.rejects(runSandboxRfqProduct({pool,actor:a,input,enabled:true}),/review_required/);
 await assert.rejects(store.verifyPay(orderId,f.client,f.pay),{code:'revoked'});
});
test('stage gate requires the approved exact RFQ test amount and rejects live keys & public hosts',async()=>{
 const stage=(await import('../../hostinger-rfq-credit-stage.cjs')).default;
 const origin='https://gleaming-orangered-crow-58.hostingersite.com',ctx={production:false,origin};
 const env={HOSTINGER_RFQ10_STRIPE_SANDBOX_ENABLED:'true',HOSTINGER_RFQ10_STRIPE_SANDBOX_APPROVED:'true',HOSTINGER_RFQ10_SANDBOX_TAX_APPROVED:'true',HOSTINGER_RFQ10_SANDBOX_TAX_MODE:'none',HOSTINGER_RFQ10_SANDBOX_AMOUNT_CENTS:'1990',HOSTINGER_RFQ10_STRIPE_TEST_KEY:'sk_test_example',HOSTINGER_RFQ10_STRIPE_ACCOUNT:config.account,HOSTINGER_RFQ10_STRIPE_TEST_PRICE:config.priceId,HOSTINGER_RFQ10_STRIPE_WEBHOOK_SECRET:config.signingSecret};
 assert.equal(stage.stageRfqCreditConfig(env,ctx).config.amount,1990);
 for(const p of [{HOSTINGER_RFQ10_STRIPE_SANDBOX_APPROVED:'false'},{HOSTINGER_RFQ10_STRIPE_TEST_KEY:'sk_live_x'},{HOSTINGER_RFQ10_SANDBOX_AMOUNT_CENTS:'1'},{HOSTINGER_RFQ10_SANDBOX_AMOUNT_CENTS:'1234'}])assert.equal(stage.stageRfqCreditConfig({...env,...p},ctx),null);
 assert.equal(stage.stageRfqCreditConfig(env,{production:true,origin}),null);
 assert.equal(stage.stageRfqCreditConfig(env,{production:false,origin:'https://daninihub.com'}),null);
});
test('checkout return points to the Business credit tool; auth gates balance, forged price, and actual credit use',async()=>{
 const {rfqCreditSandboxRoute,STAGING_ORIGIN}=await import('../../src/academy/rfq-credit-sandbox-route.mjs');
 const {createHmac}=await import('node:crypto'),secret='rfq-fixture-secret-'.repeat(5),token='a'.repeat(64),digest=createHmac('sha256',secret).update('session:'+token).digest('hex');
 const env={ACADEMY_AUTH_ENABLED:'true',ACADEMY_AUTH_SECRET:secret,SITE_ORIGIN:STAGING_ORIGIN,DANINI_TURNSTILE_SITEKEY:'fixture',DANINI_TURNSTILE_SECRET:'fixture',BREVO_API_KEY:'fixture',DANINI_BREVO_SENDER:'fixture',ACADEMY_INVITE_ONLY:'true',MAIL_TEST_RECIPIENT:'fixture@example.invalid',DANINI_DB:{prepare(sql){assert.match(sql,/SELECT user_id FROM academy_sessions/);return {bind(h){return {async first(){return h===digest?{user_id:a.userId}:null;}}}}}}};
 const pool=fixturePool(),store=createSandboxOrderStore(pool,config);let calls=0;
 const checkoutOrder={id:orderId,ownerId:a.userId,mode:'sandbox',sku,amount:1990,currency:'eur',language:'de',sessionId:null};
 const checkoutStore={...store,reserveCheckout:async()=>checkoutOrder,bindCheckout:async(_a,_id,s)=>{assert.equal(s,'cs_test_rfq_new')}};
 const f=proof(),client={...f.client,prices:{retrieve:async()=>({id:config.priceId,active:true,livemode:false,type:'one_time',currency:'eur',unit_amount:1990,tax_behavior:'unspecified',metadata:{danini_sku:sku,environment:'sandbox'}})},checkout:{sessions:{create:async(p,o)=>{calls++;assert.equal(o.idempotencyKey,'rfq-credit-sandbox:'+orderId);assert.match(p.success_url,/\/de\/business\/\?rfq_credit_order=33333333.*#rfq-credit-sandbox$/);return {id:'cs_test_rfq_new',livemode:false,mode:'payment',status:'open',payment_status:'unpaid',currency:'eur',amount_total:1990,automatic_tax:{enabled:false},total_details:{amount_tax:0},metadata:p.metadata,url:'https://checkout.stripe.com/c/pay/cs_test_rfq_new'};}}}};
 const req=(p,body,key=token,host=STAGING_ORIGIN)=>new Request(host+'/api/academy/rfq-credit/'+p,{method:body===undefined?'GET':'POST',headers:{...(key?{cookie:'danini_academy_session='+key}:{}),...(body===undefined?{}:{'content-type':'application/json',origin:host})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const route=(r,c=config)=>rfqCreditSandboxRoute(r,env,{store:checkoutStore,client,config:c,pool});
 assert.equal((await route(req('config',undefined,null))).status,401);
 assert.equal((await route(req('config',undefined,token,'https://daninihub.com'))).status,404);
 assert.equal((await route(req('orders',{language:'sr',draftId,amount:1}))).status,400);
 assert.equal((await route(req('run',input))).status,409);
 const pending=await route(req('orders/'+orderId+'/checkout',{}));assert.equal(pending.status,200);assert.equal(calls,1);
 await store.verifyPay(orderId,f.client,f.pay);
 const done=await route(req('run',input));assert.equal(done.status,200);assert.equal((await done.json()).balance,9);
 const credited=await route(req('config'));assert.equal(credited.status,200);assert.equal((await credited.json()).refundReviewRequired,false);
 await store.verifyRefund(orderId,f.client,f.refund());
 const held=await route(req('config'));assert.deepEqual(await held.json(),{enabled:true,mode:'sandbox',sku:'RFQ-10',balance:0,refundReviewRequired:true});
 assert.equal((await route(req('run',input))).status,409);
});
test('RFQ browser only accepts the authorized test SKU and amount state',async()=>{
 const {rfqCreditOrderState}=await import('../../src/lib/rfq-credit-sandbox-client.mjs');
 const o={id:orderId,sku,mode:'sandbox',amount:1990,currency:'eur',status:'pending'};
 assert.equal(rfqCreditOrderState(o).checkout,true);assert.equal(rfqCreditOrderState({...o,status:'paid'}).checkout,false);
 for(const p of [{sku:'ENTRY'},{amount:1},{amount:1234},{mode:'live'}])assert.throws(()=>rfqCreditOrderState({...o,...p}));
});

test('RFQ TEST price transition refuses unsettled legacy orders without rewriting them',async()=>{
 const {verifyRfqSandboxPriceTransition}=await import('../../hostinger-rfq-credit-stage.cjs');
 const pool=n=>({async execute(sql,args){assert.match(sql,/^SELECT COUNT\(\*\)/);assert.match(sql,/state<>'revoked'/);assert.deepEqual(args,[sku,1990,config.priceId,config.account]);return [[{open_legacy:n}]];}});
 await verifyRfqSandboxPriceTransition(pool(0),config);
 await assert.rejects(verifyRfqSandboxPriceTransition(pool(1),config),/rfq_legacy_orders_require_reconciliation/);
 await assert.rejects(verifyRfqSandboxPriceTransition(pool('invalid'),config),/rfq_legacy_orders_require_reconciliation/);
 await verifyRfqSandboxPriceTransition({execute(){throw Error('LIVE must not query legacy TEST');}},{...config,mode:'live'});
});
