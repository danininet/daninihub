'use strict';
// Reuse the established Brevo API and durable at-most-once submission pattern.
// No automatic retries of uncertain submissions; no customer recipients.
const {budgetAlertMessage}=require('./hostinger-budget-alerts.cjs');
const email=v=>typeof v==='string'&&v.length<=254&&/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(v);
async function dispatchBudgetAlerts(pool,env,{fetcher=globalThis.fetch,now=new Date()}={}){
 const counts={enabled:false,attempted:0,accepted:0,rejected:0,uncertain:0};
 if(env.HOSTINGER_BUDGET_MAIL_ENABLED!=='true'||env.HOSTINGER_BUDGET_MAIL_APPROVED!=='true')return counts;
 if(env.HOSTINGER_BUDGET_JOB_ENABLED!=='true'||env.HOSTINGER_BUDGET_JOB_MODE!=='production'||env.HOSTINGER_PUBLIC_DOMAIN_ENABLED!=='true'||env.HOSTINGER_AI_FINANCIAL_GUARD!=='true')throw Error('budget_mail_scope');
 const recipient=env.HOSTINGER_BUDGET_MAIL_RECIPIENT,sender=env.DANINI_BREVO_SENDER;
 if(!email(recipient)||!email(env.DIRECTOR_EMAIL)||recipient.toLowerCase()!==env.DIRECTOR_EMAIL.toLowerCase()||!email(sender)||!sender.toLowerCase().endsWith('@daninihub.com')||!env.BREVO_API_KEY)throw Error('budget_mail_config');
 if(env.MAIL_TEST_RECIPIENT&&recipient.toLowerCase()!==env.MAIL_TEST_RECIPIENT.toLowerCase())throw Error('budget_mail_scope');
 counts.enabled=true;
 const iso=now.toISOString(),keys=['finance:eur:day:'+iso.slice(0,10),'finance:eur:month:'+iso.slice(0,7)];
 const [rows]=await pool.execute("SELECT period_key,threshold,reserved_micro_eur,limit_micro_eur FROM danini_ai_budget_alerts WHERE state='authorization_hold' AND period_key IN (?,?) ORDER BY threshold DESC LIMIT 4",keys);
 for(const r of rows){
  if(!keys.includes(r.period_key)||![80,100].includes(r.threshold)||!Number.isSafeInteger(r.reserved_micro_eur)||!Number.isSafeInteger(r.limit_micro_eur)||r.limit_micro_eur<=0||r.reserved_micro_eur*100<r.limit_micro_eur*r.threshold)throw Error('invalid_alert_record');
  const message=budgetAlertMessage({period:r.period_key,threshold:r.threshold,reservedMicroEur:r.reserved_micro_eur,limitMicroEur:r.limit_micro_eur},recipient);
  const args=[r.period_key,r.threshold];
  const [claim]=await pool.execute("UPDATE danini_ai_budget_alerts SET state='submitting' WHERE period_key=? AND threshold=? AND state='authorization_hold'",args);
  if(claim.affectedRows!==1)continue;
  counts.attempted++;
  let state='uncertain';
  try{
   const response=await fetcher('https://api.brevo.com/v3/smtp/email',{method:'POST',redirect:'error',headers:{'api-key':env.BREVO_API_KEY,'content-type':'application/json'},body:JSON.stringify({sender:{name:'DANINI',email:sender},...message}),signal:AbortSignal.timeout(12000)});
   if(response.ok){const data=await response.json();if(typeof data.messageId==='string'&&data.messageId)state='accepted';}
   else if(response.status>=400&&response.status<500&&response.status!==408&&response.status!==429)state='rejected';
  }catch{}
  // If this write fails, submitting remains durable and cannot be retried.
  try{const [update]=await pool.execute("UPDATE danini_ai_budget_alerts SET state=? WHERE period_key=? AND threshold=? AND state='submitting'",[state,...args]);if(update.affectedRows!==1)state='uncertain';}catch{state='uncertain';}
  counts[state]++;
 }
 return counts;
}
module.exports={dispatchBudgetAlerts};
