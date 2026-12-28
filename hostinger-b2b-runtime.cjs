'use strict';
const {publicDomainEnabled}=require('./hostinger-assets.cjs');
const {createHmac}=require('node:crypto');
const {createImportOSStore}=require('./importos-store.js');
const {createStorage}=require('./hostinger-b2b-qa-db.cjs');
const {createQaLock,createQaWorkflow}=require('./hostinger-b2b-qa-workflow.cjs');
const ORIGIN='https://daninihub.com';
const STAGING_ORIGIN='https://gleaming-orangered-crow-58.hostingersite.com';
const STAGING_HOST=new URL(STAGING_ORIGIN).hostname;
const UUID='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const casePath=new RegExp('^/api/case/'+UUID+'$');
const portalRead=new RegExp('^/portal/case/'+UUID+'$');
const portalWrite=new RegExp('^/portal/(?:approve|revise)/'+UUID+'$');
const required=['TOKEN_SECRET','RATE_SECRET','DIRECTOR_HMAC_SECRET','DANINI_TURNSTILE_SECRET','DANINI_TURNSTILE_SITEKEY','BREVO_API_KEY','DANINI_BREVO_SENDER','DANINI_NOTIFY_TO'];
const validAddress=value=>typeof value==='string'&&value.length<=254&&/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(value);
function routeMethod(path){
 if(['/api/health','/api/tenant-config','/portal','/portal/','/portal/cases'].includes(path)||casePath.test(path)||portalRead.test(path))return 'GET';
 if(path==='/api/intake'||portalWrite.test(path))return 'POST';
 return null;
}
function createQaContext(env,qa,loadCore){
 if(!qa||!loadCore)return null;
 const recipient=env.MAIL_TEST_RECIPIENT?.trim().toLowerCase();
 const address=/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
 if(!address.test(recipient||'')||!address.test(env.DANINI_BREVO_SENDER||'')||
   !env.DANINI_TURNSTILE_SECRET||!env.DANINI_TURNSTILE_SITEKEY||
   typeof env.DIRECTOR_HMAC_SECRET!=='string'||env.DIRECTOR_HMAC_SECRET.length<32)return null;
 const derive=purpose=>createHmac('sha256',env.DIRECTOR_HMAC_SECRET).update('danini:hostinger:b2b:qa:'+purpose).digest('hex');
 const context={
  SITE_ORIGIN:STAGING_ORIGIN,B2B_ACTIVE:'true',B2B_QA_NO_SEND:'true',AI_ENABLED:'false',
  MAIL_TEST_RECIPIENT:recipient,DANINI_NOTIFY_TO:recipient,DANINI_BREVO_SENDER:env.DANINI_BREVO_SENDER,
  DANINI_TURNSTILE_SECRET:env.DANINI_TURNSTILE_SECRET,DANINI_TURNSTILE_SITEKEY:env.DANINI_TURNSTILE_SITEKEY,
  TOKEN_SECRET:derive('case'),RATE_SECRET:derive('rate'),DIRECTOR_HMAC_SECRET:derive('director'),
  DANINI_DB:qa.storage.db,DOCUMENTS:qa.storage.documents
 };
 context.INTAKE_WORKFLOW=createQaWorkflow(context,qa.withLock,loadCore);
 return context;
}
function createServices(env,production=false){
 const {connectionOptions}=createImportOSStore({env});
 if(!connectionOptions)return null;
 const {createPool}=require('mysql2/promise');
 const options={...connectionOptions,connectTimeout:5000,queueLimit:16};
 const dataPool=createPool({...options,connectionLimit:5});
 const lockPool=createPool({...options,connectionLimit:3});
 return {pool:dataPool,storage:createStorage(dataPool,production),withLock:createQaLock(lockPool,production),
  close:()=>Promise.all([dataPool.end(),lockPool.end()])};
}
function createB2BContext(env,hostname,{qa,production,loadCore}={}){
 if(hostname===STAGING_HOST){
  return env.HOSTINGER_B2B_STAGING_NO_SEND_VERIFIED==='true'?createQaContext(env,qa,loadCore):null;
 }
 if(!publicDomainEnabled(env,true,hostname)||env.HOSTINGER_B2B_PUBLIC_ENABLED!=='true'||!production||!loadCore)return null;
 if(required.some(k=>typeof env[k]!=='string'||!env[k].trim()))return null;
 const keys=[env.TOKEN_SECRET,env.RATE_SECRET,env.DIRECTOR_HMAC_SECRET];
 if(keys.some(key=>key.trim().length<32)||new Set(keys).size!==3)return null;
 if(!validAddress(env.DANINI_BREVO_SENDER)||!validAddress(env.DANINI_NOTIFY_TO))return null;
 const access=env.ACCESS_TEAM_DOMAIN||env.ACCESS_AUD||env.DIRECTOR_EMAIL;
 if(access&&(!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(env.ACCESS_TEAM_DOMAIN||'')||
    !env.ACCESS_AUD?.trim()||!validAddress(env.DIRECTOR_EMAIL)))return null;
 const context={
  ...Object.fromEntries(required.filter(key=>key!=='BREVO_API_KEY').map(key=>[key,env[key]])),
  ...(access?{ACCESS_TEAM_DOMAIN:env.ACCESS_TEAM_DOMAIN,ACCESS_AUD:env.ACCESS_AUD,DIRECTOR_EMAIL:env.DIRECTOR_EMAIL}:{}),
  SITE_ORIGIN:ORIGIN,B2B_ACTIVE:'true',B2B_DELIVERY_HOLD:'true',AI_ENABLED:'false',
  RETENTION_DAYS:env.RETENTION_DAYS||'30',
  DANINI_DB:production.storage.db,DOCUMENTS:production.storage.documents,B2B_ATOMIC:production.storage.atomic
 };
 context.INTAKE_WORKFLOW=createQaWorkflow(context,production.withLock,loadCore);
 return context;
}
function mountHostingerB2B(app,express,env=process.env,loadCore=()=>require('./hostinger-b2b-core.cjs')){
 const qa=env.HOSTINGER_B2B_STAGING_NO_SEND_VERIFIED==='true'?createServices(env):null;
 const production=env.HOSTINGER_B2B_PUBLIC_ENABLED==='true'?createServices(env,true):null;
 const bindings={qa,production,loadCore};
 const parse=express.raw({type:'application/json',limit:80000,inflate:false});
 app.use(async(req,res,next)=>{
  const method=routeMethod(req.path);
  if(!method)return next();
  const ctx=createB2BContext(env,req.hostname,bindings);
  if(!ctx)return next();
  res.set({'X-Robots-Tag':'noindex, nofollow','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer'});
  if(req.method!==method)return res.status(405).json({error:'method_not_allowed'});
  if(method==='POST'&&req.get('origin')!==ctx.SITE_ORIGIN)return res.status(403).json({error:'invalid_origin'});
  const send=async()=>{
   try{
    const headers=new Headers();
    for(const key of ['origin','content-type','content-length','authorization','idempotency-key','cf-access-jwt-assertion','x-danini-signature','x-danini-timestamp','x-danini-nonce']){
     const value=req.get(key);if(value)headers.set(key,value);
    }
    // Do not trust forwarded IP headers from arbitrary clients. Shared fallback
    // rate limit is conservative until the Hostinger proxy chain is verified.
    const request=new Request(ctx.SITE_ORIGIN+req.path,{method,headers,...(method==='POST'?{body:req.body}:{})});
    const response=await loadCore().handleRequest(request,ctx);
    res.set(Object.fromEntries(response.headers));
    return res.status(response.status).send(await response.text());
   }catch{return res.status(503).json({error:'b2b_service_unavailable'});}
  };
  if(method==='POST')return parse(req,res,error=>error?res.status(error.status===413?413:400).json({error:'invalid_body'}):send());
  return send();
 });
 return ()=>Boolean(createB2BContext(env,STAGING_HOST,bindings));
}
module.exports={createQaContext,createQaServices:createServices,createServices,createB2BContext,routeMethod,mountHostingerB2B};
