import {test} from 'node:test';
import assert from 'node:assert/strict';
import Stripe from 'stripe';
import {createHash} from 'node:crypto';
import {verifySandboxCheckout} from '../../core/autocheck-stripe-proof.mjs';
import {createSandboxOrderStore} from '../../core/autocheck-sandbox-orders.mjs';
import {readStarterPackZip,starterPackPrepared,STARTER_PACK_SHA,STARTER_PACK_BYTES} from '../../core/academy-starter-pack.mjs';
import stage from '../../hostinger-starter-pack-stage.cjs';

const user='a1111111-2222-4333-8444-555555555555';
const actor={authenticated:true,userId:user};
const config={mode:'sandbox',production:false,enabled:true,sku:'ACADEMY-STARTER',amount:1234,taxMode:'none',taxApproved:true,account:'acct_fixture_danini',priceId:'price_fixture_starter',signingSecret:'whsec_fixture_only'};
const sdk=new Stripe('sk_test_fixture_only');
const actual=process.env.DANINI_QA_STARTER_ZIP;
test('server fixes product identity and bilingual package; language switching does not create another purchase',()=>{
 const a=starterPackPrepared(actor,'sr'),b=starterPackPrepared(actor,'de');
 assert.equal(a.id,b.id);assert.equal(a.report.packageSha,STARTER_PACK_SHA);
 assert.deepEqual(a.report,b.report);
 assert.throws(()=>starterPackPrepared(null,'sr'),{code:'verified_identity_required'});
 assert.throws(()=>starterPackPrepared(actor,'xx'),{code:'invalid_input'});
 assert.throws(()=>createSandboxOrderStore({}, {...config,sku:'ENTRY'}),{code:'sandbox_required'});
 assert.throws(()=>createSandboxOrderStore({}, {...config,amount:0}),{code:'sandbox_required'});
});
test('private ZIP verification reads exact customer package, not arbitrary file or placeholder',{skip:!actual},async()=>{
 const out=await readStarterPackZip(actual);
 assert.equal(out.length,STARTER_PACK_BYTES);
 assert.equal(createHash('sha256').update(out).digest('hex'),STARTER_PACK_SHA);
 assert.equal(out.subarray(0,4).toString('hex'),'504b0304');
});
test('missing, relative, wrong-size and unrelated assets are rejected',async()=>{
 for(const p of [undefined,'relative.zip','/does/not/exist','/etc/hosts'])await assert.rejects(readStarterPackZip(p),{code:'package_unavailable'});
});
test('stage needs dedicated explicit sandbox and tax gate; public host/live key fail closed',()=>{
 const h='https://gleaming-orangered-crow-58.hostingersite.com', ctx={production:false,origin:h};
 const env={HOSTINGER_STARTER_PACK_SANDBOX_ENABLED:'true',HOSTINGER_STARTER_PACK_SANDBOX_APPROVED:'true',HOSTINGER_STARTER_PACK_SANDBOX_TAX_APPROVED:'true',HOSTINGER_STARTER_PACK_SANDBOX_TAX_MODE:'none',HOSTINGER_STARTER_PACK_STRIPE_TEST_KEY:'sk_test_example',HOSTINGER_STARTER_PACK_STRIPE_ACCOUNT:config.account,HOSTINGER_STARTER_PACK_STRIPE_TEST_PRICE:config.priceId,HOSTINGER_STARTER_PACK_STRIPE_WEBHOOK_SECRET:config.signingSecret,HOSTINGER_STARTER_PACK_TEST_AMOUNT_CENTS:'1234',HOSTINGER_STARTER_PACK_PRIVATE_ZIP:'/var/lib/danini/pack.zip'};
 assert.equal(stage.stageStarterPackConfig(env,ctx).config.amount,1234);
 for(const p of [{HOSTINGER_STARTER_PACK_SANDBOX_APPROVED:'false'},{HOSTINGER_STARTER_PACK_STRIPE_TEST_KEY:'sk_live_x'},{HOSTINGER_STARTER_PACK_TEST_AMOUNT_CENTS:'0'},{HOSTINGER_STARTER_PACK_TEST_AMOUNT_CENTS:'12.34'},{HOSTINGER_STARTER_PACK_PRIVATE_ZIP:'relative.zip'}])assert.equal(stage.stageStarterPackConfig({...env,...p},ctx),null);
 assert.equal(stage.stageStarterPackConfig(env,{production:true,origin:h}),null);
 assert.equal(stage.stageStarterPackConfig(env,{production:false,origin:'https://daninihub.com'}),null);
});
function proof({amount=1234,sku='ACADEMY-STARTER',owner=user,price=config.priceId,refunded=false}={}){
 const order={id:'fixture-starter',mode:'sandbox',ownerId:user,sku:'ACADEMY-STARTER',amount:1234,currency:'eur',sessionId:'cs_test_starter'};
 const metadata={order_id:order.id,owner_id:owner,sku};
 const session={id:order.sessionId,livemode:false,status:'complete',payment_status:'paid',mode:'payment',currency:'eur',amount_total:amount,automatic_tax:{enabled:false},total_details:{amount_tax:0},metadata,payment_intent:{id:'pi_fixture_starter',livemode:false,status:'succeeded',amount_received:amount,currency:'eur',latest_charge:{id:'ch_fixture_starter',livemode:false,paid:true,refunded,amount_refunded:refunded?amount:0}},line_items:{has_more:false,data:[{quantity:1,price:{id:price,livemode:false,currency:'eur',unit_amount:amount,type:'one_time'}}]}};
 const event={id:'evt_fixture_starter',type:'checkout.session.completed',livemode:false,data:{object:{id:order.sessionId,object:'checkout.session',metadata,payment_intent:session.payment_intent.id}}};
 const rawBody=Buffer.from(JSON.stringify(event)),signature=sdk.webhooks.generateTestHeaderString({payload:rawBody.toString(),secret:config.signingSecret});
 const stripe={webhooks:sdk.webhooks,accounts:{retrieveCurrent:async()=>({id:config.account})},checkout:{sessions:{retrieve:async()=>session}}};
 return {stripe,config,order,rawBody,signature};
}
test('real Stripe SDK signed sandbox proof verifies specifically configured Starter Pack and rejects forged product, amount, account and refund',async()=>{
 assert.equal((await verifySandboxCheckout(proof())).sku,'ACADEMY-STARTER');
 for(const p of [{amount:1},{sku:'AUTO-CHECK'},{owner:'other'},{price:'price_entry'},{refunded:true}])await assert.rejects(verifySandboxCheckout(proof(p)));
 const x=proof();await assert.rejects(verifySandboxCheckout({...x,config:{...config,sku:'ENTRY'}}),{code:'sandbox_required'});
});
test('customer panel rejects wrong SKU/mode/amount and displays download only from verified paid state',async()=>{
 const {starterOrderState}=await import('../../src/lib/starter-pack-sandbox-client.mjs');
 const o={id:user,sku:'ACADEMY-STARTER',mode:'sandbox',currency:'eur',amount:1234,status:'pending'};
 assert.equal(starterOrderState(o).checkout,true);assert.equal(starterOrderState(o).download,false);
 assert.equal(starterOrderState({...o,status:'paid'}).download,true);assert.equal(starterOrderState({...o,status:'revoked'}).download,false);
 for(const p of [{sku:'ENTRY'},{mode:'live'},{amount:0},{status:'checkout_returned'}])assert.throws(()=>starterOrderState({...o,...p}));
});
