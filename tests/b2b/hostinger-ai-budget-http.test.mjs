import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {mountImportOSRuntime}=require('../../server-importos-runtime.js');
test('owner AI budget HTTP authorization and read-only response',async()=>{
 const config={DANINI_ADMIN_SECRET:'test-only-admin-secret',DB_HOST:'localhost',DB_USER:'test',DB_PASSWORD:'test',DB_NAME:'test',HOSTINGER_AI_DAILY_MICRO_EUR:'100',HOSTINGER_AI_MONTHLY_MICRO_EUR:'200',HOSTINGER_AI_FINANCIAL_GUARD:'true'};
 const old=Object.fromEntries(Object.keys(config).map(k=>[k,process.env[k]]));
 Object.assign(process.env,config);
 let reads=0,fail=false,server;
 try{
  const app=express();
  mountImportOSRuntime(app,{budgetPoolFactory:()=>({async execute(sql,keys){reads++;assert.match(sql,/^SELECT /);if(fail)throw Error('test failure');return [[{bucket:keys[0],used:80}]];}})});
  server=app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  const url='http://127.0.0.1:'+server.address().port+'/api/importos/admin/ai-budget';
  for(const headers of [{},{'X-Danini-Admin':'wrong'}]){
   const r=await fetch(url,{headers});assert.equal(r.status,403);
  }
  assert.equal(reads,0);
  const headers={'X-Danini-Admin':config.DANINI_ADMIN_SECRET};
  const r=await fetch(url,{headers});assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');
  const data=await r.json();assert.equal(data.budget.day.status,'warning');assert.equal(data.budget.day.remainingMicroEur,20);assert.equal(data.budget.actualBilledMicroEur,null);assert.equal(reads,1);
  assert.equal((await fetch(url,{headers,method:'POST'})).status,404);
  fail=true;assert.equal((await fetch(url,{headers})).status,503);
 }finally{
  if(server)await new Promise(resolve=>server.close(resolve));
  for(const [k,v] of Object.entries(old)){if(v===undefined)delete process.env[k];else process.env[k]=v;}
 }
});
