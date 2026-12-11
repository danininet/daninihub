'use strict';
// One constrained Workers AI REST adapter. No arbitrary model, provider or URL.
const BASE='https://api.cloudflare.com/client/v4/accounts/c7c8ad399f1e851d1c3a8be34e66f822/ai/run/';
const TEXT='@cf/meta/llama-3.1-8b-instruct-fast';
const QUALITY_TEXT='@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const VISION='@cf/qwen/qwen3.8-27b';
function createWorkersAI({token,fetcher=globalThis.fetch,reserve,allowQuality=false}={}){
 if(typeof token!=='string'||!token.trim()||typeof reserve!=='function')throw Error('ai_not_configured');
 return {async run(model,input){
  if(model!==TEXT&&model!==VISION&&!(allowQuality&&model===QUALITY_TEXT))throw Error('ai_model_not_allowed');
  if(!input||typeof input!=='object'||!Array.isArray(input.messages)||input.messages.length<2||input.messages.length>6)throw Error('ai_invalid_input');
  const limit=model===VISION?600:520;
  const max=model===VISION?input.max_completion_tokens:input.max_tokens;
  if(!Number.isInteger(max)||max<1||max>limit||input.stream)throw Error('ai_output_limit');
  const body=JSON.stringify(input);
  if(Buffer.byteLength(body)>(model===VISION?1300000:20000))throw Error('ai_input_limit');
  if(!await reserve(model))throw Error('ai_budget_unavailable_or_exhausted');
  const response=await fetcher(BASE+model,{method:'POST',headers:{Authorization:'Bearer '+token,'content-type':'application/json'},body,redirect:'error',signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw Error('ai_provider_unavailable');
  const reader=response.body?.getReader();if(!reader)throw Error('ai_invalid_response');
  const chunks=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>65536){await reader.cancel();throw Error('ai_response_limit');}chunks.push(Buffer.from(value));}}finally{reader.releaseLock();}
  const data=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if(data.success!==true||!data.result||typeof data.result!=='object'||Array.isArray(data.result))throw Error('ai_invalid_response');
  return data.result;
 }};
}
// MySQL reservation uses a single transaction and row lock. Requests are never refunded
// on provider errors because the inference may already have consumed provider capacity.
async function reserveCapacity(conn,scope,model,limits,now=new Date()){
 if(!['academy','vehicle'].includes(scope))return false;
 const kind=(model===TEXT||model===QUALITY_TEXT&&scope==='academy')?'text':model===VISION?'vision':null;
 const limit=kind&&limits[kind];
 if(!Number.isInteger(limit)||limit<1||limit>(kind==='vision'?6:scope==='academy'?8:20))return false;
 const key=scope+':'+kind+':'+now.toISOString().slice(0,10);
 await conn.execute('INSERT IGNORE INTO danini_ai_daily_quota (bucket,used,expires_at) VALUES (?,0,?)',[key,Math.floor(now.getTime()/1000)+172800]);
 const [r]=await conn.execute('UPDATE danini_ai_daily_quota SET used=used+1 WHERE bucket=? AND used<?',[key,limit]);
 return r.affectedRows===1;
}
async function reserveIndividual(conn,identity,heavy,now){
 if(!/^(account:[a-f0-9]{48}|visitor:[a-f0-9]{32})$/.test(identity||''))return false;
 const account=identity.startsWith('account:');
 const monthly=heavy&&account;
 const limit=heavy?(account?5:1):(account?10:3);
 const period=now.toISOString().slice(0,monthly?7:10);
 const key='individual:'+(heavy?'heavy':'short')+':'+period+':'+identity;
 await conn.execute('INSERT IGNORE INTO danini_ai_daily_quota (bucket,used,expires_at) VALUES (?,0,?)',[key,Math.floor(now.getTime()/1000)+(monthly?62:2)*86400]);
 const [r]=await conn.execute('UPDATE danini_ai_daily_quota SET used=used+1 WHERE bucket=? AND used<?',[key,limit]);
 return r.affectedRows===1;
}
function createAIQuota(pool,scope,limits={text:8,vision:6},financial=null,individual=null){
 if(!['academy','vehicle'].includes(scope))throw Error('ai_scope_invalid');
 return async model=>{
  const conn=await pool.getConnection();
  try{
   await conn.beginTransaction();
   const now=new Date();
   if(!await reserveCapacity(conn,scope,model,limits,now)){await conn.rollback();return false;}
   if(individual&&!await reserveIndividual(conn,individual.key,individual.heavy||model===VISION,now)){await conn.rollback();return false;}
   if(individual&&!financial){await conn.rollback();return false;}
   if(financial){
    const allowed=financial.mode==='free_only'
     ? await reserveFreeRequest(conn,model,financial,now)
     : await reserveFinancial(conn,model,financial,now);
    if(!allowed){await conn.rollback();return false;}
   }
   await conn.commit();return true;
  }catch(error){await conn.rollback();throw error;}finally{conn.release();}
 };
}
// Integer micro-EUR conservative reservations, NOT actual provider invoices.
// A missing, zero, or invalid configuration denies inference. No assumed pricing.
// Both environments use shared financial buckets to avoid double spending.
const positive=v=>typeof v==='string'&&/^[1-9][0-9]{0,8}$/.test(v)?Number(v):null;
// This is an application request ceiling. Workers Free separately enforces
// the account-wide neuron quota. Never configure this mode on a paid account.
const freeBucket=now=>'free:requests:day:'+now.toISOString().slice(0,10);
async function reserveFreeRequest(conn,model,policy,now){
 if(model!==TEXT||!Number.isInteger(policy.requestLimit)||policy.requestLimit<1||policy.requestLimit>8)return false;
 const key=freeBucket(now);
 await conn.execute('INSERT IGNORE INTO danini_ai_daily_quota (bucket,used,expires_at) VALUES (?,0,?)',[key,Math.floor(now.getTime()/1000)+172800]);
 const [result]=await conn.execute('UPDATE danini_ai_daily_quota SET used=used+1 WHERE bucket=? AND used<?',[key,policy.requestLimit]);
 return result.affectedRows===1;
}
function financialPolicy(env){
 const freeOnly=env.HOSTINGER_AI_FREE_ONLY==='true';
 const workersFree=env.HOSTINGER_WORKERS_FREE_CONFIRMED==='true';
 if(freeOnly||workersFree){
  const confirmed=freeOnly&&workersFree;
  return {daily:null,monthly:null,costs:{},mode:confirmed?'free_only':'free_only_unverified',requestLimit:confirmed?8:0};
 }
 return {daily:positive(env.HOSTINGER_AI_DAILY_MICRO_EUR),monthly:positive(env.HOSTINGER_AI_MONTHLY_MICRO_EUR),costs:{
  [TEXT]:positive(env.HOSTINGER_AI_TEXT_MAX_MICRO_EUR),
  [QUALITY_TEXT]:positive(env.HOSTINGER_AI_QUALITY_MAX_MICRO_EUR),
  [VISION]:positive(env.HOSTINGER_AI_VISION_MAX_MICRO_EUR)
 }};
}
async function reserveFinancial(conn,model,policy,now=new Date()){
 const cost=policy?.costs?.[model],day=policy?.daily,month=policy?.monthly;
 if(![cost,day,month].every(v=>Number.isSafeInteger(v)&&v>0&&v<=999999999)||cost>day||cost>month)return false;
 const iso=now.toISOString(),expiry=Math.floor(now.getTime()/1000)+62*86400;
 for(const [key,limit] of [['finance:eur:month:'+iso.slice(0,7),month],['finance:eur:day:'+iso.slice(0,10),day]]){
  await conn.execute('INSERT IGNORE INTO danini_ai_daily_quota (bucket,used,expires_at) VALUES (?,0,?)',[key,expiry]);
  const [r]=await conn.execute('UPDATE danini_ai_daily_quota SET used=used+? WHERE bucket=? AND used<=?',[cost,key,limit-cost]);
  if(r.affectedRows!==1)return false;
 }
 return true;
}
async function readFinancialBudget(pool,policy,now=new Date()){
 const iso=now.toISOString();
 const day=iso.slice(0,10),month=iso.slice(0,7);
 const keys=['finance:eur:day:'+day,'finance:eur:month:'+month];
 const [rows]=await pool.execute('SELECT bucket,used FROM danini_ai_daily_quota WHERE bucket IN (?,?)',keys);
 const summarize=(key,limit)=>{
  const reserved=Number(rows.find(row=>row.bucket===key)?.used??0);
  if(!Number.isSafeInteger(reserved)||reserved<0)throw Error('ai_budget_invalid_counter');
  if(!Number.isSafeInteger(limit)||limit<=0||limit>999999999)return {reservedMicroEur:reserved,limitMicroEur:null,remainingMicroEur:null,status:'unconfigured'};
  return {reservedMicroEur:reserved,limitMicroEur:limit,remainingMicroEur:Math.max(0,limit-reserved),status:reserved>=limit?'exhausted':reserved*5>=limit*4?'warning':'normal'};
 };
 return {currency:'EUR',unit:'microEUR',basis:'conservative_reservations',actualBilledMicroEur:null,day:{period:day,...summarize(keys[0],policy?.daily)},month:{period:month,...summarize(keys[1],policy?.monthly)}};
}
async function initializeAIQuota(pool){
 await pool.execute('CREATE TABLE IF NOT EXISTS danini_ai_daily_quota (bucket VARCHAR(96) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY, used INT UNSIGNED NOT NULL, expires_at BIGINT NOT NULL, INDEX ai_quota_expiry(expires_at)) ENGINE=InnoDB');
}
module.exports={freeBucket,createWorkersAI,createAIQuota,initializeAIQuota,financialPolicy,reserveFinancial,reserveCapacity,reserveIndividual,readFinancialBudget,TEXT,QUALITY_TEXT,VISION,BASE};
