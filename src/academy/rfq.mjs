// Private RFQ dossiers reuse the verified Academy actor, never a body-supplied owner.
// Hostinger-only pilot. No mail, model calls, payments or automatic sending.
import {offerDraft} from '../lib/offer-draft.mjs';
export const MAX_RFQ_CASES=10;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function fail(status,code){throw Object.assign(new Error(code),{status});}
function owner(actor){
 if(actor?.authenticated!==true||typeof actor.userId!=='string'||!UUID.test(actor.userId))fail(401,'login_required');
 return actor.userId;
}
function caseId(id){if(typeof id!=='string'||!UUID.test(id))fail(400,'invalid_case_id');return id.toLowerCase();}
const limits=Object.freeze({service:500,quantity:12,unit:12,extra:12,destination:120,requestedDate:80});
export function normalizeRfq(input){
 if(!input||typeof input!=='object'||Array.isArray(input)||!['de','sr'].includes(input.language))fail(400,'invalid_rfq');
 const keys=Object.keys(input);
 if(keys.some(k=>!['language',...Object.keys(limits)].includes(k)))fail(400,'invalid_rfq');
 const fields={};
 for(const [key,limit] of Object.entries(limits)){
  const value=input[key];
  if(typeof value!=='string'||value.length>limit||/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(value))fail(400,'invalid_rfq');
  fields[key]=value.trim();
 }
 const draft=offerDraft(fields.service,fields.quantity,fields.unit,fields.extra,{destination:fields.destination,requestedDate:fields.requestedDate});
 if(!draft)fail(400,'invalid_rfq');
 return {language:input.language,...fields};
}
function unpack(row){return {id:row.id,updatedAt:Number(row.updated_at),fields:normalizeRfq(JSON.parse(row.content_json))};}
export async function listRfq(db,actor){
 const user=owner(actor);
 const rows=await db.prepare('SELECT id,content_json,updated_at FROM academy_rfq_cases WHERE owner_user_id=? ORDER BY updated_at DESC LIMIT 10').bind(user).all();
 return (rows.results||[]).map(unpack);
}
export async function saveRfq(db,actor,id,input){
 const user=owner(actor),key=caseId(id),fields=normalizeRfq(input),now=Date.now();
 // Hostinger adapter executes this operation in one transaction with the owner locked.
 const r=await db.prepare('INSERT INTO academy_rfq_cases (id,owner_user_id,content_json,updated_at) VALUES (?,?,?,?)').bind(key,user,JSON.stringify(fields),now,MAX_RFQ_CASES).run();
 if(r.meta?.changes!==1)fail(409,'rfq_limit_or_conflict');
 return {id:key,updatedAt:now,fields};
}
export async function deleteRfq(db,actor,id){
 const user=owner(actor),key=caseId(id);
 const r=await db.prepare('DELETE FROM academy_rfq_cases WHERE id=? AND owner_user_id=?').bind(key,user).run();
 return r.meta?.changes===1;
}

// Private sandbox execution of the existing RFQ-10 product. No route, payment,
// price, external communication or model call. The caller must supply the
// already-verified Academy actor and the isolated sandbox connection pool.
export async function runSandboxRfqProduct({pool,actor,input,enabled=false}={}){
 if(enabled!==true)fail(403,'sandbox_rfq_disabled');
 owner(actor);
 const normalized=normalizeRfq(input);
 const {language: _language,...fields}=normalized;
 const draft=offerDraft(fields.service,fields.quantity,fields.unit,fields.extra,{destination:fields.destination,requestedDate:fields.requestedDate});
 const {createHash}=await import('node:crypto');
 const {default:ledger}=await import('../../hostinger-sandbox-credit-ledger.cjs');
 const l=ledger.sandboxLedger(pool,{enabled:true});
 // The complete normalized request is immutable for credit purposes. Same
 // text and data in another UI language, or repeated export, are not new work.
 const reference='RFQ-'+createHash('sha256').update(JSON.stringify(fields)).digest('hex');
 if(draft.kind==='clarification')return {productId:'RFQ-10',sandbox:true,aiUsed:false,freeClarification:true,balance:await l.balance(actor),draft};
 const receipt=await l.reserve(actor,reference,1);
 return {productId:'RFQ-10',sandbox:true,aiUsed:false,reference,balance:receipt.balance,duplicate:receipt.duplicate,draft};
}
