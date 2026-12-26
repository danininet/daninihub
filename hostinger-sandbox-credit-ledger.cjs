'use strict';
// Private sandbox ledger. No public checkout, credit grants or inference route.
// Only explicit QA fixtures may enter this isolated ledger; never use real payment records.
const {createHash}=require('node:crypto');
const {createWorkersAI,reserveCapacity,reserveFinancial,TEXT}=require('./hostinger-ai-provider.cjs');
const validId=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,96}$/.test(v);
const positive=v=>Number.isSafeInteger(v)&&v>0&&v<=1000000;
const digest=v=>createHash('sha256').update(v).digest('hex');
const ownerId=actor=>{if(actor?.authenticated!==true||typeof actor.userId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(actor.userId))throw Error('verified_identity_required');return actor.userId;};
async function initializeSandboxLedger(pool){
 await pool.execute(`CREATE TABLE IF NOT EXISTS danini_sandbox_credit_accounts (
 user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 balance INT UNSIGNED NOT NULL DEFAULT 0
 ) ENGINE=InnoDB`);
 await pool.execute(`CREATE TABLE IF NOT EXISTS danini_sandbox_credit_events (
 event_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 event_type VARCHAR(16) NOT NULL, units INT UNSIGNED NOT NULL,
 reference_id VARCHAR(96) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 created_at BIGINT NOT NULL, INDEX sandbox_credit_owner(user_id,created_at)
 ) ENGINE=InnoDB`);
}
// The caller must own the InnoDB transaction. Reuse this exact ledger mutation
// for providers rather than adding a second balance or doing a second commit.
async function changeOnConnection(c,user,{type,reference,units,guard}){
 if(!['fixture_grant','payment_grant','reserve','ai_reserve','refund_full'].includes(type)||!validId(reference)||!positive(units))throw Error('invalid_credit_event');
 const key=digest(type+':'+(['reserve','ai_reserve'].includes(type)?user+':':'')+reference);
   await c.execute('INSERT INTO danini_sandbox_credit_accounts (user_id,balance) VALUES (?,0) ON DUPLICATE KEY UPDATE user_id=VALUES(user_id)',[user]);
   const [accounts]=await c.execute('SELECT balance FROM danini_sandbox_credit_accounts WHERE user_id=? FOR UPDATE',[user]);
   const balance=accounts[0]?.balance;
   if(!Number.isSafeInteger(balance)||balance<0||balance>1000000)throw Error('invalid_balance');
   if(['reserve','ai_reserve'].includes(type)){
    const [holds]=await c.execute("SELECT event_key FROM danini_sandbox_credit_events WHERE user_id=? AND event_type='refund_full' LIMIT 1 FOR UPDATE",[user]);
    if(holds.length)throw Error('account_refund_review_required');
   }
   const [insert]=await c.execute('INSERT IGNORE INTO danini_sandbox_credit_events (event_key,user_id,event_type,units,reference_id,created_at) VALUES (?,?,?,?,?,?)',[key,user,type,units,reference,Math.floor(Date.now()/1000)]);
   if(insert.affectedRows!==1){
    const [existing]=await c.execute('SELECT user_id,event_type,units,reference_id FROM danini_sandbox_credit_events WHERE event_key=? FOR UPDATE',[key]);
    const old=existing[0];
    if(!old||old.user_id!==user||old.event_type!==type||old.units!==units||old.reference_id!==reference)throw Error('credit_event_conflict');
    return {applied:false,duplicate:true,balance};
   }
   const next=type==='refund_full'?Math.max(0,balance-units):balance+(['fixture_grant','payment_grant'].includes(type)?units:-units);
   if(next<0||next>1000000)throw Error(next<0?'insufficient_credits':'credit_limit');
   const [updated]=await c.execute('UPDATE danini_sandbox_credit_accounts SET balance=? WHERE user_id=?',[next,user]);
   if(updated.affectedRows!==1&&next!==balance)throw Error('credit_write_failed');
   if(['ai_reserve','payment_grant','refund_full'].includes(type)&&(typeof guard!=='function'||!await guard(c)))throw Error('ai_budget_unavailable_or_exhausted');
   return {applied:true,duplicate:false,balance:next};
}
// Internal only: invoked by the dedicated sandbox Stripe order transaction
// AFTER signed event + provider account/price/amount/owner verification.
// No public endpoint or fixture grant. Use a provider-namespaced digest to
// avoid provider/capture identifier length limits and cross-provider collision.
async function applyStripeRfqCredit(c,order,charge,refund=false){
 if(!['sandbox','live'].includes(order?.mode)||order.sku!=='RFQ-10'||(order.mode==='sandbox'?order.amount!==1234:!positive(order.amount)||order.amount>100000)||order.currency!=='eur'||order.report?.schema!=='danini.rfq.credit-pack.v1'||order.report.mode!=='RFQ_CREDIT'||order.report.units!==10||
    typeof order.account!=='string'||!order.account.startsWith('acct_')||typeof charge!=='string'||!charge.startsWith('ch_')||charge.length>200)throw Error('invalid_rfq_credit_order');
 const user=ownerId({authenticated:true,userId:order.ownerId});
 const reference='STRIPE-'+digest(order.account+':'+charge);
 return changeOnConnection(c,user,{type:refund?'refund_full':'payment_grant',reference,units:10,guard:async()=>true});
}
function sandboxLedger(pool,{enabled=false}={}){
 function requireEnabled(){if(enabled!==true)throw Error('sandbox_ledger_disabled');}
 async function change(actor,event){
  requireEnabled();const user=ownerId(actor);
  for(let attempt=0;;attempt++){
   const c=await pool.getConnection();let committing=false;
   try{
    await c.beginTransaction();const result=await changeOnConnection(c,user,event);
    committing=true;await c.commit();return result;
   }catch(e){await c.rollback();if(committing||e.code!=='ER_LOCK_DEADLOCK'||attempt>=4)throw e;}finally{c.release();}
  }
 }
 return Object.freeze({
  async accountStatus(actor){requireEnabled();const user=ownerId(actor);
   const [rows]=await pool.execute("SELECT COALESCE((SELECT balance FROM danini_sandbox_credit_accounts WHERE user_id=?),0) AS balance, EXISTS(SELECT 1 FROM danini_sandbox_credit_events WHERE user_id=? AND event_type='refund_full') AS refund_review_required",[user,user]);
   const row=rows[0];if(!row||!Number.isSafeInteger(row.balance)||row.balance<0||row.balance>1000000||![0,1].includes(row.refund_review_required))throw Error('invalid_balance');
   return {balance:row.balance,refundReviewRequired:row.refund_review_required===1};
  },
  async balance(actor){requireEnabled();const user=ownerId(actor);const [rows]=await pool.execute('SELECT balance FROM danini_sandbox_credit_accounts WHERE user_id=?',[user]);const value=rows[0]?.balance??0;if(!Number.isSafeInteger(value)||value<0||value>1000000)throw Error('invalid_balance');return value;},
  // Internal test fixture only, NOT a payment verifier. No HTTP handler exports this.
  grantFixture(actor,reference,units){return change(actor,{type:'fixture_grant',reference,units});},
  // Private verified-order adapter; never expose this callback to an HTTP client.
  grantVerifiedOrder(actor,captureId,units,guard){
   return change(actor,{type:'payment_grant',reference:captureId,units,guard});
  },
  revokeRefund(actor,captureId,units,guard){return change(actor,{type:'refund_full',reference:captureId,units,guard});},
  reserve(actor,reference,units){return change(actor,{type:'reserve',reference,units});},
  reserveInference(actor,reference,units,model,financial){
   if(model!==TEXT)throw Error('sandbox_model_not_allowed');
   return change(actor,{type:'ai_reserve',reference,units,guard:async c=>{const now=new Date();return await reserveCapacity(c,'academy',model,{text:8,vision:0},now)&&await reserveFinancial(c,model,financial,now);}});
  }
 });
}
// Private factory only. No HTTP route or real payment grant is exposed.
function createSandboxCreditAI({pool,enabled=false,actor,reference,units,financial,token,fetcher}={}){
 if(enabled!==true)throw Error('sandbox_credit_ai_disabled');
 const l=sandboxLedger(pool,{enabled:true});
 ownerId(actor);
 if(!validId(reference)||!positive(units))throw Error('invalid_credit_event');
 return createWorkersAI({token,fetcher,reserve:async model=>{
  if(model!==TEXT)return false;
  const r=await l.reserveInference(actor,reference,units,model,financial);
  return r.applied===true&&r.duplicate===false;
 }});
}
module.exports={initializeSandboxLedger,sandboxLedger,createSandboxCreditAI,applyStripeRfqCredit};
