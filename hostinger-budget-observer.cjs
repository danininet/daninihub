'use strict';
const {financialPolicy}=require('./hostinger-ai-provider.cjs');
const {recordBudgetThresholds}=require('./hostinger-budget-alerts.cjs');
// Read committed reservations only. Caller must explicitly initialize alert schema
// in isolated QA, and invoke this job. No network, no send, no scheduled job added.
async function observeBudget(pool,env,now=new Date()){
 if(env.HOSTINGER_AI_FINANCIAL_GUARD!=='true')return {enabled:false};
 const policy=financialPolicy(env),iso=now.toISOString();
 for(let attempt=0;;attempt++){
 const conn=await pool.getConnection();
 let committing=false;
 try{
  await conn.execute('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
  await conn.beginTransaction();
  for(const [key,limit] of [['finance:eur:month:'+iso.slice(0,7),policy.monthly],['finance:eur:day:'+iso.slice(0,10),policy.daily]]){
   if(!Number.isSafeInteger(limit)||limit<=0)throw Error('budget_not_configured');
   const [rows]=await conn.execute('SELECT used FROM danini_ai_daily_quota WHERE bucket=? FOR UPDATE',[key]);
   await recordBudgetThresholds(conn,key,rows[0]?.used??0,limit,now);
  }
  committing=true;await conn.commit();return {enabled:true};
 }catch(e){await conn.rollback();if(committing||!['ER_LOCK_DEADLOCK','ER_CHECKREAD'].includes(e.code)||attempt>=4)throw e;}finally{conn.release();}
 }
}
module.exports={observeBudget};
