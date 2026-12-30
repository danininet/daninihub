'use strict';
// Private one-shot job; owner-only email requires separate explicit authorization.
const {createImportOSStore}=require('./importos-store.js');
const {observeBudget}=require('./hostinger-budget-observer.cjs');
const {initializeBudgetAlerts}=require('./hostinger-budget-alerts.cjs');
const {dispatchBudgetAlerts}=require('./hostinger-budget-mail.cjs');
const {runNativeJob}=require('./hostinger-native-job.cjs');
async function runBudgetJob({env=process.env,connect=options=>require('mysql2/promise').createPool(options)}={}){
 if(env.HOSTINGER_BUDGET_JOB_ENABLED!=='true'||env.HOSTINGER_AI_FINANCIAL_GUARD!=='true')return {status:'disabled',externalSends:0};
 if(env.HOSTINGER_BUDGET_JOB_MODE!=='production'||env.HOSTINGER_PUBLIC_DOMAIN_ENABLED!=='true')return {status:'not_configured',externalSends:0};
 const {connectionOptions}=createImportOSStore({env});
 if(!connectionOptions)return {status:'error',error:'database_required',externalSends:0};
 let pool;
 try{
  pool=await connect({...connectionOptions,connectTimeout:5000,connectionLimit:1,waitForConnections:false});
  // Schema creation is allowed only after explicit job activation.
  const run=await runNativeJob(pool,'budget-observer',async(db,now)=>{await initializeBudgetAlerts(db);await observeBudget(db,env,now);return dispatchBudgetAlerts(db,env,{now});});
  const {result:mail,...status}=run;
  return run.status==='success'?{...status,externalSends:mail.attempted,mail,aiCalls:0}:{...status,externalSends:run.status==='error'?null:0,aiCalls:0};
 }catch{return {status:'error',error:'budget_observation_unavailable',externalSends:0};}
 finally{if(pool)await pool.end().catch(()=>{});}
}
if(require.main===module){
 require('./hostinger-runtime-env.cjs').loadRuntimeEnv(__dirname);
 runBudgetJob().then(r=>{console.log(JSON.stringify({event:'danini_budget_job',...r}));if(['error','not_configured','retry_exhausted'].includes(r.status))process.exitCode=1;});
}
module.exports={runBudgetJob};
