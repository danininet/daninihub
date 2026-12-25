import test from 'node:test';
import assert from 'node:assert/strict';
const evaluate=async (...args)=>(await import('../../core/affiliate-settlement.mjs')).evaluateSandboxAffiliate(...args);
const policy={enabled:true,partnerId:'PILOT-PARTNER',productId:'RFQ-10',rateBps:1000,approved:true};
const order={orderId:'ORDER-FICTITIOUS-1',partnerId:'PILOT-PARTNER',productId:'RFQ-10',currency:'EUR',netCents:1900,paymentVerified:true,delivered:true,refund:'none'};
test('approved pilot computes pending amount only after verified paid and delivered, stable order key',async()=>{
 const result=await evaluate(policy,order);assert.equal(result.status,'pending_review');assert.equal(result.commissionCents,190);assert.deepEqual(result,await evaluate(policy,order));assert.equal(result.payoutEnabled,false);
});
test('missing approval, unmatched attribution, unverified payment and undelivered order cannot accrue commission',async()=>{
 for(const c of [{...policy,approved:false},{...policy,enabled:false},{...policy,partnerId:'OTHER'}])assert.equal((await evaluate(c,order)).commissionCents,0);
 for(const o of [{...order,paymentVerified:false},{...order,delivered:false},{...order,productId:'OTHER'}])assert.equal((await evaluate(policy,o)).commissionCents,0);
});
test('refund supersedes accrual, partial/refund uncertainty holds and never triggers payout',async()=>{
 const full=await evaluate(policy,{...order,refund:'full'});assert.equal(full.status,'reversed');assert.equal(full.commissionCents,0);assert.equal(full.key,(await evaluate(policy,order)).key);
 for(const refund of ['partial','disputed','unknown'])assert.equal((await evaluate(policy,{...order,refund})).status,'hold');
});
test('invalid cents, currency and rate fail closed',async()=>{
 for(const p of [{...policy,rateBps:10001},{...policy,rateBps:1.5}])assert.equal((await evaluate(p,order)).commissionCents,0);
 for(const o of [{...order,netCents:NaN},{...order,netCents:-1},{...order,currency:'USD'}])assert.equal((await evaluate(policy,o)).commissionCents,0);
});
