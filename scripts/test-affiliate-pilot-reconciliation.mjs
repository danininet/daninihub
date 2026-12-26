// Executable offline proof; output contains anonymous synthetic data only.
import {reconcileAffiliateTestEvents} from '../core/affiliate-pilot-reconciliation.mjs';
const p={mode:'SYNTHETIC_TEST_ONLY',partnerId:'TEST-PARTNER-01',campaignId:'TEST-CAMPAIGN-01',productId:'AUTO-CHECK',locale:'de',rateBps:1000};
const event=(orderId,eventId,kind,extra={})=>({...Object.fromEntries(['mode','partnerId','campaignId','productId'].map(k=>[k,p[k]])),orderId,eventId,kind,...extra});
const sale=(id)=>[event(id,id+'-REF','referral'),event(id,id+'-PAY','paid',{currency:'EUR',netCents:2900}),event(id,id+'-DEL','delivered')];
const first=sale('TEST-ORDER-1'),second=sale('TEST-ORDER-2'),third=sale('TEST-ORDER-3');
const events=[...first,first[1],...second,event('TEST-ORDER-2','TEST-REFUND-2','refund',{currency:'EUR',refundedNetCents:2900}),...third,event('TEST-ORDER-3','TEST-REFUND-3','refund',{currency:'EUR',refundedNetCents:500}),event('TEST-ORDER-3','TEST-PAYOUT-3','payout_observed',{currency:'EUR',observedCents:290})];
process.stdout.write(JSON.stringify(reconcileAffiliateTestEvents(p,events),null,2)+'\n');
