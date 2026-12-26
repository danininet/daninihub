// Offline test-only adapter around the existing #419 settlement calculator.
// This module cannot authorize a partner, publish a link, take money or pay commissions.
import {evaluateSandboxAffiliate} from './affiliate-settlement.mjs';
const products=Object.freeze({'AUTO-CHECK':{host:'autodanini.de',path:l=>`/${l}/#pakete`},'RFQ-10':{host:'daninihub.com',path:l=>`/${l}/business/#offer-draft`},'ACADEMY-STARTER':{host:'daninihub.com',path:l=>`/${l}/akademija/starter-pack/`}});
const testId=(v,max=32)=>typeof v==='string'&&v.length<=max&&/^TEST-[A-Z0-9][A-Z0-9_-]*$/.test(v);
const money=v=>Number.isSafeInteger(v)&&v>0&&v<=100000000;
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
function fail(code){throw Object.assign(new Error(code),{code});}
const mode='SYNTHETIC_TEST_ONLY';
export function prepareAffiliateTestReferral(input){
 if(!exact(input,['mode','partnerId','campaignId','productId','locale','rateBps'])||input.mode!==mode||!testId(input.partnerId)||!testId(input.campaignId)||!Object.hasOwn(products,input.productId)||!['de','sr'].includes(input.locale)||!Number.isSafeInteger(input.rateBps)||input.rateBps<1||input.rateBps>10000)fail('invalid_test_referral');
 const {partnerId,campaignId,productId,locale,rateBps}=input, target=products[productId];
 const url=new URL(`https://${target.host}${target.path(locale)}`);
 // The existing source supports standard UTM names. This is only an offline preview; never fetched.
 const utm={utm_source:partnerId.toLowerCase(),utm_medium:'affiliate_test',utm_campaign:campaignId.toLowerCase(),utm_content:productId.toLowerCase()+'-'+locale};Object.entries(utm).forEach(([k,v])=>url.searchParams.set(k,v));
 return {mode,partnerId,campaignId,productId,locale,rateBps,previewUrl:url.href,utm,publicTracking:false,payoutEnabled:false,approvedPartner:false,distribute:false};
}
const common=['mode','eventId','orderId','kind','partnerId','campaignId','productId'];
const extras={referral:[],paid:['currency','netCents'],delivered:[],refund:['currency','refundedNetCents'],payout_observed:['currency','observedCents']};
function normalizeEvent(e,p){
 if(!e||!Object.hasOwn(extras,e.kind)||!exact(e,[...common,...extras[e.kind]])||e.mode!==mode||!testId(e.eventId,64)||!testId(e.orderId,64)||e.partnerId!==p.partnerId||e.campaignId!==p.campaignId||e.productId!==p.productId)fail('invalid_test_event');
 if(['paid','refund','payout_observed'].includes(e.kind)&&e.currency!=='EUR')fail('invalid_test_currency');
 if(e.kind==='paid'&&!money(e.netCents)||e.kind==='refund'&&!money(e.refundedNetCents)||e.kind==='payout_observed'&&!money(e.observedCents))fail('invalid_test_amount');
 return Object.fromEntries([...common,...extras[e.kind]].map(k=>[k,e[k]]));
}
export function reconcileAffiliateTestEvents(input,events){
 const p=prepareAffiliateTestReferral(input);if(!Array.isArray(events)||events.length>1000)fail('invalid_test_events');
 const distinct=new Map(),orders=new Map();let duplicates=0;
 for(const raw of events){const e=normalizeEvent(raw,p),sig=JSON.stringify(e);if(distinct.has(e.eventId)){if(distinct.get(e.eventId)!==sig)fail('conflicting_event_replay');duplicates++;continue;}distinct.set(e.eventId,sig);
  const o=orders.get(e.orderId)||{orderId:e.orderId,referral:false,paid:null,delivered:false,refunded:0,payout:0,refundEvents:0};orders.set(e.orderId,o);
  switch(e.kind){case 'referral':o.referral=true;break;case 'paid':if(o.paid!==null&&o.paid!==e.netCents)fail('conflicting_payment');o.paid=e.netCents;break;case 'delivered':o.delivered=true;break;case 'refund':o.refunded=Math.max(o.refunded,e.refundedNetCents);o.refundEvents++;break;case 'payout_observed':o.payout+=e.observedCents;break;}
 }
 const policy={enabled:true,approved:true,partnerId:p.partnerId,productId:p.productId,rateBps:p.rateBps};
 const entries=[...orders.values()].sort((a,b)=>a.orderId.localeCompare(b.orderId)).map(o=>{
  const flags=[];if(o.refunded&&o.paid===null)flags.push('refund_without_payment');if(o.paid!==null&&o.refunded>o.paid)flags.push('refund_exceeds_payment');if(!o.referral)flags.push('attribution_missing');if(o.payout>0)flags.push('unapproved_test_payout_observed');
  const refund=o.refunded===0?'none':o.refunded===o.paid?'full':o.refunded<o.paid?'partial':'unknown';
  const evaluation=evaluateSandboxAffiliate({...policy,enabled:o.referral&&o.paid!==null&&o.refunded<=o.paid},{orderId:o.orderId,partnerId:p.partnerId,productId:p.productId,currency:'EUR',netCents:o.paid??0,paymentVerified:o.paid!==null,delivered:o.delivered,refund});
  if(o.payout&&o.payout!==evaluation.commissionCents)flags.push('observed_amount_differs_from_test_accrual');if(o.payout&&refund==='full')flags.push('observed_payout_for_fully_refunded_order');
  return {orderId:o.orderId,orderKey:evaluation.key,referralRecorded:o.referral,syntheticPaidNetCents:o.paid??0,syntheticDelivered:o.delivered,syntheticRefundNetCents:o.refunded,refund,settlementStatus:evaluation.status,syntheticPendingReviewCents:evaluation.commissionCents,allowedPayoutCents:0,syntheticObservedPayoutCents:o.payout,syntheticPayoutDiscrepancyCents:o.payout,reconciliation:flags.length?'REVIEW_REQUIRED':'NO_EXCEPTION',flags,payoutEnabled:false};
 });
 const total=key=>entries.reduce((n,e)=>n+e[key],0);
 return {mode,referral:p,distinctEventCount:distinct.size,duplicateEventCount:duplicates,orders:entries,totals:{syntheticPaidNetCents:total('syntheticPaidNetCents'),syntheticPendingReviewCents:total('syntheticPendingReviewCents'),syntheticRefundNetCents:total('syntheticRefundNetCents'),syntheticObservedPayoutCents:total('syntheticObservedPayoutCents'),allowedPayoutCents:0,syntheticPayoutDiscrepancyCents:total('syntheticPayoutDiscrepancyCents')},payoutEnabled:false,approvedPartner:false,realRevenueCents:0,actualPayoutCents:0,readyForLive:false};
}
