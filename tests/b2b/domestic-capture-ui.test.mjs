import test from 'node:test';
import assert from 'node:assert/strict';
import {orderState} from '../../src/lib/autocheck-sandbox-client.mjs';
import {rfqCreditOrderState} from '../../src/lib/rfq-credit-sandbox-client.mjs';
const id='12345678-1234-4123-8123-123456789abc';
test('canceled authorization is neither paid nor a refundable paid order',()=>{
 const a=orderState({id,status:'payment_failed',amount:2900,currency:'eur'});assert.equal(a.checkout,false);assert.equal(a.download,false);assert.equal(a.status,'payment_failed');
 const r=rfqCreditOrderState({id,status:'payment_failed',mode:'live',sku:'RFQ-10',currency:'eur',amount:1990},'live');assert.equal(r.checkout,false);assert.equal(r.status,'payment_failed');
});
