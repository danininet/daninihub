import test from 'node:test';
import assert from 'node:assert/strict';
import {commercialPublicConfig} from '../../src/academy/autocheck-sandbox-route.mjs';

const config={sku:'ACADEMY-STARTER',amount:2400,mode:'live',production:true,enabled:true,liveApproved:true,taxApproved:true,taxMode:'none',account:'acct_readiness_fixture',priceId:'price_readiness_fixture',publicOrigin:'https://daninihub.com'};
const account={id:config.account,charges_enabled:true};
const price={id:config.priceId,active:true,livemode:true,type:'one_time',currency:'eur',unit_amount:config.amount,tax_behavior:'unspecified',metadata:{danini_sku:config.sku,environment:'live'}};
const transient=()=>Object.assign(Error('temporary provider failure'),{type:'StripeAPIError',statusCode:503});
function provider(accountRead,priceRead=()=>price){
 let calls=0;
 const client={accounts:{retrieveCurrent:async()=>{calls++;return accountRead(calls);}},prices:{retrieve:async()=>priceRead()}};
 return {client,calls:()=>calls};
}
test('shared public readiness retries a transient Stripe read once; concurrent visitors share the attempt',async()=>{
 const p=provider(n=>{if(n===1)throw transient();return account;});
 const [a,b]=await Promise.all([commercialPublicConfig(p.client,config),commercialPublicConfig(p.client,config)]);
 assert.deepEqual(a,b);assert.equal(a.enabled,true);assert.equal(a.amount,2400);assert.equal(p.calls(),2);
 await commercialPublicConfig(p.client,config);assert.equal(p.calls(),2);
});
test('persistent provider failure is shared and rate limited; no unbounded re-probe',async()=>{
 const p=provider(()=>{throw transient();});
 for(const outcome of await Promise.allSettled([commercialPublicConfig(p.client,config),commercialPublicConfig(p.client,config)]))assert.equal(outcome.status,'rejected');
 await assert.rejects(commercialPublicConfig(p.client,config));
 assert.equal(p.calls(),2);
});
test('wrong price and provider authentication failure never retry or enable checkout',async()=>{
 const mismatch=provider(()=>account,()=>({...price,unit_amount:1}));
 await assert.rejects(commercialPublicConfig(mismatch.client,config),{code:'not_found'});
 assert.equal(mismatch.calls(),1);
 const auth=provider(()=>{throw Object.assign(Error('invalid key'),{type:'StripeAuthenticationError',statusCode:401})});
 await assert.rejects(commercialPublicConfig(auth.client,config));assert.equal(auth.calls(),1);
});
test('rate-limited provider response is not retried',async()=>{
 const p=provider(()=>{throw Object.assign(Error('rate limited'),{type:'StripeRateLimitError',statusCode:429});});
 await assert.rejects(commercialPublicConfig(p.client,config));
 assert.equal(p.calls(),1);
});
test('one-time VAT readiness retries transient network failure, not invalid rate',async()=>{
 const c={...config,taxMode:'manual_inclusive',manualCapture:true,vatPolicy:{country:'DE',rate:19,taxRateId:'txr_fixture',approved:true,checkoutAuthorized:true}};
 const valid={id:'txr_fixture',active:true,inclusive:true,livemode:true,country:'DE',percentage:19,tax_type:'vat'};
 const p=provider(()=>account);let calls=0;
 p.client.taxRates={retrieve:async()=>{calls++;if(calls===1)throw Object.assign(Error('connection reset'),{type:'StripeConnectionError'});return valid;}};
 const ready=await commercialPublicConfig(p.client,c);assert.equal(ready.paymentAuthorization,'manual');assert.equal(ready.billingCountry,'DE');assert.equal(calls,2);
 const bad=provider(()=>account);let invalidCalls=0;
 bad.client.taxRates={retrieve:async()=>{invalidCalls++;return {...valid,percentage:7};}};
 await assert.rejects(commercialPublicConfig(bad.client,c),{code:'vat_configuration_invalid'});assert.equal(invalidCalls,1);
});
