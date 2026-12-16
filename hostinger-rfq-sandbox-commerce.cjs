'use strict';
// Private sandbox adapter only. No HTTP route or production activation.
const {randomUUID}=require('node:crypto');
const {sandboxCreditOrders}=require('./hostinger-sandbox-credit-orders.cjs');
const {sandboxLedger}=require('./hostinger-sandbox-credit-ledger.cjs');
const SKU='rfq-sandbox-10';
const STAGING_ORIGIN='https://gleaming-orangered-crow-58.hostingersite.com';
const checkoutReturn=STAGING_ORIGIN+'/de/business/';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function requireActor(actor){
 if(actor?.authenticated!==true||!uuid.test(actor.userId||''))throw Error('verified_identity_required');
}
function createRfqSandboxCommerce({pool,env,transport}={}){
 if(env?.PAYPAL_ENV!=='sandbox'||env.HOSTINGER_CREDIT_PAYMENT_TEST_ENABLED!=='true'||env.HOSTINGER_RFQ_COMMERCE_TEST_ENABLED!=='true')throw Error('rfq_sandbox_disabled');
 // Explicit test-only amount from server configuration, never the client.
 const amount=Number(env.HOSTINGER_RFQ_SANDBOX_AMOUNT_CENTS);
 if(!Number.isSafeInteger(amount)||amount<1||amount>1000000)throw Error('invalid_test_amount');
 const call=transport??(async(path,options)=>{
  const {paypal}=await import('./workers/danini-digital-commerce.mjs');
  return paypal({...env,PAYPAL_ENV:'sandbox'},path,options);
 });
 const orders=sandboxCreditOrders(pool,env,{retrieve:id=>call('/v2/checkout/orders/'+encodeURIComponent(id))});
 const ledger=sandboxLedger(pool,{enabled:true});
 async function owned(actor,reference){
  requireActor(actor);
  if(!uuid.test(reference||''))throw Error('invalid_reference');
  const [rows]=await pool.execute('SELECT * FROM danini_sandbox_credit_orders WHERE reference_id=? AND user_id=? AND product_id=?',[reference,actor.userId,SKU]);
  if(!rows[0])throw Error('order_not_found');
  return rows[0];
 }
 return Object.freeze({
  async createOrder(actor){
   requireActor(actor);
   const reference=randomUUID();
   const remote=await call('/v2/checkout/orders',{method:'POST',requestId:reference,body:{intent:'CAPTURE',payment_source:{paypal:{experience_context:{user_action:'PAY_NOW',shipping_preference:'NO_SHIPPING',return_url:checkoutReturn,cancel_url:checkoutReturn}}},purchase_units:[{custom_id:reference,amount:{currency_code:'EUR',value:(amount/100).toFixed(2)},payee:{merchant_id:env.HOSTINGER_SANDBOX_MERCHANT_ID}}]}});
   if(!/^[A-Za-z0-9_-]{1,80}$/.test(remote?.id||'')||!['CREATED','PAYER_ACTION_REQUIRED'].includes(remote.status))throw Error('invalid_paypal_order');
   const link=remote.links?.find(x=>x.rel==='approve'||x.rel==='payer-action')?.href;
   let url;try{url=new URL(link);}catch{throw Error('invalid_approval_url');}
   if(url.origin!=='https://www.sandbox.paypal.com'||url.username||url.password)throw Error('invalid_approval_url');
   await orders.registerOrder(actor,{reference_id:reference,user_id:actor.userId,product_id:SKU,paypal_order_id:remote.id,amount_cents:amount,units:10});
   return {reference,approvalUrl:url.href};
  },
  async capture(actor,reference){
   const order=await owned(actor,reference);
   if(order.status==='PAID')return orders.reconcile(actor,reference);
   if(order.status!=='CREATED')throw Error('invalid_order_state');
   const path='/v2/checkout/orders/'+encodeURIComponent(order.paypal_order_id);
   const remote=await call(path);
   if(remote?.status==='APPROVED')await call(path+'/capture',{method:'POST',requestId:reference+'-capture'});
   else if(remote?.status!=='COMPLETED')throw Error('order_not_approved');
   return orders.reconcile(actor,reference);
  },
  async reconcileRefund(actor,reference){await owned(actor,reference);return orders.reconcileRefund(actor,reference);},
  balance(actor){requireActor(actor);return ledger.balance(actor);}
 });
}
module.exports={createRfqSandboxCommerce};
