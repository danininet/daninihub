import { createHash } from 'node:crypto';
import ledger from '../hostinger-sandbox-credit-ledger.cjs';
import { normalizeRfq } from '../src/academy/rfq.mjs';
import { offerDraft } from '../src/lib/offer-draft.mjs';

// Private sandbox execution of the existing RFQ-10 product. No route, payment,
// price, external communication or model call. The caller must supply the
// already-verified Academy actor and the isolated sandbox connection pool.
export async function runSandboxRfqProduct({pool,actor,input,enabled=false}={}){
 if(enabled!==true)throw Error('sandbox_rfq_disabled');
 const l=ledger.sandboxLedger(pool,{enabled:true});
 const balance=await l.balance(actor);
 const normalized=normalizeRfq(input);
 const {language: _language,...fields}=normalized;
 const draft=offerDraft(fields.service,fields.quantity,fields.unit,fields.extra,{destination:fields.destination,requestedDate:fields.requestedDate});
 // The complete normalized request is immutable for credit purposes. Same
 // text and data in another UI language, or repeated export, are not new work.
 const reference='RFQ-'+createHash('sha256').update(JSON.stringify(fields)).digest('hex');
 if(draft.kind==='clarification')return {productId:'RFQ-10',sandbox:true,aiUsed:false,freeClarification:true,balance,draft};
 const receipt=await l.reserve(actor,reference,1);
 return {productId:'RFQ-10',sandbox:true,aiUsed:false,reference,balance:receipt.balance,duplicate:receipt.duplicate,draft};
}
