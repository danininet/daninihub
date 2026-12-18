import test from 'node:test';
import assert from 'node:assert/strict';
import mod from '../../hostinger-rfq-sandbox-commerce.cjs';
const actor={authenticated:true,userId:'11111111-1111-4111-8111-111111111111'};
const env={PAYPAL_ENV:'sandbox',HOSTINGER_CREDIT_PAYMENT_TEST_ENABLED:'true',HOSTINGER_RFQ_COMMERCE_TEST_ENABLED:'true',HOSTINGER_RFQ_SANDBOX_AMOUNT_CENTS:'100',HOSTINGER_SANDBOX_MERCHANT_ID:'TEST-MERCHANT'};
function harness(remotePatch={}){
 const calls=[],writes=[];
 const pool={async execute(sql,args){writes.push({sql,args});return [{affectedRows:1}]}};
 const api=mod.createRfqSandboxCommerce({pool,env,transport:async(path,options)=>{calls.push({path,options});return {id:'ORDER-1',status:'CREATED',links:[{rel:'approve',href:'https://www.sandbox.paypal.com/checkoutnow?token=ORDER-1'}],...remotePatch}}});
 return {api,calls,writes};
}
test('RFQ adapter refuses live mode, missing gate and invalid amount',()=>{
 for(const patch of [{PAYPAL_ENV:'live'},{HOSTINGER_RFQ_COMMERCE_TEST_ENABLED:'false'},{HOSTINGER_CREDIT_PAYMENT_TEST_ENABLED:'false'},{HOSTINGER_RFQ_SANDBOX_AMOUNT_CENTS:'0'}])assert.throws(()=>mod.createRfqSandboxCommerce({pool:{},env:{...env,...patch}}));
});
test('server binds RFQ test SKU, fixed ten units and amount to verified owner',async()=>{
 const {api,calls,writes}=harness({status:'PAYER_ACTION_REQUIRED'});
 const out=await api.createOrder(actor,{units:999,amount:0});
 assert.equal(calls.length,1);
 assert.equal(calls[0].options.body.purchase_units[0].custom_id,out.reference);
 assert.equal(calls[0].options.body.purchase_units[0].amount.value,'1.00');
 const experience=calls[0].options.body.payment_source.paypal.experience_context;
 assert.equal(experience.return_url,'https://gleaming-orangered-crow-58.hostingersite.com/de/business/');
 assert.equal(experience.cancel_url,experience.return_url);
 assert.equal(experience.shipping_preference,'NO_SHIPPING');
 assert.deepEqual(writes[0].args.slice(0,6),[out.reference,actor.userId,'rfq-sandbox-10','ORDER-1',100,10]);
 assert.equal(new URL(out.approvalUrl).origin,'https://www.sandbox.paypal.com');
});
test('anonymous order and non-sandbox redirect fail without grant',async()=>{
 const a=harness();
 await assert.rejects(a.api.createOrder({authenticated:false}),/verified_identity_required/);
 assert.equal(a.calls.length,0);
 const b=harness({links:[{rel:'approve',href:'https://www.paypal.com/checkoutnow'}]});
 await assert.rejects(b.api.createOrder(actor),/invalid_approval_url/);
 assert.equal(b.writes.length,0);
});
test('foreign or missing order cannot trigger provider capture',async()=>{
 let calls=0;
 const pool={async execute(sql,args){assert.equal(args[1],actor.userId);assert.equal(args[2],'rfq-sandbox-10');return [[]]}};
 const api=mod.createRfqSandboxCommerce({pool,env,transport:async()=>{calls++;throw Error('unexpected')}});
 await assert.rejects(api.capture(actor,'22222222-2222-4222-8222-222222222222'),/order_not_found/);
 assert.equal(calls,0);
});
