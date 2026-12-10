import test from 'node:test';
import assert from 'node:assert/strict';
import ledger from '../../hostinger-sandbox-credit-ledger.cjs';
const a={authenticated:true,userId:'11111111-1111-4111-8111-111111111111'},b={authenticated:true,userId:'22222222-2222-4222-8222-222222222222'};
function mockPool(){
 const accounts=new Map(),events=new Map();let snapshot;
 async function execute(sql,p){
  if(sql.startsWith('INSERT IGNORE INTO danini_sandbox_credit_accounts')){if(!accounts.has(p[0]))accounts.set(p[0],0);return [{affectedRows:1}]}
  if(sql.startsWith('SELECT balance'))return [accounts.has(p[0])?[{balance:accounts.get(p[0])}]:[]];
  if(sql.startsWith('INSERT IGNORE INTO danini_sandbox_credit_events')){if(events.has(p[0]))return [{affectedRows:0}];events.set(p[0],{user_id:p[1],event_type:p[2],units:p[3],reference_id:p[4]});return [{affectedRows:1}]}
  if(sql.startsWith('SELECT user_id'))return [events.has(p[0])?[events.get(p[0])]:[]];
  if(sql.startsWith('UPDATE')){accounts.set(p[1],p[0]);return [{affectedRows:1}]}
  throw Error('unexpected SQL');
 }
 return {execute,async getConnection(){return {execute,async beginTransaction(){snapshot=[new Map(accounts),new Map(events)]},async commit(){},async rollback(){accounts.clear();events.clear();for(const [k,v] of snapshot[0])accounts.set(k,v);for(const [k,v] of snapshot[1])events.set(k,v)},release(){}}}};
}
test('ledger is disabled by default; no anonymous account',async()=>{const p=mockPool();await assert.rejects(ledger.sandboxLedger(p).grantFixture(a,'fixture',3),/disabled/);await assert.rejects(ledger.sandboxLedger(p,{enabled:true}).balance({authenticated:false}),/identity/)});
test('grant, replay, cross-account conflict, debit, insufficient balance rollback',async()=>{const l=ledger.sandboxLedger(mockPool(),{enabled:true});assert.equal((await l.grantFixture(a,'fixture',5)).balance,5);assert.equal((await l.grantFixture(a,'fixture',5)).duplicate,true);await assert.rejects(l.grantFixture(b,'fixture',5),/conflict/);assert.equal(await l.balance(b),0);assert.equal((await l.reserve(a,'job',3)).balance,2);assert.equal((await l.reserve(a,'job',3)).duplicate,true);await assert.rejects(l.reserve(a,'job',1),/conflict/);await assert.rejects(l.reserve(a,'next',3),/insufficient/);assert.equal(await l.balance(a),2);assert.equal((await l.reserve(a,'next',2)).balance,0);await assert.rejects(l.reserve(a,'invalid',-1),/invalid/)});
