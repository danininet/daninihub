'use strict';

const {createServices,createB2BContext}=require('./hostinger-b2b-runtime.cjs');
const {recoverProduction}=require('./hostinger-b2b-qa-workflow.cjs');

async function main(env){
 const production=createServices(env,true);
 try{
  // Existing Hostinger recovery schedule, independent of checkout and B2B activation.
  const rights=await import('./src/academy/contract-rights.mjs');
  if(rights.rightsConfigured(env))try{
   if(!production?.pool)throw Error('rights_recovery_unavailable');
   const {academyTableScope}=require('./hostinger-academy-db.cjs');
   const pool=academyTableScope(production.pool,true);
   await pool.execute(rights.rightsSchema);
   const outcome=await rights.retryRightsReceipts({store:rights.rightsStore(pool,env.HOSTINGER_ACADEMY_PUBLIC_SECRET),send:rights.makeRightsMailer(env),limit:10});
   console.log(JSON.stringify({event:'contract_rights_recovery',...outcome}));
   if(outcome.failed)process.exitCode=1;
  }catch{console.error(JSON.stringify({event:'contract_rights_recovery',status:'unavailable'}));process.exitCode=1;}
  const confirmation=await import('./src/academy/contract-confirmation.mjs');
  if(confirmation.confirmationMailReady(env))try{
   if(!production?.pool)throw Error('settlement_recovery_unavailable');
   const {academyTableScope}=require('./hostinger-academy-db.cjs');
   const pool=academyTableScope(production.pool,true);
   const v=await import('./src/academy/contract-settlement.mjs');
   const settlement=await v.liveSettlement(pool,env),outcome=await settlement.retry(10);
   console.log(JSON.stringify({event:'contract_settlement_recovery',...outcome}));if(outcome.failed)process.exitCode=1;
  }catch{console.error(JSON.stringify({event:'contract_settlement_recovery',status:'unavailable'}));process.exitCode=1;}
  if(rights.rightsConfigured(env))try{
   if(!production?.pool)throw Error('rights_review_unavailable');
   const {academyTableScope}=require('./hostinger-academy-db.cjs');
   const pool=academyTableScope(production.pool,true),v=await import('./src/academy/contract-settlement.mjs'),review=await import('./src/academy/contract-rights-review.mjs');
   await pool.execute(rights.rightsSchema);await pool.execute(confirmation.contractSchema);await pool.execute(v.settlementSchema);await pool.execute(review.rightsReviewSchema);
   const outcome=await review.reviewContractRights({store:review.rightsReviewStore(pool),limit:20});
   // Counts only. No applicant or order data in scheduled logs; no automatic closure.
   console.log(JSON.stringify({event:'contract_rights_review',...outcome}));if(outcome.failed)process.exitCode=1;
  }catch{console.error(JSON.stringify({event:'contract_rights_review',status:'unavailable'}));process.exitCode=1;}
  const context=createB2BContext(env,'daninihub.com',{production,loadCore:()=>require('./hostinger-b2b-core.cjs')});
  if(!context)throw Error('b2b_recovery_disabled');
  const results=await recoverProduction(context);
  console.log(JSON.stringify({event:'b2b_recovery',...results}));
  if(results.failed)process.exitCode=1;
 }finally{await production?.close();}
}

require('./hostinger-runtime-env.cjs').loadRuntimeEnv(__dirname);
main(process.env).catch(()=>{
 console.error(JSON.stringify({event:'b2b_recovery',status:'unavailable'}));
 process.exitCode=1;
});
