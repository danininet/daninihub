import test from 'node:test';
import assert from 'node:assert/strict';
import {isConfigured} from '../../src/academy/auth.mjs';
import {academyTableScope} from '../../hostinger-academy-db.cjs';
import {stageStarterPackConfig} from '../../hostinger-starter-pack-stage.cjs';
import {stageRfqCreditConfig} from '../../hostinger-rfq-credit-stage.cjs';
import {createSandboxOrderStore} from '../../core/autocheck-sandbox-orders.mjs';
import {verifySandboxCheckout} from '../../core/autocheck-stripe-proof.mjs';
import {checkoutDestination} from '../../src/lib/autocheck-sandbox-client.mjs';
const auth={ACADEMY_AUTH_ENABLED:'true',ACADEMY_AUTH_SECRET:'a'.repeat(48),SITE_ORIGIN:'https://daninihub.com',DANINI_TURNSTILE_SITEKEY:'site',DANINI_TURNSTILE_SECRET:'secret',BREVO_API_KEY:'brevo',DANINI_BREVO_SENDER:'mail@example.invalid',DANINI_DB:{}};
const ctx={production:true,hostname:'daninihub.com',origin:auth.SITE_ORIGIN};
const env={HOSTINGER_COMMERCE_LIVE_ENABLED:'true',HOSTINGER_COMMERCE_PUBLIC_REGISTRATION_APPROVED:'true',HOSTINGER_COMMERCE_LEGAL_APPROVED:'true',HOSTINGER_STARTER_PACK_LIVE_APPROVED:'true',HOSTINGER_STARTER_PACK_LIVE_TAX_MODE:'none',HOSTINGER_STARTER_PACK_LIVE_TAX_APPROVED:'true',HOSTINGER_STARTER_PACK_LIVE_AMOUNT_CENTS:'2400',HOSTINGER_STARTER_PACK_STRIPE_LIVE_KEY:'sk_live_fixture',HOSTINGER_STARTER_PACK_STRIPE_LIVE_ACCOUNT:'acct_fixture',HOSTINGER_STARTER_PACK_STRIPE_LIVE_PRICE:'price_fixture',HOSTINGER_STARTER_PACK_STRIPE_LIVE_WEBHOOK_SECRET:'whsec_fixture',HOSTINGER_STARTER_PACK_PRIVATE_ZIP:'/var/lib/danini/pack.zip'};
test('explicit self-service enrollment permits public customer accounts but never disables human verification prerequisites',()=>{
 assert.equal(isConfigured({...auth,ACADEMY_INVITE_ONLY:'false',ACADEMY_PUBLIC_REGISTRATION_APPROVED:'true'}),true);
 assert.equal(isConfigured({...auth,ACADEMY_INVITE_ONLY:'false'}),false);
 assert.equal(isConfigured({...auth,ACADEMY_INVITE_ONLY:'false',ACADEMY_PUBLIC_REGISTRATION_APPROVED:'true',DANINI_TURNSTILE_SECRET:undefined}),false);
 assert.equal(isConfigured({...auth,ACADEMY_INVITE_ONLY:'false',ACADEMY_PUBLIC_REGISTRATION_APPROVED:'true',SITE_ORIGIN:'https://staging.invalid'}),false);
});
test('actual Starter Pack commercial checkout only with exact live gates and canonical host',()=>{
 const s=stageStarterPackConfig(env,ctx);assert.equal(s?.config?.mode,'live');assert.equal(s?.config?.amount,2400);
 assert.equal(s?.config?.production,true);assert.equal(s?.config?.sku,'ACADEMY-STARTER');
 for(const [k,v] of Object.entries({HOSTINGER_STARTER_PACK_LIVE_AMOUNT_CENTS:'1234',HOSTINGER_COMMERCE_LIVE_ENABLED:'false',HOSTINGER_COMMERCE_LEGAL_APPROVED:'false',HOSTINGER_COMMERCE_PUBLIC_REGISTRATION_APPROVED:'false',HOSTINGER_STARTER_PACK_LIVE_APPROVED:'false',HOSTINGER_STARTER_PACK_LIVE_TAX_APPROVED:'false',HOSTINGER_STARTER_PACK_STRIPE_LIVE_KEY:'sk_test_fixture'})) assert.equal(stageStarterPackConfig({...env,[k]:v},ctx),null);
 assert.equal(stageStarterPackConfig(env,{...ctx,hostname:'other.example'}),null);
 assert.equal(stageStarterPackConfig(env,{...ctx,production:false}),null);
});
test('RFQ credits use explicit live price and never fallback to test configuration',()=>{
 const cfg=stageRfqCreditConfig({...env,HOSTINGER_RFQ10_LIVE_APPROVED:'true',HOSTINGER_RFQ10_LIVE_TAX_MODE:'none',HOSTINGER_RFQ10_LIVE_TAX_APPROVED:'true',HOSTINGER_RFQ10_LIVE_AMOUNT_CENTS:'1990',HOSTINGER_RFQ10_STRIPE_LIVE_KEY:'sk_live_fixture',HOSTINGER_RFQ10_STRIPE_LIVE_ACCOUNT:'acct_fixture',HOSTINGER_RFQ10_STRIPE_LIVE_PRICE:'price_fixture',HOSTINGER_RFQ10_STRIPE_LIVE_WEBHOOK_SECRET:'whsec_fixture'},ctx)?.config;
 assert.equal(cfg?.mode,'live');assert.equal(cfg?.sku,'RFQ-10');assert.equal(cfg?.amount,1990);
});
test('live ledger and customer parent rows are physically separated from sandbox',async()=>{
 const seen=[];const raw={async execute(q){seen.push(q)}};const live=academyTableScope(raw,true);
 await live.execute('SELECT * FROM academy_autocheck_sandbox_orders JOIN academy_users ON 1=1 JOIN danini_sandbox_credit_accounts ON 1=1');
 assert.match(seen[0],/danini_public_commerce_orders/);assert.match(seen[0],/danini_public_academy_users/);assert.match(seen[0],/danini_public_commerce_credit_accounts/);
 assert.doesNotMatch(seen[0],/sandbox/);
});
test('commercial hosted checkout accepts only matching secure live Stripe URL, not a test URL',()=>{
 const u='https://checkout.stripe.com/c/pay/cs_live_abc';
 assert.equal(checkoutDestination({sessionId:'cs_live_abc',url:u},'live'),u);
 assert.throws(()=>checkoutDestination({sessionId:'cs_test_abc',url:'https://checkout.stripe.com/c/pay/cs_test_abc'},'live'));
 assert.throws(()=>checkoutDestination({sessionId:'cs_live_abc',url:'https://attacker.invalid/c/pay/cs_live_abc'},'live'));
});
test('live proof requires paid live provider record, exact SKU/price, consent and terms; rejects test evidence',async()=>{
 const config=stageStarterPackConfig(env,ctx).config;
 const order={id:'order-fixture',ownerId:'owner-fixture',sessionId:'cs_live_fixture',sku:'ACADEMY-STARTER',mode:'live',amount:2400,currency:'eur'};
 const meta={order_id:order.id,owner_id:order.ownerId,sku:order.sku,digital_delivery_consent:'yes'};
 const evt={id:'evt_fixture',livemode:true,type:'checkout.session.completed',data:{object:{object:'checkout.session',id:order.sessionId,metadata:meta,payment_intent:'pi_fixture'}}};
 const session={id:order.sessionId,livemode:true,status:'complete',payment_status:'paid',mode:'payment',currency:'eur',amount_total:2400,automatic_tax:{enabled:false},total_details:{amount_tax:0},consent:{terms_of_service:'accepted'},metadata:meta,line_items:{has_more:false,data:[{quantity:1,price:{id:config.priceId,livemode:true,currency:'eur',unit_amount:2400,type:'one_time'}}]},payment_intent:{id:'pi_fixture',livemode:true,status:'succeeded',amount_received:2400,currency:'eur',latest_charge:{id:'ch_fixture',livemode:true,paid:true,refunded:false,amount_refunded:0}}};
 const check=(s=session,e=evt)=>verifySandboxCheckout({stripe:{webhooks:{constructEvent:()=>e},accounts:{retrieveCurrent:async()=>({id:config.account})},checkout:{sessions:{retrieve:async()=>s}}},config,order,rawBody:Buffer.from('{}'),signature:'fixture'});
 assert.equal((await check()).mode,'live');
 await assert.rejects(check({...session,livemode:false}),{code:'checkout_mismatch'});
 await assert.rejects(check({...session,consent:null}),{code:'checkout_mismatch'});
 await assert.rejects(check({...session,metadata:{...meta,digital_delivery_consent:undefined}}),{code:'checkout_mismatch'});
 await assert.rejects(check(session,{...evt,livemode:false}),{code:'event_mismatch'});
 await assert.rejects(check({...session,payment_status:'unpaid'}),{code:'checkout_mismatch'});
});
test('anonymous sale price is exposed only for active verified live merchant and exact approved product',async()=>{
 const {commercialPublicConfig}=await import('../../src/academy/autocheck-sandbox-route.mjs');
 const c=stageStarterPackConfig(env,ctx).config;
 const account={id:c.account,charges_enabled:true},price={id:c.priceId,active:true,livemode:true,type:'one_time',currency:'eur',unit_amount:c.amount,tax_behavior:'unspecified',metadata:{danini_sku:c.sku,environment:'live'}};
 const client=(a,p)=>({accounts:{retrieveCurrent:async()=>a},prices:{retrieve:async()=>p}});
 assert.deepEqual(await commercialPublicConfig(client(account,price),c),{enabled:true,mode:'live',sku:c.sku,amount:c.amount,amountCents:c.amount,currency:'eur'});
 await assert.rejects(commercialPublicConfig(client({...account,charges_enabled:false},price),c),{code:'not_found'});
 await assert.rejects(commercialPublicConfig(client(account,{...price,livemode:false}),c),{code:'not_found'});
 await assert.rejects(commercialPublicConfig(client(account,{...price,unit_amount:1}),c),{code:'not_found'});
});
test('AUTO-CHECK accepts commercial dossier only when actual AI delivery is explicitly approved; it never prices a MOCK',async()=>{
 const {stageConfig}=await import('../../hostinger-autocheck-stage.cjs');
 const {prepareAutoCheckCommercial}=await import('../../core/autocheck-sandbox.mjs');
 const live={...env,HOSTINGER_AUTOCHECK_LIVE_APPROVED:'true',HOSTINGER_AUTOCHECK_LIVE_TAX_MODE:'none',HOSTINGER_AUTOCHECK_LIVE_TAX_APPROVED:'true',HOSTINGER_AUTOCHECK_LIVE_AMOUNT_CENTS:'2900',HOSTINGER_AUTOCHECK_STRIPE_LIVE_KEY:'sk_live_fixture',HOSTINGER_AUTOCHECK_STRIPE_LIVE_ACCOUNT:'acct_fixture',HOSTINGER_AUTOCHECK_STRIPE_LIVE_PRICE:'price_fixture',HOSTINGER_AUTOCHECK_STRIPE_LIVE_WEBHOOK_SECRET:'whsec_fixture',HOSTINGER_AUTOCHECK_AI_LIVE_APPROVED:'true',HOSTINGER_AUTOCHECK_OPENROUTER_KEY:'sk-or-v1-fixture',DANINI_TURNSTILE_SECRET:'a'.repeat(48)};
 assert.equal(stageConfig(live,ctx)?.config?.mode,'live');
 assert.equal(stageConfig({...live,HOSTINGER_AUTOCHECK_AI_LIVE_APPROVED:'false'},ctx),null);
 const actor={authenticated:true,userId:'10000000-0000-4000-8000-000000000001'};
 const report=prepareAutoCheckCommercial(actor,{language:'sr',listing:'VW Golf iz oglasa',sourceUrl:'',priceCents:890000,travelCents:10000,budgetCents:850000,answers:{documents:null,seller:null,condition:null,costs:null}});
 assert.equal(report.mode,'LIVE_DOSSIER');assert.equal(report.report.schema,'autodanini.autocheck.dossier.v1');assert.equal(report.report.source.verification,'customer_supplied_not_verified');
 assert.doesNotMatch(report.report.notice,/MOCK|TEST/);
});
