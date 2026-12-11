'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createAIQuota,createWorkersAI,financialPolicy,reserveIndividual,TEXT}=require('../../hostinger-ai-provider.cjs');
const valid={HOSTINGER_AI_DAILY_MICRO_EUR:'100',HOSTINGER_AI_MONTHLY_MICRO_EUR:'200',HOSTINGER_AI_TEXT_MAX_MICRO_EUR:'100'};
function fakePool(){
 const rows=new Map();
 let snapshot;
 const conn={async beginTransaction(){snapshot=new Map(rows)},async commit(){},async rollback(){rows.clear();for(const [k,v] of snapshot)rows.set(k,v)},release(){},async execute(sql,args){
 const key=args[0];
 if(sql.startsWith('INSERT IGNORE')){if(!rows.has(key))rows.set(key,0);return [{}]}
 const financial=sql.includes('used=used+?');
 const [cost,bucket,limit]=financial?args:[1,key,args[1]-1];
 if(!sql.startsWith('UPDATE'))throw Error('unexpected SQL');
 const used=rows.get(bucket);
 if(used>limit)return [{affectedRows:0}];
 rows.set(bucket,used+cost);return [{affectedRows:1}];
 }};
 return {rows,async getConnection(){return conn}};
}
const input={messages:[{role:'system',content:'test'},{role:'user',content:'test'}],max_tokens:10};
for(const [name,env] of [['missing',{}],['zero',{...valid,HOSTINGER_AI_DAILY_MICRO_EUR:'0'}],['invalid',{...valid,HOSTINGER_AI_TEXT_MAX_MICRO_EUR:'invalid'}]]){
 test('denies '+name+' budget before provider call',async()=>{
 const pool=fakePool();let calls=0;
 const ai=createWorkersAI({token:'fake',reserve:createAIQuota(pool,'academy',{text:8},financialPolicy(env)),fetcher:async()=>{calls++;throw Error('unexpected network')}});
 await assert.rejects(ai.run(TEXT,input),/ai_budget_unavailable_or_exhausted/);
 assert.equal(calls,0);assert.equal(pool.rows.size,0);
 });
}
test('valid budget permits one simulated call and exhausted budget denies next',async()=>{
 const pool=fakePool();let calls=0;
 const ai=createWorkersAI({token:'fake',reserve:createAIQuota(pool,'academy',{text:8},financialPolicy(valid)),fetcher:async()=>{calls++;return new Response(JSON.stringify({success:true,result:{answer:'mock'}}))}});
 assert.deepEqual(await ai.run(TEXT,input),{answer:'mock'});
 await assert.rejects(ai.run(TEXT,input),/ai_budget_unavailable_or_exhausted/);
 assert.equal(calls,1);
 assert.equal([...pool.rows].find(([k])=>k.startsWith('academy:'))[1],1);
});

for(const [type,heavy,limit] of [['visitor',false,3],['visitor',true,1],['account',false,10],['account',true,5]]){
 test(type+' '+(heavy?'heavy':'short')+' quota boundary',async()=>{
  const pool=fakePool(),conn=await pool.getConnection();
  const id=type+':'+ 'a'.repeat(type==='account'?48:32);
  const now=new Date('2026-12-11T12:00:00Z');
  for(let i=0;i<limit;i++)assert.equal(await reserveIndividual(conn,id,heavy,now),true);
  assert.equal(await reserveIndividual(conn,id,heavy,now),false);
  assert.equal(await reserveIndividual(conn,id,heavy,new Date('2027-01-01T00:00:00Z')),true);
 });
}
test('invalid identity denies reservation',async()=>{
 const pool=fakePool();
 assert.equal(await reserveIndividual(await pool.getConnection(),'forged',false,new Date()),false);
 assert.equal(pool.rows.size,0);
});
test('individual and capacity reservations roll back on exhausted financial budget',async()=>{
 const pool=fakePool(),id='visitor:'+ 'a'.repeat(32);
 const reserve=createAIQuota(pool,'academy',{text:8},financialPolicy(valid),{key:id,heavy:false});
 assert.equal(await reserve(TEXT),true);
 const before=[...pool.rows];
 assert.equal(await reserve(TEXT),false);
 assert.deepEqual([...pool.rows],before);
});

test('identity-bound reservation cannot bypass missing financial policy',async()=>{
 const pool=fakePool();
 const reserve=createAIQuota(pool,'academy',{text:8},null,{key:'visitor:'+ 'a'.repeat(32),heavy:false});
 assert.equal(await reserve(TEXT),false);
 assert.equal(pool.rows.size,0);
});
test('reset visitor identity cannot bypass shared financial budget',async()=>{
 const pool=fakePool();
 const reserve=id=>createAIQuota(pool,'academy',{text:8},financialPolicy(valid),{key:'visitor:'+id.repeat(32),heavy:false});
 assert.equal(await reserve('a')(TEXT),true);
 const before=[...pool.rows];
 assert.equal(await reserve('b')(TEXT),false);
 assert.deepEqual([...pool.rows],before);
});

test('budget monitor reports exact thresholds and unknown billed cost',async()=>{
 const {readFinancialBudget}=require('../../hostinger-ai-provider.cjs');
 const now=new Date('2026-12-11T12:00:00Z');
 for(const [used,status] of [[0,'normal'],[79,'normal'],[80,'warning'],[100,'exhausted'],[101,'exhausted']]){
 const pool={async execute(sql,keys){assert.match(sql,/^SELECT /);return [[{bucket:keys[0],used},{bucket:keys[1],used:0}]]}};
 const result=await readFinancialBudget(pool,{daily:100,monthly:200},now);
 assert.equal(result.day.status,status);
 assert.equal(result.day.remainingMicroEur,Math.max(0,100-used));
 assert.equal(result.actualBilledMicroEur,null);
 assert.equal(result.month.status,'normal');
 }
});
test('budget monitor distinguishes unconfigured limit from zero usage',async()=>{
 const {readFinancialBudget}=require('../../hostinger-ai-provider.cjs');
 const result=await readFinancialBudget({async execute(){return [[]]}},{daily:null,monthly:200});
 assert.equal(result.day.status,'unconfigured');
 assert.equal(result.day.remainingMicroEur,null);
 assert.equal(result.month.reservedMicroEur,0);
});

test('free-only unverified denies all allowed models despite positive monetary limits',async()=>{
 const {QUALITY_TEXT,VISION}=require('../../hostinger-ai-provider.cjs');
 const env={...valid,HOSTINGER_AI_FREE_ONLY:'true',HOSTINGER_AI_QUALITY_MAX_MICRO_EUR:'100',HOSTINGER_AI_VISION_MAX_MICRO_EUR:'100'};
 const policy=financialPolicy(env);
 assert.equal(policy.mode,'free_only_unverified');
 for(const [model,scope] of [[TEXT,'academy'],[QUALITY_TEXT,'academy'],[VISION,'vehicle']]){
  const pool=fakePool();let calls=0;
  const ai=createWorkersAI({token:'fake',allowQuality:true,reserve:createAIQuota(pool,scope,{text:8,vision:6},policy,{key:'visitor:'+ 'a'.repeat(32),heavy:model===VISION}),fetcher:async()=>{calls++;throw Error('unexpected network')}});
  await assert.rejects(ai.run(model,model===VISION?{messages:input.messages,max_completion_tokens:10}:input),/ai_budget_unavailable_or_exhausted/);
  assert.equal(calls,0);assert.equal(pool.rows.size,0);
 }
});

test('confirmed free text requests share a daily budget across scopes without EUR reservations',async()=>{
 const pool=fakePool();
 const policy=financialPolicy({...valid,HOSTINGER_AI_FREE_ONLY:'true',HOSTINGER_WORKERS_FREE_CONFIRMED:'true'});
 const reserve=(scope,id)=>createAIQuota(pool,scope,{text:8},policy,{key:'visitor:'+id.toString(16).padStart(32,'0'),heavy:false});
 for(let i=0;i<8;i++)assert.equal(await reserve(i%2?'vehicle':'academy',i)(TEXT),true);
 const before=[...pool.rows];
 assert.equal(await reserve('vehicle',9)(TEXT),false);
 assert.deepEqual([...pool.rows],before);
 assert.equal(before.find(([k])=>k.startsWith('free:requests:day:'))[1],8);
 assert.equal(before.some(([k])=>k.startsWith('finance:')),false);
});

test('confirmed free mode blocks other models even when legacy budgets are set',async()=>{
 const {QUALITY_TEXT,VISION}=require('../../hostinger-ai-provider.cjs');
 const pool=fakePool();
 const policy=financialPolicy({...valid,HOSTINGER_AI_FREE_ONLY:'true',HOSTINGER_WORKERS_FREE_CONFIRMED:'true'});
 const reserve=createAIQuota(pool,'academy',{text:8,vision:6},policy);
 for(const model of [QUALITY_TEXT,VISION])assert.equal(await reserve(model),false);
 assert.equal(pool.rows.size,0);
});

test('Workers Free confirmation without free-only mode cannot fall back to EUR',()=>{
 const policy=financialPolicy({...valid,HOSTINGER_WORKERS_FREE_CONFIRMED:'true'});
 assert.equal(policy.mode,'free_only_unverified');
 assert.equal(policy.daily,null);
});
