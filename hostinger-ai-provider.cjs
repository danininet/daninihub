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
// Dormant AUTO-CHECK OpenRouter adapter: no runtime route or automatic fallback.
// Only enum facts are eligible, never raw listings, amounts, identity or answers.
// Even a valid real provider response remains an analysis candidate, not an order,
// not a paid entitlement and never a MOCK report.
const OR_ENDPOINT='https://openrouter.ai/api/v1/chat/completions';
const OR_MODEL='openrouter/free';
const OR_MAX_PROMPT_TOKENS=4096,OR_MAX_COMPLETION_TOKENS=350;
const isFreeOpenRouterModel=model=>typeof model==='string'&&model.length<=160&&/^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+:free$/.test(model);
const OR_FIELDS=['documents','seller','condition','costs'];
const OR_SECTORS=new Set(require('./docs/launch/autodanini-de/sectors.cjs').map(s=>s.id));
const exactKeys=(v,ks)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
function createOpenRouterAutoCheck({token,approved=false,reserve,fetcher=globalThis.fetch}={}){
 if(approved!==true||typeof token!=='string'||!token.trim()||typeof reserve!=='function'||typeof fetcher!=='function')throw Error('ai_not_configured');
 return {async suggest(facts){
  if((!exactKeys(facts,['language','fields','budgetOver'])&&!exactKeys(facts,['language','fields','budgetOver','sector']))||(Object.hasOwn(facts,'sector')&&!OR_SECTORS.has(facts.sector))||!['de','sr'].includes(facts.language)||typeof facts.budgetOver!=='boolean'||!exactKeys(facts.fields,OR_FIELDS)||OR_FIELDS.some(k=>!['unknown','customer_claim'].includes(facts.fields[k])))throw Error('ai_invalid_input');
  // Copy the validated enum values; never spread caller-supplied request options.
  const safe={language:facts.language,fields:Object.fromEntries(OR_FIELDS.map(k=>[k,facts.fields[k]])),budgetOver:facts.budgetOver,...(Object.hasOwn(facts,'sector')?{sector:facts.sector}:{})};
  const schema={type:'object',additionalProperties:false,required:['language','questions'],properties:{
   language:{type:'string',enum:[safe.language]},questions:{type:'array',minItems:1,maxItems:3,items:{type:'object',additionalProperties:false,required:['field','text'],properties:{field:{type:'string',enum:OR_FIELDS},text:{type:'string',maxLength:250}}}}
  }};
  const body=JSON.stringify({model:OR_MODEL,messages:[{role:'system',content:'Formulate up to 3 concise questions in the requested language (sr Latin or de). Prioritize over-budget costs and unknown evidence. If a sector is supplied, use relevant vocabulary for that type of purchase without inventing facts. Customer claims are unverified. Never assert a vehicle fact, invent a cost, give legal advice, or contact anyone. Return strict JSON only.'},{role:'user',content:JSON.stringify(safe)}],max_tokens:OR_MAX_COMPLETION_TOKENS,stream:false,temperature:0.1,response_format:{type:'json_schema',json_schema:{name:'autocheck_questions',strict:true,schema}},provider:{allow_fallbacks:false,require_parameters:true,data_collection:'deny',zdr:true,max_price:{prompt:0,completion:0}}});
  if(!await reserve())throw Error('ai_budget_unavailable_or_exhausted');
  const response=await fetcher(OR_ENDPOINT,{method:'POST',headers:{Authorization:'Bearer '+token,'content-type':'application/json'},body,redirect:'error',signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw Error('ai_provider_unavailable');
  const reader=response.body?.getReader();if(!reader)throw Error('ai_invalid_response');
  const chunks=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>65536){await reader.cancel();throw Error('ai_response_limit');}chunks.push(Buffer.from(value));}}finally{reader.releaseLock();}
  const data=JSON.parse(Buffer.concat(chunks).toString('utf8')),choice=data.choices?.[0],usage=data.usage;
  if(!isFreeOpenRouterModel(data.model)||!usage||usage.cost!==0||![usage.prompt_tokens,usage.completion_tokens].every(n=>Number.isSafeInteger(n)&&n>=0)||usage.prompt_tokens<1||usage.prompt_tokens>OR_MAX_PROMPT_TOKENS||usage.completion_tokens<1||usage.completion_tokens>OR_MAX_COMPLETION_TOKENS||!Array.isArray(data.choices)||data.choices.length!==1||choice?.finish_reason!=='stop'||typeof choice.message?.content!=='string'||choice.message.tool_calls?.length)throw Error('ai_invalid_response');
  const output=JSON.parse(choice.message.content);
  if(!exactKeys(output,['language','questions'])||output.language!==safe.language||!Array.isArray(output.questions)||output.questions.length<1||output.questions.length>3)throw Error('ai_invalid_response');
  const seen=new Set(),questions=output.questions.map(q=>{
   if(!exactKeys(q,['field','text'])||!OR_FIELDS.includes(q.field)||seen.has(q.field)||typeof q.text!=='string'||!q.text.trim()||q.text.length>250||/[\x00-\x1f\x7f]/.test(q.text))throw Error('ai_invalid_response');
   seen.add(q.field);return {field:q.field,text:q.text.trim()};
  });
  return {mode:'AI_CANDIDATE',language:safe.language,questions,model:data.model,usage:{cost:0,promptTokens:usage.prompt_tokens,completionTokens:usage.completion_tokens}};
 }};
}
// Existing InnoDB quota table, existing shared free request bucket and account
// heavy quota. Explicitly approved only; provider max_price=0 independently
// guards spend. No bypass to paid policies. Not attached to any runtime route.
function createOpenRouterAutoCheckQuota(pool,{approved=false,identity,limit=8}={}){
 if(approved!==true||!/^account:[a-f0-9]{48}$/.test(identity||'')||!Number.isInteger(limit)||limit<1||limit>8)throw Error('ai_quota_invalid');
 return async()=>{
  const conn=await pool.getConnection();
  try{
   await conn.beginTransaction();
   const now=new Date();
   if(!await reserveIndividual(conn,identity,true,now)||!await reserveFreeRequest(conn,TEXT,{requestLimit:limit},now)){await conn.rollback();return false;}
   await conn.commit();return true;
  }catch(e){try{await conn.rollback()}catch{}throw e;}finally{conn.release();}
 };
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
module.exports={createOpenRouterAutoCheck,createOpenRouterAutoCheckQuota,freeBucket,createWorkersAI,createAIQuota,initializeAIQuota,financialPolicy,reserveFinancial,reserveCapacity,reserveIndividual,readFinancialBudget,TEXT,QUALITY_TEXT,VISION,BASE};
