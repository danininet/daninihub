import test from 'node:test';
import assert from 'node:assert/strict';
import prices from '../../core/commercial-prices.json' with {type:'json'};
import {sandboxProductPolicy} from '../../core/academy-starter-pack.mjs';
import starter from '../../hostinger-starter-pack-stage.cjs';
import rfq from '../../hostinger-rfq-credit-stage.cjs';
import {verifiedSandboxCheckout,STAGING_ORIGIN} from '../../src/academy/autocheck-sandbox-route.mjs';

const ctx={production:false,origin:STAGING_ORIGIN};
const acct='acct_test_fixture', key='sk_test_fixture', hook='whsec_test_fixture';
const sdkPrice='price_test_fixture';
const flags=(p)=>({[p+'_SANDBOX_ENABLED']:'true',[p+'_SANDBOX_APPROVED']:'true',[p+'_SANDBOX_TAX_APPROVED']:'true',[p+'_SANDBOX_TAX_MODE']:'none',[p+'_STRIPE_ACCOUNT']:acct,[p+'_STRIPE_TEST_PRICE']:sdkPrice,[p+'_STRIPE_WEBHOOK_SECRET']:hook,[p+'_PRIVATE_ZIP']:'/private/package.zip'});
const zipSkus={'ACADEMY-STARTER':'HOSTINGER_STARTER_PACK','AUTO-KIT-SR':'HOSTINGER_AUTO_KIT_SR','AUTO-KIT-DE':'HOSTINGER_AUTO_KIT_DE','DPL-SR':'HOSTINGER_DPL_SR'};
for(const [sku,p] of Object.entries(zipSkus)){
 test(sku+' TEST uses catalog amount and same-account TEST key',()=>{
  const env={...flags(p),HOSTINGER_STARTER_PACK_STRIPE_ACCOUNT:acct,HOSTINGER_STARTER_PACK_STRIPE_TEST_KEY:key,[p+'_TEST_AMOUNT_CENTS']:String(prices[sku])};
  const result=starter.stageStarterPackConfig(env,ctx,sku);
  assert.equal(result.secret,key);assert.equal(result.config.mode,'sandbox');assert.equal(result.config.production,false);
  assert.deepEqual(sandboxProductPolicy(result.config),{sku,amount:prices[sku]});
  assert.equal(starter.stageStarterPackConfig({...env,[p+'_SANDBOX_APPROVED']:'false'},ctx,sku),null);
  assert.equal(starter.stageStarterPackConfig({...env,[p+'_STRIPE_TEST_KEY']:'sk_live_fixture'},ctx,sku),null);
  assert.equal(starter.stageStarterPackConfig(env,{production:true,origin:'https://daninihub.com',hostname:'daninihub.com'},sku),null);
  if(sku!=='ACADEMY-STARTER'){
   assert.equal(starter.stageStarterPackConfig({...env,[p+'_STRIPE_ACCOUNT']:'acct_other'},ctx,sku),null);
   assert.equal(starter.stageStarterPackConfig({...env,[p+'_TEST_AMOUNT_CENTS']:'1'},ctx,sku),null);
  }
 });
}
test('RFQ catalog amount and historical fixture accepted; arbitrary amount rejected',()=>{
 const p='HOSTINGER_RFQ10';
 const env={...flags(p),[p+'_STRIPE_SANDBOX_ENABLED']:'true',[p+'_STRIPE_SANDBOX_APPROVED']:'true',[p+'_STRIPE_TEST_KEY']:key};
 for(const amount of [1234,prices['RFQ-10']]){
  const c=rfq.stageRfqCreditConfig({...env,[p+'_SANDBOX_AMOUNT_CENTS']:String(amount)},ctx).config;
  assert.deepEqual(sandboxProductPolicy(c),{sku:'RFQ-10',amount});
 }
 assert.equal(rfq.stageRfqCreditConfig({...env,[p+'_SANDBOX_AMOUNT_CENTS']:'1'},ctx),null);
 assert.throws(()=>sandboxProductPolicy({sku:'RFQ-10',amount:1,taxMode:'none',taxApproved:true}),/sandbox_required/);
});
test('new inclusive TEST price opens sandbox checkout; wrong mode and exclusive price refused',async()=>{
 const sku='AUTO-KIT-SR',amount=prices[sku],id='123e4567-e89b-42d3-a456-426614174000',ownerId='123e4567-e89b-42d3-a456-426614174001';
 const config={mode:'sandbox',production:false,enabled:true,sku,amount,taxMode:'none',taxApproved:true,account:acct,priceId:sdkPrice,signingSecret:hook};
 const order={mode:'sandbox',sku,amount,currency:'eur',id,ownerId,language:'sr'};
 const metadata={sku,order_id:id,owner_id:ownerId};
 const sessionId='cs_test_fixture';
 const session={id:sessionId,livemode:false,mode:'payment',status:'open',payment_status:'unpaid',currency:'eur',amount_total:amount,automatic_tax:{enabled:false},total_details:{amount_tax:0},metadata,url:'https://checkout.stripe.com/g/pay/'+sessionId};
 let captured, bound;
 const price={id:sdkPrice,active:true,livemode:false,type:'one_time',currency:'eur',unit_amount:amount,tax_behavior:'inclusive',metadata:{danini_sku:sku,environment:'sandbox'}};
 const store={reserveCheckout:async()=>order,bindCheckout:async(_actor,_id,s)=>{bound=s;}};
 const client={accounts:{retrieveCurrent:async()=>({id:acct})},prices:{retrieve:async()=>price},checkout:{sessions:{create:async p=>{captured=p;return session;}}}};
 const out=await verifiedSandboxCheckout(store,client,config,{},id);
 assert.equal(out.sessionId,sessionId);assert.equal(bound,sessionId);assert.equal(captured.line_items[0].price,sdkPrice);assert.equal(captured.automatic_tax.enabled,false);
 for(const bad of [{livemode:true},{tax_behavior:'exclusive'},{unit_amount:1},{metadata:{danini_sku:sku,environment:'live'}}]){
  const original={...price};Object.assign(price,bad);
  await assert.rejects(verifiedSandboxCheckout(store,client,config,{},id),/price_configuration_invalid/);
  Object.assign(price,original);
 }
});

import qa from '../../hostinger-commerce-qa.cjs';
import {commerceApiPath} from '../../src/lib/autocheck-sandbox-client.mjs';
import {rfqCreditOrderState} from '../../src/lib/rfq-credit-sandbox-client.mjs';
test('explicit canonical TEST selection keeps LIVE available and fails closed without owner gate',()=>{
 const p='HOSTINGER_RFQ10';const canonical={production:true,hostname:'daninihub.com',origin:'https://daninihub.com'};
 const owner='123e4567-e89b-42d3-a456-426614174000',actor='123e4567-e89b-42d3-a456-426614174001';
 const env={...flags(p),[p+'_STRIPE_SANDBOX_ENABLED']:'true',[p+'_STRIPE_SANDBOX_APPROVED']:'true',[p+'_STRIPE_TEST_KEY']:key,[p+'_SANDBOX_AMOUNT_CENTS']:'1990',
 HOSTINGER_COMMERCE_LIVE_ENABLED:'true',HOSTINGER_COMMERCE_PUBLIC_REGISTRATION_APPROVED:'true',HOSTINGER_COMMERCE_LEGAL_APPROVED:'true',HOSTINGER_COMMERCE_DIRECT_LIVE_APPROVED:'true',
 [p+'_LIVE_APPROVED']:'true',[p+'_LIVE_TAX_APPROVED']:'true',[p+'_LIVE_TAX_MODE']:'manual_inclusive',[p+'_STRIPE_LIVE_ACCOUNT']:acct,[p+'_STRIPE_LIVE_PRICE']:'price_live_fixture',[p+'_STRIPE_LIVE_WEBHOOK_SECRET']:'whsec_live_fixture',[p+'_STRIPE_LIVE_KEY']:'sk_live_fixture',[p+'_LIVE_AMOUNT_CENTS']:'1990',
 HOSTINGER_COMMERCE_QA_ON_PUBLIC_HOST:'true',HOSTINGER_COMMERCE_QA_OWNER_ID:owner,HOSTINGER_COMMERCE_QA_ACTOR_ID:actor};
 assert.equal(rfq.stageRfqCreditConfig(env,qa.commerceRequestContext(canonical,{})).config.mode,'live');
 const requested=qa.commerceRequestContext(canonical,{danini_qa:'1'});
 const testConfig=rfq.stageRfqCreditConfig(env,requested);
 assert.equal(testConfig.secret,key);assert.equal(testConfig.config.mode,'sandbox');assert.equal(testConfig.config.qaOwnerId,owner);assert.equal(testConfig.config.qaActorId,actor);
 assert.equal(rfq.stageRfqCreditConfig({...env,HOSTINGER_COMMERCE_QA_ON_PUBLIC_HOST:'false'},requested),null);
 assert.equal(rfq.stageRfqCreditConfig({...env,HOSTINGER_COMMERCE_QA_ACTOR_ID:owner},requested),null);
 assert.equal(rfq.stageRfqCreditConfig(env,qa.commerceRequestContext(canonical,{danini_qa:['1']})).config.mode,'live');
});
test('TEST API query and current RFQ amount are carried only on canonical owner QA page',()=>{
 const path='/api/academy/rfq-credit/config';
 assert.equal(commerceApiPath(path,'https://daninihub.com','?danini_qa=1'),path+'?danini_qa=1');
 assert.equal(commerceApiPath(path,'https://daninihub.com','?danini_qa=0'),path);
 assert.equal(commerceApiPath(path,STAGING_ORIGIN,'?danini_qa=1'),path);
 assert.equal(commerceApiPath(path,'https://autodanini.de','?danini_qa=1'),path);
 const order={id:'123e4567-e89b-42d3-a456-426614174000',sku:'RFQ-10',mode:'sandbox',currency:'eur',status:'pending',amount:1990};
 assert.ok(rfqCreditOrderState(order,'sandbox').checkout);
 assert.throws(()=>rfqCreditOrderState({...order,amount:1},'sandbox'));
 assert.throws(()=>rfqCreditOrderState({...order,mode:'live'},'sandbox'));
});
