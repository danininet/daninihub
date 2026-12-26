import test from 'node:test';
import assert from 'node:assert/strict';
import ledger from '../../hostinger-sandbox-credit-ledger.cjs';
const a={authenticated:true,userId:'11111111-1111-4111-8111-111111111111'},b={authenticated:true,userId:'22222222-2222-4222-8222-222222222222'};
function mockPool(){
 const accounts=new Map(),events=new Map();let snapshot;const quotas=new Map();
 async function execute(sql,p){
  if(sql.startsWith('INSERT INTO danini_sandbox_credit_accounts')){if(!accounts.has(p[0]))accounts.set(p[0],0);return [{affectedRows:1}]}
  if(sql.startsWith('SELECT COALESCE'))return [[{balance:accounts.get(p[0])??0,refund_review_required:Number([...events.values()].some(e=>e.user_id===p[1]&&e.event_type==='refund_full'))}]];
  if(sql.startsWith('SELECT balance'))return [accounts.has(p[0])?[{balance:accounts.get(p[0])}]:[]];
  if(sql.startsWith('INSERT IGNORE INTO danini_sandbox_credit_events')){if(events.has(p[0]))return [{affectedRows:0}];events.set(p[0],{user_id:p[1],event_type:p[2],units:p[3],reference_id:p[4]});return [{affectedRows:1}]}
  if(sql.startsWith('SELECT event_key'))return [[...events.values()].filter(e=>e.user_id===p[0]&&e.event_type==='refund_full')];
  if(sql.startsWith('SELECT user_id'))return [events.has(p[0])?[events.get(p[0])]:[]];
  if(sql.startsWith('INSERT IGNORE INTO danini_ai_daily_quota')){if(!quotas.has(p[0]))quotas.set(p[0],0);return [{affectedRows:1}]}
  if(sql.startsWith('UPDATE danini_ai_daily_quota')){const financial=sql.includes('used=used+?');const [key,limit]=financial?[p[1],p[2]]:p;const n=quotas.get(key);if(financial?n>limit:n>=limit)return [{affectedRows:0}];quotas.set(key,n+(financial?p[0]:1));return [{affectedRows:1}]}
  if(sql.startsWith('UPDATE')){accounts.set(p[1],p[0]);return [{affectedRows:1}]}
  throw Error('unexpected SQL');
 }
 return {execute,async getConnection(){return {execute,async beginTransaction(){snapshot=[new Map(accounts),new Map(events),new Map(quotas)]},async commit(){},async rollback(){accounts.clear();events.clear();quotas.clear();for(const [k,v] of snapshot[2])quotas.set(k,v);for(const [k,v] of snapshot[0])accounts.set(k,v);for(const [k,v] of snapshot[1])events.set(k,v)},release(){}}}};
}
test('ledger is disabled by default; no anonymous account',async()=>{const p=mockPool();await assert.rejects(ledger.sandboxLedger(p).grantFixture(a,'fixture',3),/disabled/);await assert.rejects(ledger.sandboxLedger(p,{enabled:true}).balance({authenticated:false}),/identity/)});
test('grant, replay, cross-account conflict, debit, insufficient balance rollback',async()=>{const l=ledger.sandboxLedger(mockPool(),{enabled:true});assert.equal((await l.grantFixture(a,'fixture',5)).balance,5);assert.equal((await l.grantFixture(a,'fixture',5)).duplicate,true);await assert.rejects(l.grantFixture(b,'fixture',5),/conflict/);assert.equal(await l.balance(b),0);assert.equal((await l.reserve(a,'job',3)).balance,2);assert.equal((await l.reserve(a,'job',3)).duplicate,true);await assert.rejects(l.reserve(a,'job',1),/conflict/);await assert.rejects(l.reserve(a,'next',3),/insufficient/);assert.equal(await l.balance(a),2);assert.equal((await l.reserve(a,'next',2)).balance,0);await assert.rejects(l.reserve(a,'invalid',-1),/invalid/)});

import provider from '../../hostinger-ai-provider.cjs';
test('sandbox credit AI reserves credit and budget before mocked inference; replay cannot invoke provider',async()=>{
 const pool=mockPool(),l=ledger.sandboxLedger(pool,{enabled:true});
 await l.grantFixture(a,'grant',5);
 let calls=0;
 const options={pool,enabled:true,actor:a,reference:'job1',units:2,financial:{daily:50,monthly:100,costs:{[provider.TEXT]:30}},token:'fixture',fetcher:async()=>{calls++;assert.equal(await l.balance(a),3);return Response.json({success:true,result:{response:'ok'}})}};
 const input={messages:[{role:'system',content:'fixture'},{role:'user',content:'fixture'}],max_tokens:50};
 assert.deepEqual(await ledger.createSandboxCreditAI(options).run(provider.TEXT,input),{response:'ok'});
 await assert.rejects(ledger.createSandboxCreditAI(options).run(provider.TEXT,input),/exhausted/);
 await assert.rejects(ledger.createSandboxCreditAI({...options,reference:'job2'}).run(provider.TEXT,input),/exhausted/);
 assert.equal(await l.balance(a),3);assert.equal(calls,1);
 await assert.rejects(ledger.createSandboxCreditAI({...options,reference:'job3',units:4}).run(provider.TEXT,input),/insufficient/);
 assert.equal(await l.balance(a),3);assert.equal(calls,1);
});
test('failed financial reservation rolls back credit event and allows retry after budget configured',async()=>{
 const pool=mockPool(),l=ledger.sandboxLedger(pool,{enabled:true});
 await l.grantFixture(a,'fixture2',2);
 await assert.rejects(l.reserveInference(a,'attempt',1,provider.TEXT,{}),/exhausted/);
 assert.equal(await l.balance(a),2);
 assert.equal((await l.reserveInference(a,'attempt',1,provider.TEXT,{daily:50,monthly:100,costs:{[provider.TEXT]:20}})).applied,true);
 assert.equal(await l.balance(a),1);
});

test('full refund freezes future spending even after credits were consumed; replay is harmless',async()=>{const l=ledger.sandboxLedger(mockPool(),{enabled:true});await l.grantFixture(a,'refund-fixture',5);await l.reserve(a,'used',4);const r=await l.revokeRefund(a,'capture-refund',5,async()=>true);assert.equal(r.balance,0);assert.equal((await l.revokeRefund(a,'capture-refund',5,async()=>true)).duplicate,true);await l.grantFixture(a,'later-fixture',3);await assert.rejects(l.reserve(a,'after-refund',1),/review_required/);assert.equal(await l.balance(a),3);});

const sampleRfq={language:'sr',service:'CNC kućište MP-042',quantity:'120',unit:'8.40',extra:'32',destination:'Dortmund',requestedDate:'22.01.2027'};
const runRfq=async(pool,actor,input,enabled=true)=>(await import('../../core/rfq-sandbox-product.mjs')).runSandboxRfqProduct({pool,actor,input,enabled});
test('RFQ product consumes exactly one credit and delivers existing personalized German draft',async()=>{
 const pool=mockPool(),l=ledger.sandboxLedger(pool,{enabled:true});await l.grantFixture(a,'rfq-pack',10);
 const first=await runRfq(pool,a,sampleRfq);assert.equal(first.balance,9);assert.equal(first.productId,'RFQ-10');assert.equal(first.aiUsed,false);assert.equal(first.sandbox,true);assert.match(first.draft.text,/Dortmund/);assert.match(first.draft.text,/22\.01\.2027/);assert.match(first.draft.total,/1\.040,00/);
 const repeat=await runRfq(pool,a,sampleRfq);assert.equal(repeat.balance,9);assert.equal(repeat.duplicate,true);assert.deepEqual(repeat.draft,first.draft);
 const changed=await runRfq(pool,a,{...sampleRfq,quantity:'121'});assert.equal(changed.balance,8);
});
test('RFQ product rejects anonymous, invalid or unfunded access before delivery',async()=>{
 const pool=mockPool(),l=ledger.sandboxLedger(pool,{enabled:true});await l.grantFixture(a,'rfq-pack',10);
 await assert.rejects(runRfq(pool,a,sampleRfq,false),/disabled/);await assert.rejects(runRfq(pool,{authenticated:false},sampleRfq),/identity|login/);
 await assert.rejects(runRfq(pool,b,sampleRfq),/insufficient/);await assert.rejects(runRfq(pool,a,{...sampleRfq,userId:b.userId}),/invalid_rfq/);assert.equal(await l.balance(a),10);
});
test('RFQ re-export of an earlier result is denied after verified refund hold',async()=>{
 const pool=mockPool(),l=ledger.sandboxLedger(pool,{enabled:true});await l.grantFixture(a,'rfq-pack',10);await runRfq(pool,a,sampleRfq);await l.revokeRefund(a,'rfq-refund',10,async()=>true);
 await assert.rejects(runRfq(pool,a,sampleRfq),/review_required/);assert.equal(await l.balance(a),0);
});

test('account summary distinguishes held credits from usable balance and is owner scoped',async()=>{const l=ledger.sandboxLedger(mockPool(),{enabled:true});assert.deepEqual(await l.accountStatus(a),{balance:0,refundReviewRequired:false});await l.grantFixture(a,'account-summary-a',5);await l.grantFixture(b,'account-summary-b',7);assert.deepEqual(await l.accountStatus(a),{balance:5,refundReviewRequired:false});await l.revokeRefund(a,'summary-refund',5,async()=>true);await l.grantFixture(a,'summary-second',2);assert.deepEqual(await l.accountStatus(a),{balance:2,refundReviewRequired:true});assert.deepEqual(await l.accountStatus(b),{balance:7,refundReviewRequired:false});await assert.rejects(l.accountStatus({authenticated:false}),/identity/);});
