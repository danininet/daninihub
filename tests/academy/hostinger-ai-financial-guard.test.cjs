'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createAIQuota,createWorkersAI,financialPolicy,TEXT}=require('../../hostinger-ai-provider.cjs');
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
