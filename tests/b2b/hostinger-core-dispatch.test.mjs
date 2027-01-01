import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {createOwnerCoreDispatch}=require('../../hostinger-owner-core.cjs');
const route='/portal/core/execute',env={HOSTINGER_PUBLIC_DOMAIN_ENABLED:'true',HOSTINGER_OWNER_FINANCE_ENABLED:'true',DIRECTOR_EMAIL:'owner@example.test',DB_HOST:'localhost',DB_USER:'test',DB_NAME:'test'};
const task={task_id:'DANINI-ACQ-20270101-01',correlation_id:'DANINI-ACQ-20270101',task_type:'sales.demand.qualify',input:{signals:[]}};
function invoke(h,{body=task,jwt='token',origin='https://daninihub.com',hostname='daninihub.com'}={}){
 const res={set(){},status(n){this.code=n;return this},json(value){this.value=value;return this}};
 const req={method:'POST',originalUrl:route,hostname,body,get(k){return {'origin':origin,'cf-access-jwt-assertion':jwt}[k]}};
 return h(req,res).then(()=>res);
}
test('owner verified by the existing authorization layer, server assigns preserved role and grant',async()=>{
 let executed=0;
 const handler=createOwnerCoreDispatch({env,authorize:async()=>env.DIRECTOR_EMAIL,connect:async()=>({}),runnerFactory:async()=>async(t,p)=>{executed++;assert.deepEqual(t,task);assert.equal(p.role,'2b14bc19-65e0-415b-bf0a-f49e51bea90d');assert.deepEqual(p.permissions,['core:demand:qualify']);return {status:'success',result:{status:'completed',usage:{ai_calls:0}}};}});
 const r=await invoke(handler);assert.equal(r.code,200);assert.equal(executed,1);
});
test('missing auth or wrong origin cannot connect or dispatch',async()=>{
 const handler=createOwnerCoreDispatch({env,authorize:async()=>{throw Object.assign(Error(),{status:401})},connect:async()=>{throw Error('must not connect')}});
 for(const args of [{jwt:''},{origin:'https://other.example'},{hostname:'autodanini.de'},{}]){const r=await invoke(handler,args);assert.ok([401,404].includes(r.code));}
});
test('reject forged role or unregistered tool before executing',async()=>{
 const handler=createOwnerCoreDispatch({env,authorize:async()=>env.DIRECTOR_EMAIL,connect:async()=>{throw Error('must not connect')}});
 for(const body of [{...task,role:'CEO'},{...task,task_type:'shell.exec'}])assert.equal((await invoke(handler,{body})).code,400);
});
test('staging check passes server-resolved enabled and configured values to the existing runner',async()=>{
 const handler=createOwnerCoreDispatch({env:{...env,DANINI_STAGING_HEALTH:'true'},authorize:async()=>env.DIRECTOR_EMAIL,connect:async()=>({}),stagingConfigured:()=>true,runnerFactory:async(_pool,options)=>{assert.deepEqual(options,{stagingEnabled:true,stagingConfigured:true});return async()=>({status:'success'});}});
 assert.equal((await invoke(handler,{body:{...task,task_type:'operations.staging.configuration',input:{}}})).code,200);
});
