// AUTO-CHECK staging-only order ledger. Existing academy auth and MySQL pool.
// No mounted route, checkout creation, provider API spend or real payment request.
// Synthetic report remains marked MOCK. Live migration and genuine provider
// sandbox must be explicitly tested and approved before a public sale.
import {createHash,randomUUID} from 'node:crypto';
import {verifySandboxCheckout} from './autocheck-stripe-proof.mjs';
import creditLedger from '../hostinger-sandbox-credit-ledger.cjs';
import {validateRfqCreditPrepared} from './rfq-sandbox-product.mjs';
import {sandboxProductPolicy,STARTER_PACK_SKU,STARTER_PACK_FILENAME,STARTER_PACK_SHA,STARTER_PACK_BYTES,validateStarterPackPrepared,readStarterPackZip,staticPackage} from './academy-starter-pack.mjs';
const fail=code=>{throw Object.assign(Error(code),{code});};
const idPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const isId=x=>typeof x==='string'&&idPattern.test(x);
const principal=a=>{if(a?.authenticated!==true||!isId(a.userId))fail('verified_identity_required');return a.userId;};
const nonempty=x=>typeof x==='string'&&x.length>0&&x.length<=200;
const key=(x,prefix)=>nonempty(x)&&x.startsWith(prefix);
function requireSandbox(c){
 sandboxProductPolicy(c);
 if(!['sandbox','live'].includes(c?.mode)||c.enabled!==true||c.production!==(c.mode==='live')||!key(c.account,'acct_')||!key(c.priceId,'price_')||!key(c.signingSecret,'whsec_'))fail('sandbox_required');
}
const orderTable='academy_autocheck_sandbox_orders', eventTable='academy_autocheck_sandbox_events', candidateTable='academy_autocheck_sandbox_candidates';
const schema=[
 `CREATE TABLE IF NOT EXISTS ${orderTable} (
  id CHAR(36) PRIMARY KEY, owner_user_id CHAR(36) NOT NULL, draft_id CHAR(36) NOT NULL,
  report_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  language CHAR(2) NOT NULL, sku VARCHAR(32) NOT NULL,
  account_id VARCHAR(200) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  price_id VARCHAR(200) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  amount_cents INT NOT NULL, currency CHAR(3) NOT NULL,
  state VARCHAR(16) NOT NULL, checkout_started_at BIGINT, session_id VARCHAR(200) CHARACTER SET ascii COLLATE ascii_bin UNIQUE,
  intent_id VARCHAR(200) CHARACTER SET ascii COLLATE ascii_bin UNIQUE,
  charge_id VARCHAR(200) CHARACTER SET ascii COLLATE ascii_bin UNIQUE,
  delivery_count INT NOT NULL DEFAULT 0, report_json MEDIUMTEXT NOT NULL,
  created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL,
  UNIQUE KEY autocheck_owner_draft(owner_user_id,draft_id),
  INDEX autocheck_owner_updated(owner_user_id,updated_at),
  FOREIGN KEY(owner_user_id) REFERENCES academy_users(id) ON DELETE CASCADE
 ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
 `CREATE TABLE IF NOT EXISTS ${eventTable} (
  id VARCHAR(200) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  order_id CHAR(36) NOT NULL, event_type VARCHAR(32) NOT NULL, fingerprint CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  created_at BIGINT NOT NULL,
  FOREIGN KEY(order_id) REFERENCES ${orderTable}(id) ON DELETE CASCADE
 ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
 `CREATE TABLE IF NOT EXISTS ${candidateTable} (
  order_id CHAR(36) PRIMARY KEY, state VARCHAR(16) NOT NULL, result_json TEXT, updated_at BIGINT NOT NULL,
  FOREIGN KEY(order_id) REFERENCES ${orderTable}(id) ON DELETE CASCADE
 ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
];
export async function initializeSandboxOrders(pool,config){requireSandbox(config);for(const statement of schema)await pool.execute(statement);if(config.sku==='RFQ-10')await creditLedger.initializeSandboxLedger(pool);}
async function tx(pool,fn){const c=await pool.getConnection();try{await c.beginTransaction();const value=await fn(c);await c.commit();return value;}catch(e){try{await c.rollback()}catch{}throw e;}finally{c.release();}}
const select='SELECT * FROM '+orderTable;
function parse(r,c){
 if(!r||(c.qaActorId&&r.owner_user_id!==c.qaActorId))fail('not_found');
 const p=sandboxProductPolicy(c);
 if(r.sku!==p.sku)fail('not_found');
 if(r.account_id!==c.account||r.price_id!==c.priceId||Number(r.amount_cents)!==p.amount||r.currency!=='eur')fail('configuration_mismatch');
 return {id:r.id,ownerId:r.owner_user_id,mode:c.mode,language:r.language,sku:r.sku,account:r.account_id,priceId:r.price_id,amount:Number(r.amount_cents),currency:r.currency,status:r.state,checkoutStartedAt:r.checkout_started_at===null?null:Number(r.checkout_started_at),sessionId:r.session_id,intent:r.intent_id,charge:r.charge_id,deliveryCount:Number(r.delivery_count),report:JSON.parse(r.report_json)};
}
async function load(c,id,config,owner,lock=false){
 if(!isId(id))fail('not_found');const sql=select+' WHERE id=?'+(owner?' AND owner_user_id=?':'')+(lock?' FOR UPDATE':'');
 const [rows]=await c.execute(sql,owner?[id,owner]:[id]);return parse(rows[0],config);
}
const hash=raw=>createHash('sha256').update(raw).digest('hex');
async function record(c,order,eventId,type,fingerprint){
 const [rows]=await c.execute('SELECT order_id,event_type,fingerprint FROM '+eventTable+' WHERE id=? FOR UPDATE',[eventId]);
 if(rows.length){
  if(rows[0].order_id!==order.id||rows[0].event_type!==type||rows[0].fingerprint!==fingerprint)fail('event_collision');
  return false;
 }
 await c.execute('INSERT INTO '+eventTable+'(id,order_id,event_type,fingerprint,created_at) VALUES (?,?,?,?,?)',[eventId,order.id,type,fingerprint,Date.now()]);return true;
}
async function verifyRefundProof(client,config,order,{rawBody,signature}){
 if(!Buffer.isBuffer(rawBody)||rawBody.length===0||rawBody.length>100000||typeof signature!=='string'||signature.length===0||signature.length>2048)fail('signature_invalid');
 let event;try{event=client.webhooks.constructEvent(rawBody,signature,config.signingSecret,300)}catch{fail('signature_invalid')}
 const e=event.data?.object;
 if(event.livemode!==(config.mode==='live')||event.type!=='charge.refunded'||!nonempty(event.id)||(event.account!=null&&event.account!==config.account)||e?.object!=='charge'||e.id!==order.charge||e.payment_intent!==order.intent||e.livemode!==(config.mode==='live')||e.currency!==order.currency||e.amount!==order.amount||!Number.isSafeInteger(e.amount_refunded)||e.amount_refunded<=0||e.amount_refunded>order.amount)fail('event_mismatch');
 const account=await client.accounts.retrieveCurrent();
 if(account?.id!==config.account)fail('account_mismatch');
 const charge=await client.charges.retrieve(order.charge);
 if(charge?.id!==order.charge||charge.livemode!==(config.mode==='live')||charge.payment_intent!==order.intent||charge.currency!==order.currency||charge.amount!==order.amount||charge.paid!==true||!Number.isSafeInteger(charge.amount_refunded)||charge.amount_refunded<e.amount_refunded||charge.amount_refunded>order.amount)fail('refund_mismatch');
 return {id:event.id}; // any proven partial refund revokes conservatively; owner decides policy before live
}
const publicStatus=o=>({id:o.id,ownerId:o.ownerId,mode:o.mode,language:o.language,sku:o.sku,amount:o.amount,currency:o.currency,status:o.status,deliveryCount:o.deliveryCount});
// The candidate is never mixed into report_json or delivered by the fixture PDF.
const candidateFields=['documents','seller','condition','costs'];
function candidateFacts(o){
 const r=o.report;if(!['MOCK','LIVE_DOSSIER'].includes(r.mode)||r.language!==o.language||!Array.isArray(r.documentation)||r.documentation.length!==4||!Number.isSafeInteger(r.costs?.budgetRemainderCents))fail('invalid_report');
 const fields=Object.fromEntries(r.documentation.map(d=>[d.field,d.status]));
 if(Object.keys(fields).length!==4||candidateFields.some(k=>!['unknown','customer_claim'].includes(fields[k])))fail('invalid_report');
 return {language:o.language,fields,budgetOver:r.costs.budgetRemainderCents<0,...(r.category?.id&&r.category.id!=='cars'?{sector:r.category.id}:{})};
}
function candidateResult(r,language){
 const exact=(v,ks)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
 if(!exact(r,['mode','language','questions','model','usage'])||r.mode!=='AI_CANDIDATE'||r.language!==language||typeof r.model!=='string'||r.model.length>160||!/^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+:free$/.test(r.model)||!exact(r.usage,['cost','promptTokens','completionTokens'])||r.usage.cost!==0||![r.usage.promptTokens,r.usage.completionTokens].every(n=>Number.isSafeInteger(n)&&n>=0)||r.usage.promptTokens<1||r.usage.promptTokens>4096||r.usage.completionTokens<1||r.usage.completionTokens>350||!Array.isArray(r.questions)||r.questions.length<1||r.questions.length>3)fail('invalid_model_result');
 const seen=new Set();for(const q of r.questions){if(!exact(q,['field','text'])||!candidateFields.includes(q.field)||seen.has(q.field)||typeof q.text!=='string'||!q.text.trim()||q.text.length>250||/[\x00-\x1f\x7f]/.test(q.text))fail('invalid_model_result');seen.add(q.field);}
 return r;
}
async function loadCandidate(c,id){const [rows]=await c.execute('SELECT * FROM '+candidateTable+' WHERE order_id=? FOR UPDATE',[id]);return rows[0];}
export function createSandboxOrderStore(pool,config,{candidateProvider,confirmation}={}){
 requireSandbox(config);config=Object.freeze({...config});const product=sandboxProductPolicy(config); // server-only configuration, no caller-supplied mode
 return {
  async prepareContract(o){if(config.mode!=='live'||!confirmation)fail('contract_confirmation_required');return confirmation.prepare(o);},
  // Server-only and opt-in. The paid order row is the serialization lock;
  // never hold a DB transaction open over a model request. No automatic retry
  // after an uncertain provider response, crash or validation error.
  async generateCandidate(actor,id){
   if(product.sku!=='AUTO-CHECK'||config.aiCandidateApproved!==true||typeof candidateProvider?.suggest!=='function')fail('ai_not_configured');
   const owner=principal(actor);
   const reservation=await tx(pool,async c=>{
    const o=await load(c,id,config,owner,true);if(config.mode==='live'?o.status!=='pending':o.status!=='paid')fail('entitlement_required');
    const existing=await loadCandidate(c,id);if(existing)return {state:existing.state};
    const facts=candidateFacts(o);
    await c.execute('INSERT INTO '+candidateTable+'(order_id,state,updated_at) VALUES (?,?,?)',[id,'reserved',Date.now()]);
    return {facts};
   });
   if(!reservation.facts)return reservation;
   let value;try{value=candidateResult(await candidateProvider.suggest(reservation.facts,owner),reservation.facts.language);}
   catch(e){await tx(pool,async c=>{await load(c,id,config,owner,true);await c.execute('UPDATE '+candidateTable+' SET state=?,result_json=?,updated_at=? WHERE order_id=?',['failed',null,Date.now(),id]);});throw e;}
   return tx(pool,async c=>{
    const o=await load(c,id,config,owner,true);if(config.mode==='live'?o.status!=='pending':o.status!=='paid')fail('entitlement_required');
    const candidate=await loadCandidate(c,id);if(candidate?.state!=='reserved')fail('candidate_unavailable');
    await c.execute('UPDATE '+candidateTable+' SET state=?,result_json=?,updated_at=? WHERE order_id=?',['complete',JSON.stringify(value),Date.now(),id]);
    return {state:'complete'};
   });
  },
  async readCandidate(actor,id){
   if(product.sku!=='AUTO-CHECK'||config.aiCandidateApproved!==true)fail('ai_not_configured');
   const owner=principal(actor);
   return tx(pool,async c=>{const o=await load(c,id,config,owner,true);if(o.status!=='paid')fail('entitlement_required');const candidate=await loadCandidate(c,id);if(candidate?.state!=='complete'||!candidate.result_json)fail('candidate_unavailable');return candidateResult(JSON.parse(candidate.result_json),o.language);});
  },
  // Separate operator sandbox review; never falls back to MOCK or implies real inference.
  async candidateReview(actor,id){
   if(config.mode==='live'||product.sku!=='AUTO-CHECK'||config.aiCandidateApproved!==true||config.aiCandidateDeliveryApproved!==true)fail('ai_not_configured');
   const owner=principal(actor);
   return tx(pool,async c=>{
    const o=await load(c,id,config,owner,true);if(o.status!=='paid')fail('entitlement_required');
    const candidate=await loadCandidate(c,id);if(candidate?.state!=='complete'||!candidate.result_json)fail('candidate_unavailable');
    const value=candidateResult(JSON.parse(candidate.result_json),o.language);
    return {schema:'autodanini.autocheck.candidate-review.v1',mode:'AI_CANDIDATE',orderId:o.id,provenance:{sandbox:true,source:'provider_reported_not_verified',commercialDelivery:false},report:o.report,candidate:value};
   });
  },
  async downloadCandidate(actor,id,assets){
   if(config.mode==='live'||product.sku!=='AUTO-CHECK'||config.aiCandidateApproved!==true||config.aiCandidateDeliveryApproved!==true)fail('ai_not_configured');
   const owner=principal(actor);
   // Lock the order through PDF rendering: a previously committed refund denies
   // access, and concurrent refund/render is serialized at the same row.
   return tx(pool,async c=>{
    const o=await load(c,id,config,owner,true);if(o.status!=='paid')fail('entitlement_required');
    const candidate=await loadCandidate(c,id);if(candidate?.state!=='complete'||!candidate.result_json)fail('candidate_unavailable');
    const value=candidateResult(JSON.parse(candidate.result_json),o.language);
    const {privateCandidatePdf}=await import('./autocheck-private-pdf.mjs');
    return privateCandidatePdf(actor,{mode:'MOCK',orderId:o.id,ownerId:o.ownerId,status:'paid',report:o.report},assets,value);
   });
  },
  async create(actor,prepared){
   const owner=principal(actor);if(prepared?.ownerId!==owner)fail('not_found');
   if(staticPackage(product.sku)){validateStarterPackPrepared(actor,prepared,product.sku);await readStarterPackZip(config.privateZipPath,product.sku);}
   else if(product.sku==='RFQ-10')validateRfqCreditPrepared(actor,prepared);
   else if(prepared.mode!==(config.mode==='live'?'LIVE_DOSSIER':'MOCK')||prepared.status!=='prepared'||!isId(prepared.id)||!['sr','de'].includes(prepared.language)||prepared.report?.mode!==prepared.mode||prepared.report.schema!==(config.mode==='live'?'autodanini.autocheck.dossier.v1':'autodanini.autocheck.mock.v1')||prepared.report.language!==prepared.language||!Array.isArray(prepared.report.documentation)||prepared.report.documentation.length!==4||!Array.isArray(prepared.report.questions))fail('fixture_only');
   const json=JSON.stringify(prepared.report);if(!json||Buffer.byteLength(json)>120000)fail('invalid_report');
   const id=randomUUID(),now=Date.now(),reportHash=hash(Buffer.from(json,'utf8'));
   // One order per owner + prepared draft, including concurrent button retries.
   await pool.execute('INSERT INTO '+orderTable+'(id,owner_user_id,draft_id,report_hash,language,sku,account_id,price_id,amount_cents,currency,state,report_json,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE id=id',[id,owner,prepared.id,reportHash,prepared.language,product.sku,config.account,config.priceId,product.amount,'eur','pending',json,now,now]);
   const [rows]=await pool.execute(select+' WHERE owner_user_id=? AND draft_id=?',[owner,prepared.id]);
   if(!rows.length||rows[0].report_hash!==reportHash)fail('draft_conflict');
   return publicStatus(parse(rows[0],config));
  },
  // Reserve exactly once before external checkout creation; age >23h
  // requires manual provider reconciliation instead of reusing expired
  // Stripe idempotency guarantees. Only server routes call this method.
  async reserveCheckout(actor,id){
   const owner=principal(actor);
   return tx(pool,async c=>{const o=await load(c,id,config,owner,true);
    if(o.status!=='pending')fail('checkout_unavailable');
    if(config.mode==='live'&&product.sku==='AUTO-CHECK'){
     const candidate=await loadCandidate(c,id);
     if(candidate?.state!=='complete'||!candidate.result_json)fail('candidate_unavailable');
     candidateResult(JSON.parse(candidate.result_json),o.language);
    }
    if(o.sessionId)return o;
    const now=Date.now();
    if(o.checkoutStartedAt!==null&&(!Number.isSafeInteger(o.checkoutStartedAt)||now-o.checkoutStartedAt>=23*3600000||o.checkoutStartedAt>now))fail('checkout_reconciliation_required');
    if(o.checkoutStartedAt===null)await c.execute('UPDATE '+orderTable+' SET checkout_started_at=?,updated_at=? WHERE id=? AND owner_user_id=?',[now,now,id,owner]);
    return {...o,checkoutStartedAt:o.checkoutStartedAt??now};
   });
  },
  async findOrderByCharge(chargeId){
   if(!key(chargeId,'ch_'))fail('event_mismatch');
   const [rows]=await pool.execute('SELECT id FROM '+orderTable+' WHERE charge_id=? AND sku=?'+(config.qaActorId?' AND owner_user_id=?':''),config.qaActorId?[chargeId,product.sku,config.qaActorId]:[chargeId,product.sku]);
   return rows[0]?.id??null;
  },
  async bindCheckout(actor,id,sessionId){
   const owner=principal(actor);if(!key(sessionId,config.mode==='live'?'cs_live_':'cs_test_'))fail('invalid_session');
   return tx(pool,async c=>{const o=await load(c,id,config,owner,true);
    if(o.sessionId===sessionId)return {...publicStatus(o),sessionId:o.sessionId};
    if(o.sessionId||o.status!=='pending')fail('session_already_bound');
    await c.execute('UPDATE '+orderTable+' SET session_id=?,updated_at=? WHERE id=? AND owner_user_id=?',[sessionId,Date.now(),id,owner]);return {...publicStatus(await load(c,id,config,owner)),sessionId};
   });
  },
  // Private recovery from a different browser/session. Never return listing
  // content or provider IDs, and do not accept caller-supplied identity/SKU.
  async listRecent(actor){
   const owner=principal(actor);
   const [rows]=await pool.execute('SELECT id,language,state,created_at FROM '+orderTable+' WHERE owner_user_id=? AND sku=? AND account_id=? AND price_id=? AND amount_cents=? AND currency=? ORDER BY created_at DESC,id DESC LIMIT 20',[owner,product.sku,config.account,config.priceId,product.amount,'eur']);
   return rows.map(r=>({id:r.id,language:r.language,status:r.state,createdAt:Number(r.created_at)}));
  },
  async read(actor,id){return publicStatus(await load(pool,id,config,principal(actor)));},
  async result(actor,id){const o=await load(pool,id,config,principal(actor));if(o.status!=='paid')fail('entitlement_required');return o.report;},
  async download(actor,id,assets){
   const owner=principal(actor);
   return tx(pool,async c=>{const o=await load(c,id,config,owner,true);
    if(o.status!=='paid')fail('entitlement_required');
    if(product.sku==='RFQ-10')fail('entitlement_required'); // credit packs have no PDF artifact
    if(staticPackage(product.sku)){
     const pkg=staticPackage(product.sku);
     if(o.report?.packageSha!==pkg.sha||o.report?.packageBytes!==pkg.bytes||o.report?.mode!=='STATIC_PACKAGE')fail('package_unavailable');
     return {body:await readStarterPackZip(config.privateZipPath,product.sku),contentType:'application/zip',cacheControl:'private, no-store',disposition:'attachment; filename="'+pkg.filename+'"'};
    }
    if(config.mode==='live'){
     const candidate=await loadCandidate(c,id);if(candidate?.state!=='complete'||!candidate.result_json)fail('candidate_unavailable');
     const {privateCommercialPdf}=await import('./autocheck-private-pdf.mjs');
     return privateCommercialPdf(actor,{mode:'LIVE_DOSSIER',orderId:o.id,ownerId:o.ownerId,status:'paid',report:o.report},assets,candidateResult(JSON.parse(candidate.result_json),o.language));
    }
    const {privateMockPdf}=await import('./autocheck-private-pdf.mjs');
    return privateMockPdf(actor,{mode:'MOCK',orderId:o.id,ownerId:o.ownerId,status:'paid',report:o.report},assets);
   });
  },
  async verifyPay(id,client,input){
   // The mail receipt has its own durable state. Do not hold the order lock over email.
   if(config.mode==='live'){
    if(!confirmation)fail('contract_confirmation_required');
    const current=await load(pool,id,config);if(current.status==='revoked')fail('revoked');
    if(current.status==='payment_failed')return {status:'payment_failed',duplicate:true};
    const expectedContractHash=config.manualCapture===true?await confirmation.prepare(current):undefined;
    const verified=await verifySandboxCheckout({stripe:client,config,order:current,rawBody:input?.rawBody,signature:input?.signature,expectedContractHash,allowCapture:config.manualCapture===true});
    if(verified.canceled)return tx(pool,async c=>{
     const o=await load(c,id,config,null,true);
     if(o.status==='payment_failed')return {status:'payment_failed',duplicate:true};
     if(o.status!=='pending'||o.intent||o.charge)fail('payment_identity_mismatch');
     await record(c,o,verified.eventId,'authorization_canceled',hash(input.rawBody));
     await c.execute('UPDATE '+orderTable+' SET state=?,updated_at=? WHERE id=?',['payment_failed',Date.now(),id]);
     return {status:'payment_failed',duplicate:false};
    });
    await confirmation.confirm(current,verified.contract);
   }
   return tx(pool,async c=>{
    const o=await load(c,id,config,null,true);if(o.status==='revoked')fail('revoked');
    const proof=await verifySandboxCheckout({stripe:client,config,order:o,rawBody:input?.rawBody,signature:input?.signature});
    if(o.intent&&o.intent!==proof.intent||o.charge&&o.charge!==proof.charge)fail('payment_identity_mismatch');
    if(!await record(c,o,proof.eventId,'payment',hash(input.rawBody)))return {status:o.status,duplicate:true};
    if(o.status!=='paid'){
     if(product.sku==='RFQ-10'){
      const credit=await creditLedger.applyStripeRfqCredit(c,o,proof.charge);
      if(!credit.applied)fail('payment_identity_mismatch');
     }
     await c.execute('UPDATE '+orderTable+' SET state=?,intent_id=?,charge_id=?,delivery_count=1,updated_at=? WHERE id=?',['paid',proof.intent,proof.charge,Date.now(),o.id]);
    }
    return {status:'paid',duplicate:false};
   });
  },
  async verifyRefund(id,client,input){
   const result=await tx(pool,async c=>{
    const o=await load(c,id,config,null,true);if(!o.intent||!o.charge||!['paid','revoked'].includes(o.status))fail('entitlement_required');
    const proof=await verifyRefundProof(client,config,o,input);
    if(!await record(c,o,proof.id,'refund',hash(input.rawBody)))return {status:o.status,duplicate:true};
    if(o.status!=='revoked'){
     if(product.sku==='RFQ-10'){
      const credit=await creditLedger.applyStripeRfqCredit(c,o,o.charge,true);
      if(!credit.applied)fail('payment_identity_mismatch');
     }
     await c.execute('UPDATE '+orderTable+' SET state=?,updated_at=? WHERE id=?',['revoked',Date.now(),o.id]);
    }
    return {status:'revoked',duplicate:false};
   });
   if(config.mode==='live'){
    if(!confirmation?.settlement)fail('settlement_unverified');
    const o=await load(pool,id,config,null);const outcome=await confirmation.settlement.refunds(client,config,o,o.charge,o.intent,o.amount);
    if(outcome.pending)fail('settlement_unverified');
   }
   return result;
  }
 };
}
