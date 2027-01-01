import test from 'node:test';
import assert from 'node:assert/strict';
import {pollReturnedOrder,returnedCheckoutOrder} from '../../src/lib/autocheck-sandbox-client.mjs';
const id='12345678-1234-4123-8123-123456789abc';
test('only exact returned order triggers read-only confirmation polling',()=>{
 assert.equal(returnedCheckoutOrder('?checkout=returned&starter_pack_order='+id,'starter_pack_order'),id);
 assert.equal(returnedCheckoutOrder('?checkout=cancelled&starter_pack_order='+id,'starter_pack_order'),null);
 assert.equal(returnedCheckoutOrder('?checkout=returned&starter_pack_order=bad','starter_pack_order'),null);
 assert.equal(returnedCheckoutOrder('?checkout=returned&starter_pack_order='+id+'&starter_pack_order='+id,'starter_pack_order'),null);
});
test('polling stops at first server-confirmed terminal state',async()=>{
 let reads=0;const result=await pollReturnedOrder(async()=>++reads===3?'paid':'pending',async()=>{});
 assert.equal(result,'paid');assert.equal(reads,3);
});
test('pending confirmation is bounded; failure and revocation stop immediately',async()=>{
 let reads=0;assert.equal(await pollReturnedOrder(async()=>{reads++;return 'pending'},async()=>{}),'pending');assert.equal(reads,6);
 assert.equal(await pollReturnedOrder(async()=> 'payment_failed',async()=>{}),'payment_failed');
 assert.equal(await pollReturnedOrder(async()=> 'revoked',async()=>{}),'revoked');
});
test('read error is not treated as paid or retried automatically',async()=>{
 let reads=0;await assert.rejects(pollReturnedOrder(async()=>{reads++;throw Error('401')},async()=>{}),/401/);assert.equal(reads,1);
});
