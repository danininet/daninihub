import test from 'node:test';import assert from 'node:assert/strict';import mod from '../../hostinger-sandbox-credit-orders.cjs';
const actor={authenticated:true,userId:'11111111-1111-4111-8111-111111111111'};
const order={reference_id:'CREDIT-TEST',user_id:actor.userId,product_id:'fixture-only',paypal_order_id:'ORDER-1',amount_cents:100,units:5,status:'CREATED'};
const remote={id:'ORDER-1',intent:'CAPTURE',status:'COMPLETED',purchase_units:[{custom_id:'CREDIT-TEST',payee:{merchant_id:'TEST-MERCHANT'},payments:{captures:[{id:'CAPTURE-1',status:'COMPLETED',amount:{currency_code:'EUR',value:'1.00'}}]}}]};
test('credit capture must match server-owned order, merchant, amount, reference and currency',()=>{assert.equal(mod.verifyCreditCapture(order,remote,'TEST-MERCHANT'),'CAPTURE-1');for(const patch of [{id:'wrong'},{status:'APPROVED'},{intent:'AUTHORIZE'}])assert.equal(mod.verifyCreditCapture(order,{...remote,...patch},'TEST-MERCHANT'),null);assert.equal(mod.verifyCreditCapture({...order,amount_cents:200},remote,'TEST-MERCHANT'),null);assert.equal(mod.verifyCreditCapture({...order,reference_id:'PDF'},remote,'TEST-MERCHANT'),null);assert.equal(mod.verifyCreditCapture(order,remote,'OTHER'),null);const wrong=structuredClone(remote);wrong.purchase_units[0].payments.captures[0].amount.currency_code='USD';assert.equal(mod.verifyCreditCapture(order,wrong,'TEST-MERCHANT'),null);});
test('sandbox reconciliation cannot activate with live mode or absent explicit gate',()=>{for(const env of [{PAYPAL_ENV:'live',HOSTINGER_CREDIT_PAYMENT_TEST_ENABLED:'true',HOSTINGER_SANDBOX_MERCHANT_ID:'TEST-MERCHANT'},{PAYPAL_ENV:'sandbox',HOSTINGER_SANDBOX_MERCHANT_ID:'TEST-MERCHANT'}])assert.throws(()=>mod.sandboxCreditOrders({},env),/disabled/)});
test('another account cannot retrieve or reconcile an order',async()=>{let calls=0;const api=mod.sandboxCreditOrders({async execute(sql,args){assert.equal(args[1],actor.userId);return [[]]}},{PAYPAL_ENV:'sandbox',HOSTINGER_CREDIT_PAYMENT_TEST_ENABLED:'true',HOSTINGER_SANDBOX_MERCHANT_ID:'TEST-MERCHANT'},{retrieve:async()=>{calls++;return remote}});await assert.rejects(api.reconcile(actor,'CREDIT-TEST'),/not_found/);assert.equal(calls,0)});

test('only matching fully refunded capture is accepted',()=>{const paid={...order,status:'PAID',capture_id:'CAPTURE-1'};const refund=structuredClone(remote);refund.purchase_units[0].payments.captures[0].status='REFUNDED';assert.equal(mod.verifyFullRefund(paid,refund,'TEST-MERCHANT'),true);refund.purchase_units[0].payments.captures[0].status='PARTIALLY_REFUNDED';assert.equal(mod.verifyFullRefund(paid,refund,'TEST-MERCHANT'),false);assert.equal(mod.verifyFullRefund(paid,remote,'TEST-MERCHANT'),false);});

test('RFQ-10 sandbox registration fixes product and units on the server, accepts no client price',async()=>{
 let inserted=null;const pool={async execute(sql,args){assert.match(sql,/INSERT INTO danini_sandbox_credit_orders/);inserted=args;return [{affectedRows:1}];}};
 const env={PAYPAL_ENV:'sandbox',HOSTINGER_CREDIT_PAYMENT_TEST_ENABLED:'true',HOSTINGER_SANDBOX_MERCHANT_ID:'TEST-MERCHANT',HOSTINGER_RFQ10_SANDBOX_AMOUNT_CENTS:'1234'};
 const api=mod.sandboxCreditOrders(pool,env);
 await assert.rejects(api.registerRfqOrder(actor,{reference_id:'RFQ-1',paypal_order_id:'ORDER-1',units:100}),/invalid/);
 await api.registerRfqOrder(actor,{reference_id:'RFQ-1',paypal_order_id:'ORDER-1'});
 assert.deepEqual(inserted.slice(0,6),['RFQ-1',actor.userId,'RFQ-10','ORDER-1',1234,10]);
 await assert.rejects(mod.sandboxCreditOrders(pool,{...env,HOSTINGER_RFQ10_SANDBOX_AMOUNT_CENTS:''}).registerRfqOrder(actor,{reference_id:'RFQ-2',paypal_order_id:'ORDER-2'}),/not_configured/);
});
