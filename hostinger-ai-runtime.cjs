'use strict';
// Native Academy AI and site assistant, sharing the existing Academy workspace.
const {createHmac,randomBytes,timingSafeEqual}=require('node:crypto');
const {academyContext}=require('./hostinger-academy.cjs');
const {publicDomainEnabled}=require('./hostinger-assets.cjs');
const {createImportOSStore}=require('./importos-store.js');
const {initializeAcademy}=require('./hostinger-academy-db.cjs');
const {createWorkersAI,createAIQuota,initializeAIQuota,financialPolicy}=require('./hostinger-ai-provider.cjs');
const {createVehicleCounters}=require('./hostinger-vehicle-counters.cjs');
const ORIGIN='https://daninihub.com';
const TEST_HOST='gleaming-orangered-crow-58.hostingersite.com';
const ROUTES=new Map([
 ['/api/academy/documents/status',['GET','documents']],
 ['/api/academy/documents/analyze',['POST','documents']],
 ['/api/academy/ai/status',['GET','academy']],
 ['/api/academy/ai/review',['POST','academy']],
 ['/api/academy/assistant/status',['GET','assistant']],
 ['/api/academy/assistant/projects',['GET','assistant']],
 ['/api/academy/assistant/ask',['POST','assistant']],
 ['/api/assistant/status',['GET','assistant']],
 ['/api/assistant/projects',['GET','assistant']],
 ['/api/assistant/ask',['POST','assistant']],
 ['/api/vehicle-analysis',['POST','vehicle']]
]);
function aiContext(env,host){
 const staging=host===TEST_HOST;
 if(staging?env.HOSTINGER_AI_TEST_ENABLED!=='true':!publicDomainEnabled(env,true,host))return null;
 const academy=academyContext(env,host);
 if(!academy)return null;
 const policy=financialPolicy(env);
 const freeOnly=policy.mode==='free_only';
 const approved=freeOnly||(staging?env.HOSTINGER_AI_TEST_SPEND_APPROVED==='true':env.HOSTINGER_AI_SPEND_APPROVED==='true');
 const enabled=policy.mode!=='free_only_unverified'&&approved&&
  (staging?academy.env.ACADEMY_AUTH_ENABLED==='true':env.HOSTINGER_AI_PUBLIC_ENABLED==='true')&&
  env.HOSTINGER_AI_FINANCIAL_GUARD==='true'&&
  typeof env.HOSTINGER_WORKERS_AI_TOKEN==='string'&&!!env.HOSTINGER_WORKERS_AI_TOKEN.trim()&&
  !!env.DANINI_TURNSTILE_SITEKEY&&!!env.DANINI_TURNSTILE_SECRET;
 return {...academy.env,HOSTINGER_AI_TEST_CONTEXT:staging,ACADEMY_AI_ENABLED:enabled&&academy.env.ACADEMY_AUTH_ENABLED==='true'?'true':'false',
  DANINI_DOCUMENT_AI_PILOT:!freeOnly&&staging&&enabled&&env.HOSTINGER_AI_FINANCIAL_GUARD==='true'&&env.HOSTINGER_DOCUMENT_AI_TEST_ENABLED==='true'?'true':'false',
  DANINI_ACADEMY_AI_SPEND_APPROVED:enabled?'true':'false',
  DANINI_AI_LIVE_APPROVED:enabled?'true':'false',AI_ENABLED:enabled?'true':'false',
  DANINI_SITE_ASSISTANT_ENABLED:enabled&&(staging||env.HOSTINGER_SITE_ASSISTANT_ENABLED==='true')?'true':'false',
  // Conservative shared bucket until the trusted Hostinger proxy chain is verified.
  // Never use a client-supplied address for quotas or Turnstile remoteip.
  HOSTINGER_VEHICLE_ENABLED:enabled&&!staging&&env.HOSTINGER_VEHICLE_ANALYSIS_ENABLED==='true'?'true':'false',
  HOSTINGER_SHARED_RATE_KEY:staging?'hostinger-shared-test':'hostinger-shared-public'};
}
const VISITOR_COOKIE='__Host-danini_ai_visitor';
function visitorQuota(cookieHeader,secret){
 const sign=id=>createHmac('sha256',secret).update('danini-ai-visitor:'+id).digest('hex');
 const token=String(cookieHeader||'').split(';').map(value=>value.trim())
  .find(value=>value.startsWith(VISITOR_COOKIE+'='))?.slice(VISITOR_COOKIE.length+1);
 if(/^[a-f0-9]{32}\.[a-f0-9]{64}$/.test(token||'')){
  const [id,signature]=token.split('.');
  if(timingSafeEqual(Buffer.from(signature,'hex'),Buffer.from(sign(id),'hex')))return {key:'visitor:'+id};
 }
 const id=randomBytes(16).toString('hex');
 return {key:'visitor:'+id,cookie:VISITOR_COOKIE+'='+id+'.'+sign(id)+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=86400'};
}
function mountHostingerAI(app,express,env=process.env,deps={}){
 const {connectionOptions}=createImportOSStore({env});
 const connections=new Map();
 async function connect(production){
  if(!connectionOptions)throw Error('ai_database_required');
  if(!connections.has(production))connections.set(production,(async()=>{
   const pool=(deps.poolFactory||require('mysql2/promise').createPool)({...connectionOptions,connectTimeout:5000,connectionLimit:5,queueLimit:20});
   try{
    const db=await initializeAcademy(pool,production);
    await initializeAIQuota(pool);
    return {db,pool,vehicleCounters:createVehicleCounters(pool)};
   }catch(e){await pool.end().catch(()=>{});throw e;}
  })().catch(e=>{connections.delete(production);throw e;}));
  return connections.get(production);
 }
 const parse=express.raw({type:'application/json',limit:16384,inflate:false});
 const parseVehicle=express.raw({type:'application/json',limit:1500000,inflate:false});
 app.use(async(req,res,next)=>{
  const route=ROUTES.get(req.path);
  if(!route)return next();
  const context=aiContext(env,req.hostname);
  if(!context)return res.sendStatus(404);
  res.set({'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer'});
  const [method,kind]=route;
  const staging=context.HOSTINGER_AI_TEST_CONTEXT===true;
  // Test routes use the Academy cookie path only; no vehicle or public aliases.
  if(staging&&(kind==='vehicle'||!req.path.startsWith('/api/academy/')))return res.sendStatus(404);
  const origin=staging?context.SITE_ORIGIN:ORIGIN;
  if(req.method!==method)return res.status(405).json({error:'method_not_allowed'});
  if(method==='POST'&&req.get('origin')!==origin)return res.status(403).json({error:'invalid_origin'});
  const send=async()=>{
   try{
    const enabled=kind==='documents'?staging&&context.DANINI_DOCUMENT_AI_PILOT==='true':kind==='vehicle'?context.HOSTINGER_VEHICLE_ENABLED==='true':kind==='academy'?context.ACADEMY_AI_ENABLED==='true':context.DANINI_SITE_ASSISTANT_ENABLED==='true';
    if(!enabled){
     if(req.path.endsWith('/status'))return res.json({enabled:false,siteKey:null});
     return res.status(503).json({error:'ai_disabled'});
    }
    const headers=new Headers();
    for(const key of ['origin','content-type','content-length','cookie']){
     const value=req.get(key);if(value)headers.set(key,value);
    }
    if(kind==='vehicle')headers.set('cf-connecting-ip','hostinger-shared-public');
    const request=new Request(origin+req.path,{method,headers,...(method==='POST'?{body:req.body}:{})});
    const {db,pool,vehicleCounters}=await connect(!staging);
    // Every enabled test endpoint, including non-project prompts, requires an existing invited Academy session.
    if(staging){
     const {authenticate}=await import('./src/academy/auth.mjs');
     try{await authenticate(request,{...context,DANINI_DB:db});}
     catch(e){return res.status(e.status===401?401:503).json({error:e.status===401?'login_required':'test_auth_unavailable'});}
    }
    let identity;
    if(staging&&kind!=='vehicle'&&method==='POST'){
     const {authenticate}=await import('./src/academy/auth.mjs');
     const actor=await authenticate(request,{...context,DANINI_DB:db});
     const digest=createHmac('sha256',context.DANINI_TURNSTILE_SECRET).update('danini-ai-account:'+actor.userId).digest('hex');
     identity={key:'account:'+digest.slice(0,48)};
    }
    if(!staging&&method==='POST'){
     const cookie=headers.get('cookie');
     const {authenticate,COOKIE}=await import('./src/academy/auth.mjs');
     if(cookie?.split(';').some(value=>value.trim().startsWith(COOKIE+'='))){
      try{
       const actor=await authenticate(request,{...context,DANINI_DB:db});
       const digest=createHmac('sha256',context.DANINI_TURNSTILE_SECRET).update('danini-ai-account:'+actor.userId).digest('hex');
       identity={key:'account:'+digest.slice(0,48)};
      }catch(e){if(e.status!==401)throw e;}
     }
     identity??=visitorQuota(cookie,context.DANINI_TURNSTILE_SECRET);
    }
    const scope=kind==='vehicle'?'vehicle':'academy';
    const heavy=kind==='vehicle'||kind==='documents';
    const ai=method==='POST'?createWorkersAI({token:env.HOSTINGER_WORKERS_AI_TOKEN,allowQuality:staging&&scope==='academy',reserve:createAIQuota(pool,scope,scope==='vehicle'?{text:20,vision:6}:{text:8,vision:0},financialPolicy(env),{key:identity?.key,heavy})}):{run:async()=>{throw Error('ai_read_only')}};
    const handler=kind==='documents'?(await import('./src/academy/document-analysis.mjs')).documentAnalysisRoute:kind==='vehicle'?(await import('./workers/danini-vehicle-analysis.mjs')).handleVehicleAnalysis:kind==='academy'?(await import('./workers/danini-academy-ai.mjs')).academyAiRoute:(await import('./workers/danini-site-assistant.mjs')).siteAssistantRoute;
    const response=await handler(request,{...context,DANINI_DB:db,HOSTINGER_VISITOR_RATE_KEY:identity?.key,AI:ai,...(kind==='vehicle'?{PARTNERS:vehicleCounters}: {})});
    res.set(Object.fromEntries(response.headers));
    if(identity?.cookie)res.append('Set-Cookie',identity.cookie);
    return res.status(response.status).send(await response.text());
   }catch{return res.status(503).json({error:'ai_service_unavailable'});}
  };
  if(method==='POST')return (kind==='vehicle'?parseVehicle:parse)(req,res,e=>e?res.status(e.status===413?413:400).json({error:'invalid_body'}):send());
  return send();
 });
}
module.exports={aiContext,mountHostingerAI,ROUTES,visitorQuota};
