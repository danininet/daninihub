'use strict';
const {publicDomainEnabled}=require('./hostinger-assets.cjs');
const {createB2BD1}=require('./hostinger-b2b-d1.cjs');
const {createB2BR2,createB2BWorkflow}=require('./hostinger-b2b-services.cjs');
const {createHmac}=require('node:crypto');
const {createImportOSStore}=require('./importos-store.js');
const {createQaStorage}=require('./hostinger-b2b-qa-db.cjs');
const {createQaLock,createQaWorkflow}=require('./hostinger-b2b-qa-workflow.cjs');
const ORIGIN='https://daninihub.com';
const STAGING_ORIGIN='https://gleaming-orangered-crow-58.hostingersite.com';
const STAGING_HOST=new URL(STAGING_ORIGIN).hostname;
const UUID='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const casePath=new RegExp('^/api/case/'+UUID+'$');
const portalRead=new RegExp('^/portal/case/'+UUID+'$');
const portalWrite=new RegExp('^/portal/(?:approve|revise)/'+UUID+'$');
const required=['HOSTINGER_B2B_D1_READ_TOKEN','HOSTINGER_B2B_D1_WRITE_TOKEN','HOSTINGER_B2B_R2_READ_TOKEN','HOSTINGER_B2B_R2_WRITE_TOKEN','HOSTINGER_B2B_WORKFLOW_READ_TOKEN','HOSTINGER_B2B_WORKFLOW_WRITE_TOKEN','TOKEN_SECRET','RATE_SECRET','DIRECTOR_HMAC_SECRET','ACCESS_TEAM_DOMAIN','ACCESS_AUD','DIRECTOR_EMAIL','DANINI_TURNSTILE_SECRET','DANINI_TURNSTILE_SITEKEY','BREVO_API_KEY','DANINI_BREVO_SENDER','DANINI_NOTIFY_TO'];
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
function createQaServices(env){
 const {connectionOptions}=createImportOSStore({env});
 if(!connectionOptions)return null;
 const {createPool}=require('mysql2/promise');
 const options={...connectionOptions,connectTimeout:5000,queueLimit:16};
 const dataPool=createPool({...options,connectionLimit:5});
 const lockPool=createPool({...options,connectionLimit:3});
 return {storage:createQaStorage(dataPool),withLock:createQaLock(lockPool),
  close:()=>Promise.all([dataPool.end(),lockPool.end()])};
}
function createB2BContext(env,hostname,fetcher=globalThis.fetch,{qa,loadCore}={}){
 if(hostname===STAGING_HOST){
  return env.HOSTINGER_B2B_STAGING_NO_SEND_VERIFIED==='true'?createQaContext(env,qa,loadCore):null;
 }
 if(!publicDomainEnabled(env,true,hostname)||env.HOSTINGER_B2B_PUBLIC_ENABLED!=='true')return null;
 if(required.some(k=>typeof env[k]!=='string'||!env[k].trim()))return null;
 const tokens=required.slice(0,6).map(k=>env[k]);
 if(new Set(tokens).size!==6||tokens.includes(env.DANINI_PACKAGE_D1_READ_TOKEN))return null;
 if(['TOKEN_SECRET','RATE_SECRET','DIRECTOR_HMAC_SECRET'].some(k=>env[k].length<32))return null;
 if(!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(env.ACCESS_TEAM_DOMAIN))return null;
 const pair=(service)=>({readToken:env['HOSTINGER_B2B_'+service+'_READ_TOKEN'],writeToken:env['HOSTINGER_B2B_'+service+'_WRITE_TOKEN'],fetcher});
 // Only the shared handler's required configuration; no payment or AI credentials.
 return {
  ...Object.fromEntries(required.slice(6).map(k=>[k,env[k]])),
  SITE_ORIGIN:ORIGIN,B2B_ACTIVE:'true',
  RETENTION_DAYS:env.RETENTION_DAYS||'30',
  ...(env.HOSTINGER_B2B_PILOT_RECIPIENT?{MAIL_TEST_RECIPIENT:env.HOSTINGER_B2B_PILOT_RECIPIENT}:{}),
  DANINI_DB:createB2BD1(pair('D1')),
  DOCUMENTS:createB2BR2(pair('R2')),
  INTAKE_WORKFLOW:createB2BWorkflow(pair('WORKFLOW'))
 };
}
function mountHostingerB2B(app,express,env=process.env,loadCore=()=>require('./hostinger-b2b-core.cjs')){
 const qa=env.HOSTINGER_B2B_STAGING_NO_SEND_VERIFIED==='true'?createQaServices(env):null;
 const parse=express.raw({type:'application/json',limit:80000,inflate:false});
 app.use(async(req,res,next)=>{
  const method=routeMethod(req.path);
  if(!method)return next();
  const ctx=createB2BContext(env,req.hostname,globalThis.fetch,{qa,loadCore});
  if(!ctx)return next();
  res.set({'X-Robots-Tag':'noindex, nofollow','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer'});
  if(req.method!==method)return res.status(405).json({error:'method_not_allowed'});
  if(method==='POST'&&req.get('origin')&&req.get('origin')!==ctx.SITE_ORIGIN)return res.status(403).json({error:'invalid_origin'});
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
 return ()=>Boolean(createB2BContext(env,STAGING_HOST,globalThis.fetch,{qa,loadCore}));
}
module.exports={createQaContext,createQaServices,createB2BContext,routeMethod,mountHostingerB2B};
