// Private deterministic pilot calculation only. No public registration, tracking
// cookie, payment call, partner payout or live commission. A future adapter must
// read server-verified payment/delivery and approved partner terms, and upsert
// exactly one order-key in the existing authenticated financial evidence store.
import {createHash} from 'node:crypto';
const id=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(value);
const invalid=()=>({status:'ineligible',key:null,commissionCents:0,payoutEnabled:false,sandbox:true});
export function evaluateSandboxAffiliate(policy,order){
 if(policy?.enabled!==true||policy.approved!==true||!id(policy.partnerId)||!id(policy.productId)||!Number.isSafeInteger(policy.rateBps)||policy.rateBps<=0||policy.rateBps>10000||!id(order?.orderId)||order.partnerId!==policy.partnerId||order.productId!==policy.productId||order.currency!=='EUR'||!Number.isSafeInteger(order.netCents)||order.netCents<=0||order.netCents>100000000)return invalid();
 const key=createHash('sha256').update('affiliate-order-v1:'+order.orderId).digest('hex');
 const result=(status,commissionCents=0)=>({status,key,commissionCents,payoutEnabled:false,sandbox:true});
 if(order.refund==='full')return result('reversed');
 if(order.refund!=='none')return result('hold');
 if(order.paymentVerified!==true||order.delivered!==true)return result('hold');
 return result('pending_review',Math.floor(order.netCents*policy.rateBps/10000));
}
