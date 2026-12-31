import test from 'node:test';import assert from 'node:assert/strict';import finance from '../../hostinger-owner-finance.cjs';
test('budget warning and hard stop labels',()=>{assert.equal(finance.period(79,100,true).state,'within_limit');assert.equal(finance.period(80,100,true).state,'warning_80');assert.equal(finance.period(100,100,true).state,'blocked');assert.equal(finance.period(100,100,false).state,'unavailable')});
test('read-only totals; absent tables not represented as real zero',async()=>{const pool={async execute(sql,args){assert.ok(sql.startsWith('SELECT'));if(sql.includes('daily_quota'))return [[{used:80}]];throw Object.assign(Error(),{code:'ER_NO_SUCH_TABLE'})}};const v=await finance.readFinance(pool,{HOSTINGER_AI_FINANCIAL_GUARD:'true',HOSTINGER_AI_DAILY_MICRO_EUR:'100',HOSTINGER_AI_MONTHLY_MICRO_EUR:'1000'});assert.equal(v.daily.state,'warning_80');assert.equal(v.monthly.state,'within_limit');assert.equal(v.sandbox.available,false);assert.equal(v.actualProviderCost,null)});
test('owner endpoint rejects anonymous and disabled access before database',async()=>{const res={set(){},status(n){this.code=n;return this},json(v){return v}};const req={method:'GET',originalUrl:'/portal/finance',hostname:'daninihub.com',get(){return undefined}};await finance.createOwnerFinance({env:{HOSTINGER_PUBLIC_DOMAIN_ENABLED:'true',HOSTINGER_OWNER_FINANCE_ENABLED:'true'},loadCore(){throw Error('must not load')}})(req,res);assert.equal(res.code,401);await finance.createOwnerFinance({env:{}})(req,res);assert.equal(res.code,404)});

test('owner finance exposes actual bounded native Core/Cron evidence, never claims unrecorded jobs',async()=>{
 const runId='12345678-1234-4234-8123-123456789abc',queries=[];
 const pool={async execute(sql,args=[]){assert.ok(sql.startsWith('SELECT'));if(sql.includes('danini_native_job_runs')){queries.push(args[0]);assert.doesNotMatch(sql,/idempotency_key|error_code|SELECT \*/);return [args[0]==='budget-observer'?[{run_id:runId,attempt:1,started_at:7200,finished_at:7201,status:'success',customer:'must_not_leak'}]:[]];}if(sql.includes('daily_quota'))return [[{used:0}]];throw Object.assign(Error(),{code:'ER_NO_SUCH_TABLE'});}};
 const v=await finance.readFinance(pool,{});
 assert.equal(v.nativeOperations.available,true);assert.equal(v.nativeOperations.registeredCoreFunctions,4);assert.equal(queries.length,5);
 assert.deepEqual(v.nativeOperations.jobs[0],{job:'budget-observer',runId,attempt:1,startedAt:7200,finishedAt:7201,status:'success'});
 assert.equal(v.nativeOperations.jobs.slice(1).filter(x=>x.status==='not_recorded').length,4);assert.doesNotMatch(JSON.stringify(v),/must_not_leak/);
});
test('missing or malformed durable job ledger is unavailable, not a successful zero',async()=>{
 const {readNativeJobEvidence}=await import('../../hostinger-native-job.cjs').then(x=>x.default);
 for(const pool of [{async execute(){throw Error('unavailable')}},{async execute(){return [[{run_id:'invalid',status:'success',started_at:7200,attempt:1,finished_at:7201}]];}}]){
  const v=await readNativeJobEvidence(pool);assert.equal(v.available,false);assert.equal(v.jobs.length,5);assert.ok(v.jobs.every(x=>x.status==='unavailable'));
 }
});
