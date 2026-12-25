import { test } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import http from 'node:http';
import https from 'node:https';
import provider from '../../hostinger-ai-provider.cjs';
import { assess, choices } from '../../src/lib/tender-quick-audit.mjs';
import { coreTaskRegistry, createCoreTaskRunner } from '../../core/danini-core-tasks.mjs';

const business = {subject:'fixture-business',role:'fixture-business-role',permissions:['core:tender:assess']};
const auto = {subject:'fixture-auto',role:'fixture-intake-role',permissions:['core:autodanini:prepare']};
const ops = {subject:'fixture-ops',role:'fixture-ops-role',permissions:['core:staging:read']};
const task = (task_type, input) => ({task_id:'fixture-1',correlation_id:'fixture-2',task_type,input});
const tender = answers => task('business.tender.assess',{answers});
const caseInput = (locale,listing) => ({schema:'autodanini.case.v1',locale,service:'online',
  sector:'cars',listing,parts:null,campaign:{utm_source:'fixture'},referral:null});
const autoTask = (locale,listing) => task('autodanini.case.prepare',caseInput(locale,listing));
const health = () => task('operations.staging.configuration',{});
const yes = () => Array(5).fill('yes');
const run = createCoreTaskRunner();
const noAI = r => assert.deepEqual(r.usage,{model:null,ai_calls:0,input_tokens:0,output_tokens:0,
  reserved_ai_micro_eur:0,actual_ai_micro_eur:0});

test('four registry tools are fixed, documented, side-effect-free and not AI routes',()=>{
  assert.equal(coreTaskRegistry.length,4);
  for(const entry of coreTaskRegistry) {
    assert.equal(entry.mode,'CORE'); assert.equal(entry.side_effect,'none');
    assert.equal(entry.idempotency,'safe_replay_no_write');
    assert.ok(entry.implementation && entry.permission && entry.input_schema);
    assert.ok(Object.isFrozen(entry));
  }
  assert.ok(Object.isFrozen(coreTaskRegistry));
});
test('all 1024 tender combinations match original calculator through Core route',()=>{
  for(let n=0;n<1024;n++) {
    const answers=Array.from({length:5},(_,i)=>choices[(n>>(2*i))&3]);
    const r=run(tender(answers),business);
    assert.equal(r.status,'completed');
    assert.deepEqual(r.result,assess(answers));
    assert.equal(r.review_required,answers.includes('unknown')); noAI(r);
  }
});
test('healthy, disabled and unavailable configuration reuse existing health logic',()=>{
  const ready=createCoreTaskRunner({stagingEnabled:true,stagingConfigured:true})(health(),ops);
  assert.equal(ready.status,'completed');
  assert.deepEqual(ready.result,{ok:true,mode:'functional-frontend',staging:'configured'});
  const disabled=run(health(),ops);
  assert.equal(disabled.status,'blocked'); assert.equal(disabled.result.staging,'disabled');
  const unavailable=createCoreTaskRunner({stagingEnabled:true})(health(),ops);
  assert.equal(unavailable.status,'blocked'); assert.equal(unavailable.error,'staging_not_configured');
  assert.equal(unavailable.result.staging,'unavailable');
  [ready,disabled,unavailable].forEach(noAI);
});
test('unknown types, including prototype names and AI requests, stop for review',()=>{
  for (const type of ['__proto__','constructor','ai.analyze','shell.exec','unknown']) {
    const r=run(task(type,{}),business);
    assert.equal(r.status,'review'); assert.equal(r.error,'unknown_task_type'); noAI(r);
  }
});
test('roles cannot self-assign permissions in the task and grants are isolated',()=>{
  assert.equal(run(tender(yes()),ops).status,'denied');
  assert.equal(run(health(),business).status,'denied');
  assert.equal(run(autoTask('sr','Fiktivni testni automobil 8900 EUR'),business).status,'denied');
  assert.equal(run(tender(yes()),null).status,'denied');
  assert.equal(run(tender(yes()),{subject:'fixture',role:'owner',permissions:[]}).status,'denied');
  assert.equal(run({...tender(yes()),permissions:['core:tender:assess']},ops).status,'rejected');
  assert.equal(run({...tender(yes()),role:'owner'},ops).status,'rejected');
});
test('strict input rejects sparse arrays, extra fields, unsafe input and malformed task IDs',()=>{
  const getter=Array(5).fill('yes'); Object.defineProperty(getter,'0',{get(){assert.fail('getter executed')}});
  for(const input of [null,{}, {answers:[]},{answers:Array(5)},{answers:getter},{answers:[...yes(),'yes']},
    {answers:['yes','yes','yes','yes','bogus']},{answers:yes(),url:'https://example.invalid'}]) {
    const r=run(task('business.tender.assess',input),business);
    assert.equal(r.status,'rejected'); assert.equal(r.error,'invalid_input'); noAI(r);
  }
  assert.equal(run(task('operations.staging.configuration',{url:'https://example.invalid'}),ops).status,'rejected');
  assert.equal(run({...tender(yes()),task_id:'bad path / secret'},business).status,'rejected');
});
test('AutoDanini reuses case processor for DE/SR drafts with distinct source references, no delivery',()=>{
  const listingA='Fiktivni VW Golf 8900 EUR', listingB='Fiktiver Mercedes B 12000 EUR';
  const a=run(autoTask('sr',listingA),auto);
  const b=run({...autoTask('de',listingB),task_id:'fixture-3'}, {...auto,subject:'fixture-auto-b'});
  for(const [r,listing] of [[a,listingA],[b,listingB]]) {
    assert.equal(r.status,'completed'); assert.equal(r.result.state,'awaiting_owner_review');
    assert.equal(r.review_required,true);
    assert.equal(r.result.payment,'not_verified');
    assert.equal(r.result.externalCommunication,'not_authorized');
    assert.equal(r.result.workItems.length,4);
    assert.equal(r.result.workItems[3].state,'blocked_pending_owner_approval');
    assert.ok(!JSON.stringify(r).includes(listing)); assert.ok(!('source' in r.result)); noAI(r);
  }
  assert.notEqual(a.result.reference,b.result.reference);
  const forged=autoTask('sr',listingA);
  forged.input.payment='paid';
  assert.equal(run(forged,auto).status,'rejected');
  assert.equal(run(autoTask('sr','javascript:alert(1234)'),auto).status,'rejected');
  const repeated=run(autoTask('sr',listingA),auto);
  assert.equal(repeated.idempotency_key,a.idempotency_key);
  assert.deepEqual(repeated.result,a.result);
  const other=run(autoTask('sr',listingA),{...auto,subject:'fixture-auto-other'});
  // Existing content-derived reference is NOT proof of ownership or entitlement.
  assert.equal(other.result.reference,a.result.reference);
  assert.notEqual(other.idempotency_key,a.idempotency_key);
});
test('duplicate pure work produces same key and output but independent attempt IDs; no durable dedup claimed',()=>{
  const a=run(tender(yes()),business),b=run(tender(yes()),business);
  assert.equal(a.idempotency_key,b.idempotency_key);
  assert.equal(a.input_hash,b.input_hash); assert.deepEqual(a.result,b.result);
  assert.notEqual(a.run_id,b.run_id); assert.equal(a.side_effect,'none');
  assert.notEqual(a.idempotency_key,run(tender(Array(5).fill('no')),business).idempotency_key);
  assert.notEqual(a.idempotency_key,run(tender(yes()),{...business,subject:'fixture-other'}).idempotency_key);
  assert.equal(a.task_id,'fixture-1'); assert.equal(a.correlation_id,'fixture-2');
  assert.ok(Date.parse(a.finished_at)>=Date.parse(a.started_at));
});
test('zero AI or network calls for allowed, denied, review and blocked fixture tasks', t=>{
  let calls=0;
  const reject=()=>{calls++;throw Error('network/provider forbidden in CORE fixture')};
  t.mock.method(globalThis,'fetch',reject);
  t.mock.method(provider,'createWorkersAI',reject);
  t.mock.method(http,'request',reject);
  t.mock.method(https,'request',reject);
  t.mock.method(net.Socket.prototype,'connect',reject);
  const a=run(tender(yes()),business),b=run(health(),ops),
    c=run(tender(yes()),ops),d=run(task('ai.analyze',{}),ops),
    e=run(autoTask('de','Fiktiver Fahrzeugtest 10000 EUR'),auto);
  assert.equal(a.status,'completed'); assert.equal(b.status,'blocked');
  assert.equal(c.status,'denied'); assert.equal(d.status,'review');
  assert.equal(e.status,'completed'); assert.equal(calls,0); [a,b,c,d,e].forEach(noAI);
});
test('existing financial guard denies model call with absent budget; Core still works without metering',async()=>{
  let modelCalls=0;
  const ai=provider.createWorkersAI({token:'synthetic',reserve:async()=>false,
    fetcher:async()=>{modelCalls++;assert.fail('provider called')}});
  await assert.rejects(ai.run(provider.TEXT,{messages:[{role:'system',content:'synthetic'},
    {role:'user',content:'synthetic'}],max_tokens:5}),/ai_budget_unavailable_or_exhausted/);
  const r=run(tender(yes()),business);
  assert.equal(r.status,'completed'); noAI(r); assert.equal(modelCalls,0);
});


const sales = {subject:'fixture-sales',role:'fixture-sales-role',permissions:['core:demand:qualify']};
const signal = {source:'TED',reference:'123456-2026',asOf:'2026-12-24',published:'2026-12-21',deadline:'2027-01-03',kind:'buyer_request',need:'specific',intent:'related_purchase',fit:'possible',channel:'official'};
const qualify = (signals, principal=sales) => run(task('sales.demand.qualify',{signals}),principal);
test('qualification scores an adjacent public tender conservatively, not a confirmed DANINI buyer',()=>{
  const r=qualify([signal]); assert.equal(r.status,'completed');
  assert.equal(r.result.items[0].score,30+10+10+15+10);
  assert.equal(r.result.items[0].qualified,false);
  assert.equal(r.result.items[0].externalCommunication,'not_authorized');
  assert.equal(r.result.items[0].next,'prepare_for_review'); noAI(r);
});
test('direct documented paid need can qualify only with fit and permitted channel',()=>{
  const direct={...signal,kind:'buyer_request',intent:'direct_paid',fit:'direct'};
  const r=qualify([direct,{...direct,reference:'other',channel:'unknown'}]);
  assert.equal(r.result.items[0].score,100); assert.equal(r.result.items[0].qualified,true);
  assert.equal(r.result.items[1].qualified,false);
});
test('expiration and uncertain dates stop qualification; seller offers and hypotheses never qualify',()=>{
  const results=qualify([{...signal,deadline:'2026-12-23'},{...signal,reference:'expired2',deadline:null,published:'2026-10-01'},
    {...signal,reference:'seller',kind:'supplier_offer',intent:'direct_paid',fit:'direct'},
    {...signal,reference:'hypothesis',kind:'hypothesis',intent:'direct_paid',fit:'direct'}]).result.items;
  assert.equal(results[0].next,'archive'); assert.equal(results[1].next,'recheck');
  assert.deepEqual(results.map(x=>x.qualified),[false,false,false,false]);
});
test('same source reference deduplicates; conflicting duplicate requires review, not score inflation',()=>{
  const r=qualify([signal,{...signal},{...signal,intent:'direct_paid'}]);
  assert.equal(r.result.items.length,1); assert.equal(r.result.duplicateCount,2);
  assert.equal(r.result.items[0].next,'recheck'); assert.equal(r.result.items[0].qualified,false);
});
test('demand qualification denies unrelated roles and disallows raw contact or arbitrary ratings',()=>{
  assert.equal(qualify([signal],business).status,'denied');
  for(const s of [{...signal,email:'test@example.invalid'},{...signal,score:100},{...signal,asOf:'2026-02-31'},{...signal,source:'unknown'},{...signal,published:'2026-12-25'}]){
    assert.equal(qualify([s]).status,'rejected');
  }
});
test('no product fit is research only; public procurement without deadline requires recheck',()=>{
  const results=qualify([{...signal,fit:'none'},{...signal,reference:'missing-deadline',deadline:null}]).result.items;
  assert.equal(results[0].next,'research_only'); assert.equal(results[1].next,'recheck');
});
