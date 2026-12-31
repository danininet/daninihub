'use strict';
const {createImportOSStore}=require('./importos-store.js');
const {financialPolicy,freeBucket}=require('./hostinger-ai-provider.cjs');
const {readNativeJobEvidence}=require('./hostinger-native-job.cjs');
function integer(v){const n=typeof v==='string'&&/^\d+$/.test(v)?Number(v):v;if(!Number.isSafeInteger(n)||n<0)throw Error('invalid_finance_record');return n;}
function period(used,limit,guard){
 if(!guard||!Number.isSafeInteger(limit)||limit<=0||used===null)return {reservedMicroEur:used,limitMicroEur:limit??null,state:'unavailable'};
 return {reservedMicroEur:used,limitMicroEur:limit,state:used>=limit?'blocked':used*5>=limit*4?'warning_80':'within_limit'};
}
async function readFinance(pool,env,now=new Date()){
 const date=now.toISOString(),policy=financialPolicy(env),guard=env.HOSTINGER_AI_FINANCIAL_GUARD==='true';
 const read=async key=>{try{const [rows]=await pool.execute('SELECT used FROM danini_ai_daily_quota WHERE bucket=?',[key]);return rows.length?integer(rows[0].used):0;}catch(e){if(e.code==='ER_NO_SUCH_TABLE')return null;throw e;}};
 const daily=period(await read('finance:eur:day:'+date.slice(0,10)),policy.daily,guard);
 const monthly=period(await read('finance:eur:month:'+date.slice(0,7)),policy.monthly,guard);
 let sandbox={available:false};
 try{
  const [accounts]=await pool.execute('SELECT COUNT(*) AS accounts, COALESCE(SUM(balance),0) AS credits FROM danini_sandbox_credit_accounts');
  const [holds]=await pool.execute("SELECT COUNT(DISTINCT user_id) AS held FROM danini_sandbox_credit_events WHERE event_type='refund_full'");
  const [orders]=await pool.execute("SELECT COALESCE(SUM(status='PAID'),0) AS paid, COALESCE(SUM(status='REFUNDED'),0) AS refunded FROM danini_sandbox_credit_orders");
  const [recent]=await pool.execute("SELECT reference_id,product_id,amount_cents,units,status,created_at,paid_at FROM danini_sandbox_credit_orders ORDER BY created_at DESC,reference_id DESC LIMIT 50");
  sandbox={recent:recent.map(r=>({reference:String(r.reference_id),product:String(r.product_id),amountCents:integer(r.amount_cents),units:integer(r.units),status:String(r.status),createdAt:integer(r.created_at),paidAt:r.paid_at==null?null:integer(r.paid_at)})),available:true,accounts:integer(accounts[0].accounts),credits:integer(accounts[0].credits),held:integer(holds[0].held),paid:integer(orders[0].paid),refunded:integer(orders[0].refunded)};
 }catch(e){if(e.code!=='ER_NO_SUCH_TABLE')throw e;}
 let alerts={available:false,items:[]};
 try{const [rows]=await pool.execute("SELECT period_key,threshold,reserved_micro_eur,limit_micro_eur,state,created_at FROM danini_ai_budget_alerts ORDER BY created_at DESC,period_key DESC,threshold DESC LIMIT 20");alerts={available:true,items:rows.map(r=>({period:String(r.period_key),threshold:integer(r.threshold),reservedMicroEur:integer(r.reserved_micro_eur),limitMicroEur:integer(r.limit_micro_eur),state:String(r.state),createdAt:integer(r.created_at)}))};}catch(e){if(e.code!=='ER_NO_SUCH_TABLE')throw e;}
 const freeRequestsUsed=policy.mode==='free_only'?await read(freeBucket(now)):null;
 const freeRequests=policy.mode==='free_only'?{
  used:freeRequestsUsed,
  limit:policy.requestLimit,
  remaining:freeRequestsUsed===null?null:Math.max(0,policy.requestLimit-freeRequestsUsed),
  resetsAt:new Date(Date.parse(date.slice(0,10))+86400000).toISOString()
 }:null;
 const aiConfiguration = {
  mode: policy.mode ?? 'monetary',
  publicEnabled: env.HOSTINGER_AI_PUBLIC_ENABLED === 'true',
  publicSpendApproved: env.HOSTINGER_AI_SPEND_APPROVED === 'true',
  assistantEnabled: env.HOSTINGER_SITE_ASSISTANT_ENABLED === 'true',
  vehicleEnabled: env.HOSTINGER_VEHICLE_ANALYSIS_ENABLED === 'true',
  providerTokenConfigured: typeof env.HOSTINGER_WORKERS_AI_TOKEN === 'string' && !!env.HOSTINGER_WORKERS_AI_TOKEN.trim(),
  turnstileConfigured: !!env.DANINI_TURNSTILE_SITEKEY && !!env.DANINI_TURNSTILE_SECRET
 };
 const nativeOperations=await readNativeJobEvidence(pool);
 return {guardEnabled:guard,daily,monthly,sandbox,alerts,asOf:date,actualProviderCost:null,aiConfiguration,freeRequests,nativeOperations};
}
function createOwnerFinance({env=process.env,loadCore=()=>require('./hostinger-gmail-core.cjs'),poolFactory}={}){
 let pool;
 return async(req,res)=>{
  res.set({'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer'});
  if(req.method!=='GET'||req.originalUrl!=='/portal/finance'||req.hostname!=='daninihub.com'||env.HOSTINGER_PUBLIC_DOMAIN_ENABLED!=='true'||env.HOSTINGER_OWNER_FINANCE_ENABLED!=='true')return res.status(404).json({error:'not_found'});
  const jwt=req.get('cf-access-jwt-assertion');
  if(typeof jwt!=='string'||!jwt||jwt.length>16000)return res.status(401).json({error:'unauthorized'});
  try{
   await loadCore().authorizeOwner(new Request('https://daninihub.com/portal/finance',{headers:{'cf-access-jwt-assertion':jwt}}),{...env,SITE_ORIGIN:'https://daninihub.com'});
   if(!pool){const {connectionOptions}=createImportOSStore({env});if(!connectionOptions)throw Error('database_required');pool=(poolFactory??require('mysql2/promise').createPool)({...connectionOptions,connectionLimit:2,queueLimit:8,connectTimeout:5000});}
   return res.json(await readFinance(pool,env));
  }catch(e){return res.status(e.status===401?401:503).json({error:e.status===401?'unauthorized':'finance_unavailable'});}
 };
}
module.exports={period,readFinance,createOwnerFinance};
