import { createHash } from 'node:crypto';
import ledger from '../hostinger-sandbox-credit-ledger.cjs';
import { normalizeRfq } from '../src/academy/rfq.mjs';
import { offerDraft } from '../src/lib/offer-draft.mjs';

// Private sandbox execution of the existing RFQ-10 product. No route, payment,
// price, external communication or model call. The caller must supply the
// already-verified Academy actor and the isolated sandbox connection pool.
export async function runSandboxRfqProduct({pool,actor,input,enabled=false,mode='sandbox'}={}){
 if(enabled!==true||!['sandbox','live'].includes(mode))throw Error('sandbox_rfq_disabled');
 const l=ledger.sandboxLedger(pool,{enabled:true});
 const balance=await l.balance(actor);
 const normalized=normalizeRfq(input);
 const {language: _language,...fields}=normalized;
 const draft=offerDraft(fields.service,fields.quantity,fields.unit,fields.extra,{destination:fields.destination,requestedDate:fields.requestedDate});
 // The complete normalized request is immutable for credit purposes. Same
 // text and data in another UI language, or repeated export, are not new work.
 const reference='RFQ-'+createHash('sha256').update(JSON.stringify(fields)).digest('hex');
 if(draft.kind==='clarification')return {productId:'RFQ-10',sandbox:mode==='sandbox',aiUsed:false,freeClarification:true,balance,draft};
 const receipt=await l.reserve(actor,reference,1);
 return {productId:'RFQ-10',sandbox:mode==='sandbox',aiUsed:false,reference,balance:receipt.balance,duplicate:receipt.duplicate,draft};
}

// A real package identity generated from the authenticated account and one
// immutable purchase attempt. Repeated attempts must reuse the same draft ID.
export function rfqCreditPrepared(actor,language,draftId){
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
 const fail=code=>{throw Object.assign(Error(code),{code});};
 if(actor?.authenticated!==true||typeof actor.userId!=='string'||!uuid.test(actor.userId))fail('verified_identity_required');
 if(!['sr','de'].includes(language)||typeof draftId!=='string'||!uuid.test(draftId))fail('invalid_input');
 return {ownerId:actor.userId,id:draftId.toLowerCase(),language,mode:'RFQ_CREDIT',status:'prepared',report:{schema:'danini.rfq.credit-pack.v1',mode:'RFQ_CREDIT',units:10}};
}
export function validateRfqCreditPrepared(actor,prepared){
 const expected=rfqCreditPrepared(actor,prepared?.language,prepared?.id);
 if(prepared?.id!==expected.id||prepared?.status!==expected.status||prepared?.mode!==expected.mode||JSON.stringify(prepared.report)!==JSON.stringify(expected.report))throw Object.assign(Error('invalid_input'),{code:'invalid_input'});
}
