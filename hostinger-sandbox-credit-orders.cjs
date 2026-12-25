'use strict';
// Private sandbox order reconciliation. No HTTP endpoint, live payment or checkout creation.
const {sandboxLedger}=require('./hostinger-sandbox-credit-ledger.cjs');
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(v);
const owner=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
const positive=v=>Number.isSafeInteger(v)&&v>0&&v<=1000000;
async function initializeSandboxCreditOrders(pool){
 await pool.execute(`CREATE TABLE IF NOT EXISTS danini_sandbox_credit_orders (
 reference_id VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 product_id VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 paypal_order_id VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
 amount_cents INT UNSIGNED NOT NULL, units INT UNSIGNED NOT NULL,
 status VARCHAR(16) NOT NULL DEFAULT 'CREATED',
 capture_id VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin UNIQUE,
 created_at BIGINT NOT NULL, paid_at BIGINT NULL
 ) ENGINE=InnoDB`);
}
function validOrder(o){return !!o&&id(o.reference_id)&&owner(o.user_id)&&id(o.product_id)&&id(o.paypal_order_id)&&positive(o.amount_cents)&&positive(o.units)&&['CREATED','PAID'].includes(o.status);}
function verifyCreditCapture(order,remote,merchant){
 if(!validOrder(order)||!id(merchant)||remote?.id!==order.paypal_order_id||remote.status!=='COMPLETED'||remote.intent!=='CAPTURE'||!Array.isArray(remote.purchase_units)||remote.purchase_units.length!==1)return null;
 const u=remote.purchase_units[0],captures=u.payments?.captures;
 if(u.custom_id!==order.reference_id||u.payee?.merchant_id!==merchant||!Array.isArray(captures)||captures.length!==1)return null;
 const c=captures[0];
 if(c.status!=='COMPLETED'||c.amount?.currency_code!=='EUR'||c.amount?.value!==(order.amount_cents/100).toFixed(2)||!id(c.id))return null;
 if(order.status==='PAID'&&order.capture_id!==c.id)return null;
 return c.id;
}
// Full refund only, independently read from PayPal sandbox; partial/disputed cases need review.
function verifyFullRefund(order,remote,merchant){
 if(!order||!['PAID','REFUNDED'].includes(order.status)||!id(order.capture_id)||!id(merchant))return false;
 if(remote?.id!==order.paypal_order_id||remote.intent!=='CAPTURE'||!Array.isArray(remote.purchase_units)||remote.purchase_units.length!==1)return false;
 const u=remote.purchase_units[0],captures=u.payments?.captures;
 if(u.custom_id!==order.reference_id||u.payee?.merchant_id!==merchant||!Array.isArray(captures)||captures.length!==1)return false;
 const c=captures[0];return c.id===order.capture_id&&c.status==='REFUNDED'&&c.amount?.currency_code==='EUR'&&c.amount?.value===(order.amount_cents/100).toFixed(2);
}
function sandboxCreditOrders(pool,env,{retrieve}={}){
 const merchant=env.HOSTINGER_SANDBOX_MERCHANT_ID;
 if(env.PAYPAL_ENV!=='sandbox'||env.HOSTINGER_CREDIT_PAYMENT_TEST_ENABLED!=='true'||!id(merchant))throw Error('sandbox_credit_payment_disabled');
 const l=sandboxLedger(pool,{enabled:true});
 const get=retrieve??(async orderId=>{
  const {paypal}=await import('./workers/danini-digital-commerce.mjs');
  return paypal({...env,PAYPAL_ENV:'sandbox'},'/v2/checkout/orders/'+encodeURIComponent(orderId));
 });
 const rfqAmount=()=>{
  const value=env.HOSTINGER_RFQ10_SANDBOX_AMOUNT_CENTS;
  if(typeof value!=='string'||!/^\d+$/.test(value)||!positive(Number(value)))throw Error('rfq10_sandbox_amount_not_configured');
  return Number(value);
 };
 // Internal server-owned order binding only; no client-supplied price or credit grant route.
 async function registerOrder(actor,order){
   if(actor?.authenticated!==true||actor.userId!==order?.user_id||!validOrder({...order,status:'CREATED'}))throw Error('invalid_order');
   if(order.product_id==='RFQ-10'&&(order.units!==10||order.amount_cents!==rfqAmount()))throw Error('invalid_rfq10_order');
   await pool.execute("INSERT INTO danini_sandbox_credit_orders (reference_id,user_id,product_id,paypal_order_id,amount_cents,units,status,created_at) VALUES (?,?,?,?,?,?,'CREATED',?)",[order.reference_id,order.user_id,order.product_id,order.paypal_order_id,order.amount_cents,order.units,Math.floor(Date.now()/1000)]);
 }
 return Object.freeze({
  registerOrder,
  async registerRfqOrder(actor,order){
   if(!order||Object.keys(order).length!==2||!id(order.reference_id)||!id(order.paypal_order_id))throw Error('invalid_rfq10_order');
   return registerOrder(actor,{...order,user_id:actor?.userId,product_id:'RFQ-10',units:10,amount_cents:rfqAmount()});
  },
  async reconcileRefund(actor,reference){
   if(actor?.authenticated!==true||!owner(actor.userId)||!id(reference))throw Error('invalid_identity');
   const [rows]=await pool.execute('SELECT * FROM danini_sandbox_credit_orders WHERE reference_id=? AND user_id=?',[reference,actor.userId]);
   const order=rows[0];if(!order||!['PAID','REFUNDED'].includes(order.status))throw Error('order_not_found');
   const remote=await get(order.paypal_order_id);
   if(!verifyFullRefund(order,remote,merchant))throw Error('refund_not_verified');
   const result=await l.revokeRefund(actor,order.capture_id,order.units,async conn=>{
    const [locked]=await conn.execute('SELECT * FROM danini_sandbox_credit_orders WHERE reference_id=? AND user_id=? FOR UPDATE',[reference,actor.userId]);
    const current=locked[0];if(!current||current.status!=='PAID'||current.units!==order.units||current.capture_id!==order.capture_id||!verifyFullRefund(current,remote,merchant))throw Error('order_changed');
    const [r]=await conn.execute("UPDATE danini_sandbox_credit_orders SET status='REFUNDED' WHERE reference_id=? AND user_id=? AND status='PAID'",[reference,actor.userId]);return r.affectedRows===1;
   });
   return {verified:true,applied:result.applied,balance:result.balance,reviewRequired:true};
  },
  async reconcile(actor,reference){
   if(actor?.authenticated!==true||!owner(actor.userId)||!id(reference))throw Error('invalid_identity');
   const [rows]=await pool.execute('SELECT * FROM danini_sandbox_credit_orders WHERE reference_id=? AND user_id=?',[reference,actor.userId]);
   const order=rows[0];
   if(!validOrder(order))throw Error('order_not_found');
   const remote=await get(order.paypal_order_id);
   const capture=verifyCreditCapture(order,remote,merchant);
   if(!capture)throw Error('payment_not_verified');
   const result=await l.grantVerifiedOrder(actor,capture,order.units,async conn=>{
    const [locked]=await conn.execute('SELECT * FROM danini_sandbox_credit_orders WHERE reference_id=? AND user_id=? FOR UPDATE',[reference,actor.userId]);
    const current=locked[0];
    if(!validOrder(current)||current.status!=='CREATED'||current.product_id!==order.product_id||current.units!==order.units||current.amount_cents!==order.amount_cents||verifyCreditCapture(current,remote,merchant)!==capture)throw Error('order_changed');
    const [updated]=await conn.execute("UPDATE danini_sandbox_credit_orders SET status='PAID',capture_id=?,paid_at=? WHERE reference_id=? AND user_id=? AND status='CREATED'",[capture,Math.floor(Date.now()/1000),reference,actor.userId]);
    return updated.affectedRows===1;
   });
   // A global capture replay for a different order must never report that order paid.
   if(result.duplicate&&order.status!=='PAID'){
    const [latest]=await pool.execute('SELECT * FROM danini_sandbox_credit_orders WHERE reference_id=? AND user_id=?',[reference,actor.userId]);
    if(latest[0]?.status!=='PAID'||latest[0]?.capture_id!==capture)throw Error('capture_already_used');
   }
   return {verified:true,applied:result.applied,balance:result.balance};
  }
 });
}
module.exports={initializeSandboxCreditOrders,verifyCreditCapture,verifyFullRefund,sandboxCreditOrders};
