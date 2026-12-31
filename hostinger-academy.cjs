'use strict';

const { createImportOSStore } = require('./importos-store.js');
const { initializeAcademy, academyTableScope } = require('./hostinger-academy-db.cjs');
const { stageConfig, createStageDependencies, sendStageResponse } = require('./hostinger-autocheck-stage.cjs');
const { stageRfqCreditConfig, createRfqCreditStageDependencies } = require('./hostinger-rfq-credit-stage.cjs');
const { stageStarterPackConfig, createStarterPackStageDependencies } = require('./hostinger-starter-pack-stage.cjs');
const {sandboxConnection,commerceRequestContext}=require('./hostinger-commerce-qa.cjs');
const {officeConfig,teamConfig,membershipConfig}=require('./hostinger-membership.cjs');
const HOST = 'gleaming-orangered-crow-58.hostingersite.com';
const ORIGIN = 'https://' + HOST;

const { publicDomainEnabled } = require('./hostinger-assets.cjs');
const validEmail = value => typeof value === 'string' && value.length <= 254 && /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(value);

function academyContext(env, hostname) {
  const staging = hostname === HOST;
  if (!staging && !publicDomainEnabled(env, true, hostname)) return null;
  const origin = staging ? ORIGIN : 'https://daninihub.com';
  const recipients = String(staging ? env.MAIL_TEST_RECIPIENT || '' : env.HOSTINGER_ACADEMY_PUBLIC_INVITES || '').split(',').map(v=>v.trim().toLowerCase()).filter(validEmail);
  const secret = staging ? env.ACADEMY_AUTH_SECRET : env.HOSTINGER_ACADEMY_PUBLIC_SECRET;
  const publicRegistration=!staging && hostname==='daninihub.com' && env.HOSTINGER_COMMERCE_LIVE_ENABLED==='true' && env.HOSTINGER_COMMERCE_PUBLIC_REGISTRATION_APPROVED==='true' && env.HOSTINGER_COMMERCE_LEGAL_APPROVED==='true';
  const enabled = (staging ? env.HOSTINGER_ACADEMY_TEST_ENABLED : env.HOSTINGER_ACADEMY_PUBLIC_ENABLED) === 'true' &&
    (publicRegistration || recipients.length > 0) && typeof secret === 'string' && secret.length >= 48 &&
    (staging || secret !== env.ACADEMY_AUTH_SECRET);
  return {production: !staging, hostname, origin, env: {
    ACADEMY_AUTH_ENABLED: enabled ? 'true' : 'false',
    // RFQ remains off unless separately approved; staging and live are independent.
    ACADEMY_RFQ_ENABLED: (staging ? env.HOSTINGER_RFQ_TEST_ENABLED : env.HOSTINGER_RFQ_PUBLIC_ENABLED) === 'true' ? 'true' : 'false',
    ACADEMY_BUSINESS_PRO_ENABLED: staging && env.HOSTINGER_RFQ_TEST_ENABLED === 'true' && env.HOSTINGER_BUSINESS_PRO_TEST_ENABLED === 'true' ? 'true' : 'false',
    ACADEMY_OFFICE_ENTITLEMENT_ENABLED: publicRegistration && env.HOSTINGER_BUSINESS_PRO_LIVE_APPROVED==='true' ? 'true':'false',
    ACADEMY_OFFICE_PRICE: env.HOSTINGER_BUSINESS_PRO_STRIPE_LIVE_PRICE,
    ACADEMY_OFFICE_ACCOUNT: env.HOSTINGER_BUSINESS_PRO_STRIPE_LIVE_ACCOUNT,
    ACADEMY_INVITE_ONLY: publicRegistration ? 'false' : 'true',
    ACADEMY_PUBLIC_REGISTRATION_APPROVED: publicRegistration ? 'true':'false',
    ACADEMY_AUTH_SECRET: secret,
    MAIL_TEST_RECIPIENTS: recipients.join(','),
    SITE_ORIGIN: origin,
    // OTP delivery is invite-only, request-triggered, and independent of Business/B2B mail.
    BREVO_API_KEY: staging || env.HOSTINGER_ACADEMY_OTP_APPROVED === 'true' ? env.BREVO_API_KEY : undefined,
    DANINI_BREVO_SENDER: env.DANINI_BREVO_SENDER,
    DANINI_TURNSTILE_SITEKEY: env.DANINI_TURNSTILE_SITEKEY,
    DANINI_TURNSTILE_SECRET: env.DANINI_TURNSTILE_SECRET
  }};
}

function mountHostingerAcademy(app, express, env = process.env) {
  const { connectionOptions } = createImportOSStore({ env });
  async function connect(production) {
    const pool = require('mysql2/promise').createPool({
      ...connectionOptions, connectTimeout: 5000, connectionLimit: 5, queueLimit: 20
    });
    try {
      return { db: await initializeAcademy(pool, production), pool: academyTableScope(pool,production) };
    } catch (error) {
      await pool.end().catch(() => {});
      throw error;
    }
  }
  let contractService;
  const confirmationFor=async(pool,mode)=>{if(mode!=='live')return undefined;if(!contractService)contractService=Promise.all([import('./src/academy/contract-confirmation.mjs'),import('./src/academy/contract-settlement.mjs')]).then(async([m,v])=>({...await m.liveConfirmation(pool,env),settlement:await v.liveSettlement(pool,env)})).catch(e=>{contractService=null;throw e;});return contractService;};
  const databases = new Map();
  const getConnection = production => {
    if (!databases.has(production)) databases.set(production, connect(production).catch(error => { databases.delete(production); throw error; }));
    return databases.get(production);
  };
  const parseBody = express.raw({ type: 'application/json', limit: 15000, inflate: false });
  // Consumer contract declarations: independent of login and sale readiness.
  // No charge, refund or subscription mutation here; a declaration is durably
  // recorded before either transactional acknowledgement is attempted.
  let rightsInit;
  app.all(/^\/api\/academy\/contract-rights\/(?:config|request)$/, (req,res,next)=>{
    if(req.hostname!=='daninihub.com'||env.HOSTINGER_COMMERCE_RIGHTS_ENABLED!=='true'||!connectionOptions)return res.sendStatus(404);
    if(!['GET','POST'].includes(req.method))return res.sendStatus(405);
    if(req.method==='POST'&&req.get('origin')!=='https://daninihub.com')return res.status(403).json({error:'invalid_origin'});
    if(req.method==='GET')return next();
    return parseBody(req,res,error=>error?res.sendStatus(error.status===413?413:400):next());
  },async(req,res)=>{
    try{
      const rights=await import('./src/academy/contract-rights.mjs');
      if(!rights.rightsConfigured(env))return res.sendStatus(404);
      const {pool}=await getConnection(true);
      if(!rightsInit)rightsInit=pool.execute(rights.rightsSchema).catch(e=>{rightsInit=null;throw e;});
      await rightsInit;
      const headers=new Headers();for(const name of ['origin','content-type','content-length']){const value=req.get(name);if(value)headers.set(name,value);}
      const request=new Request('https://daninihub.com'+req.path,{method:req.method,headers,...(req.method==='POST'?{body:req.body}:{})});
      const response=await rights.contractRightsRoute(request,env,{store:rights.rightsStore(pool,env.HOSTINGER_ACADEMY_PUBLIC_SECRET),send:rights.makeRightsMailer(env),ip:req.ip});
      res.set(Object.fromEntries(response.headers));
      return res.status(response.status).send(await response.text());
    }catch{return res.status(503).json({error:'temporarily_unavailable'});}
  });

  const send = async (req, res) => {
    const ctx = academyContext(env, req.hostname);
    if (!ctx) return res.sendStatus(404);
    const academyEnv = ctx.env;
    try {
      const { academyRoute } = await import('./src/academy/routes.mjs');
      const { isConfigured } = await import('./src/academy/auth.mjs');
      if (!connectionOptions || !isConfigured({ ...academyEnv, DANINI_DB: true })) {
        return res.status(404).json({ error: 'not_found' });
      }
      const headers = new Headers();
      for (const name of ['origin', 'content-type', 'content-length', 'cookie']) {
        const value = req.get(name);
        if (value) headers.set(name, value);
      }
      if(typeof req.ip==='string')headers.set('cf-connecting-ip',req.ip);
      const method = req.method === 'HEAD' ? 'GET' : req.method;
      const request = new Request(ctx.origin + req.path, { method, headers, ...(['GET','HEAD'].includes(method) ? {} : {body: req.body}) });
      const { db,pool } = await getConnection(ctx.production);
      let officeVerify,membershipDeleteAllowed,teamAccess;const office=officeConfig(env,ctx);
      if(ctx.production&&req.path==='/api/academy/account'&&method==='DELETE'){membershipDeleteAllowed=async actor=>{const [rows]=await pool.execute('SELECT sku,subscription_id,session_id FROM academy_membership_orders WHERE owner_user_id=?',[actor.userId]);if(!rows.length)return true; const Stripe=require('stripe');for(const row of rows){const plan=membershipConfig(env,ctx,row.sku);if(!plan)return false;const stripe=new Stripe(plan.secret,{timeout:10000,maxNetworkRetries:0});if(row.subscription_id){const sub=await stripe.subscriptions.retrieve(row.subscription_id);if(sub.metadata?.owner_id!==actor.userId||sub.livemode!==true||!(['canceled','incomplete_expired'].includes(sub.status)))return false;}else if(row.session_id){const session=await stripe.checkout.sessions.retrieve(row.session_id);if(session.metadata?.owner_id!==actor.userId||session.livemode!==true||session.status!=='expired')return false;}else return false;}return true;};}
      if(office&&req.path==='/api/academy/rfq'){const {membershipStore}=await import('./src/academy/membership.mjs');const {freshOfficeEntitlement}=await import('./src/academy/membership-route.mjs');const Stripe=require('stripe');const stripe=new Stripe(office.secret,{timeout:10000,maxNetworkRetries:0});officeVerify=async actor=>freshOfficeEntitlement(membershipStore(pool,office.config,await confirmationFor(pool,'live')),stripe,office.config,actor);}
      const team=teamConfig(env,ctx);
      if(team&&req.path.startsWith('/api/academy/team/')){const {membershipStore}=await import('./src/academy/membership.mjs');const {freshOfficeEntitlement}=await import('./src/academy/membership-route.mjs');const {createTeamAccess}=await import('./src/academy/team-access.mjs');const Stripe=require('stripe'),stripe=new Stripe(team.secret,{timeout:10000,maxNetworkRetries:0});teamAccess=createTeamAccess(pool,{seats:team.config.seats,verifyOwner:async owner=>freshOfficeEntitlement(membershipStore(pool,team.config,await confirmationFor(pool,'live')),stripe,team.config,{authenticated:true,userId:owner})});}
      const response = await academyRoute(request, { ...academyEnv, DANINI_DB: db, ACADEMY_OFFICE_VERIFY:officeVerify, ACADEMY_MEMBERSHIP_DELETE_ALLOWED:membershipDeleteAllowed, ACADEMY_TEAM_ACCESS:teamAccess });
      res.set(Object.fromEntries(response.headers));
      return res.status(response.status).send(await response.text());
    } catch {
      return res.status(503).json({ error: 'academy_service_unavailable' });
    }
  };
  // AUTO-CHECK sandbox paths are a strict subset and are off by default.
  // Existing Academy routes/production data remain unchanged.
  // Cache by the verified host, never share public QA and separate staging config.
  const stageDependencies=new Map();
  const depsFor=(cache,key,make)=>{if(!cache.has(key))cache.set(key,make().catch(e=>{cache.delete(key);throw e;}));return cache.get(key);};
  const autoCheckWebhook = '/api/academy/autocheck/webhook';
  const parseRawHook = express.raw({type:'application/json',limit:100000,inflate:false});
  const autoCheckSend = async(req,res) => {
    const ctx=commerceRequestContext(academyContext(env,req.hostname),req.query),s=stageConfig(env,ctx);
    if(!s||!connectionOptions)return res.sendStatus(404);
    try {
      const {autoCheckSandboxRoute}=await import('./src/academy/autocheck-sandbox-route.mjs');
      const {isConfigured}=await import('./src/academy/auth.mjs');
      if(!isConfigured({...ctx.env,DANINI_DB:true}))return res.sendStatus(404);
      const {db,pool}=await sandboxConnection(ctx,s.config,req,getConnection);
      const productDependencies=await depsFor(stageDependencies,ctx.origin+'|'+s.config.mode,async()=>createStageDependencies(pool,s,await confirmationFor(pool,s.config.mode)));
      const headers=new Headers();
      for(const name of ['origin','content-type','content-length','cookie','stripe-signature']){
        const value=req.get(name);if(value)headers.set(name,value);
      }
      const request=new Request(ctx.origin+req.path,{method:req.method,headers,...(req.method==='POST'?{body:req.body}:{})});
      const response=await autoCheckSandboxRoute(request,{...ctx.env,DANINI_DB:db},productDependencies);
      return sendStageResponse(res,response);
    } catch(e){if(e.code==='commerce_qa_not_found')return res.sendStatus(404);return res.status(503).json({error:'autocheck_service_unavailable'});}
  };
  app.all(/^\/api\/academy\/autocheck\/(?:public-config|config|orders(?:\/[0-9a-f-]{36}(?:\/(?:checkout|download|candidate|candidate-pdf|generate-candidate))?)?|webhook)$/, (req,res,next)=>{
    const ctx=commerceRequestContext(academyContext(env,req.hostname),req.query);
    if(!stageConfig(env,ctx))return res.sendStatus(404);
    const hook=req.path===autoCheckWebhook;
    if(hook&&req.method!=='POST'||!hook&&!['GET','POST'].includes(req.method))return res.sendStatus(405);
    if(!hook&&req.method==='POST'&&req.get('origin')!==ctx.origin)return res.status(403).json({error:'invalid_origin'});
    const parser=hook?parseRawHook:parseBody;
    return parser(req,res,error=>error?res.status(error.status===413?413:400).json({error:error.status===413?'too_large':'invalid_body'}):next());
  }, autoCheckSend);
  // The actual Starter Pack has a separate opt-in SKU, not a second database,
  // identity system, billing provider or public commerce path.
  const starterPackDependencies=new Map();
  const packageSku=path=>({'starter-pack':'ACADEMY-STARTER','auto-kit-sr':'AUTO-KIT-SR','auto-kit-de':'AUTO-KIT-DE','digitalna-prodaja-lokacije':'DPL-SR'})[path.split('/')[3]];
  const starterPackSend=async(req,res)=>{
    const ctx=commerceRequestContext(academyContext(env,req.hostname),req.query),s=stageStarterPackConfig(env,ctx,packageSku(req.path));
    if(!s||!connectionOptions)return res.sendStatus(404);
    try{
      const {isConfigured}=await import('./src/academy/auth.mjs');
      if(!isConfigured({...ctx.env,DANINI_DB:true}))return res.sendStatus(404);
      const {db,pool}=await sandboxConnection(ctx,s.config,req,getConnection);
      const productDependencies=await depsFor(starterPackDependencies,ctx.origin+'|'+s.config.mode+'|'+s.config.sku,async()=>createStarterPackStageDependencies(pool,s,await confirmationFor(pool,s.config.mode)));
      const {starterPackSandboxRoute}=await import('./src/academy/starter-pack-sandbox-route.mjs');
      const headers=new Headers();
      for(const name of ['origin','content-type','content-length','cookie','stripe-signature']){
        const value=req.get(name);if(value)headers.set(name,value);
      }
      const request=new Request(ctx.origin+req.path,{method:req.method,headers,...(req.method==='POST'?{body:req.body}:{})});
      const response=await starterPackSandboxRoute(request,{...ctx.env,DANINI_DB:db},productDependencies);
      return sendStageResponse(res,response);
    }catch(e){if(e.code==='commerce_qa_not_found')return res.sendStatus(404);return res.status(503).json({error:'starter_pack_unavailable'});}
  };
  app.all(/^\/api\/academy\/(?:starter-pack|auto-kit-sr|auto-kit-de|digitalna-prodaja-lokacije)\/(?:public-config|config|orders(?:\/[0-9a-f-]{36}(?:\/(?:checkout|download))?)?|webhook)$/, (req,res,next)=>{
    const ctx=commerceRequestContext(academyContext(env,req.hostname),req.query);
    if(!stageStarterPackConfig(env,ctx,packageSku(req.path)))return res.sendStatus(404);
    const hook=req.path.endsWith('/webhook');
    if(hook&&req.method!=='POST'||!hook&&!['GET','POST'].includes(req.method))return res.sendStatus(405);
    if(!hook&&req.method==='POST'&&req.get('origin')!==ctx.origin)return res.status(403).json({error:'invalid_origin'});
    const parser=hook?parseRawHook:parseBody;
    return parser(req,res,error=>error?res.status(error.status===413?413:400).json({error:error.status===413?'too_large':'invalid_body'}):next());
  },starterPackSend);
  // RFQ-10 uses the same Academy session, Stripe proof and private order ledger.
  const rfqCreditDependencies=new Map();
  const rfqCreditSend=async(req,res)=>{
    const ctx=commerceRequestContext(academyContext(env,req.hostname),req.query),s=stageRfqCreditConfig(env,ctx);
    if(!s||!connectionOptions)return res.sendStatus(404);
    try{
      const {isConfigured}=await import('./src/academy/auth.mjs');
      if(!isConfigured({...ctx.env,DANINI_DB:true}))return res.sendStatus(404);
      const {db,pool}=await sandboxConnection(ctx,s.config,req,getConnection);
      const productDependencies=await depsFor(rfqCreditDependencies,ctx.origin+'|'+s.config.mode,async()=>createRfqCreditStageDependencies(pool,s,await confirmationFor(pool,s.config.mode)));
      const {rfqCreditSandboxRoute}=await import('./src/academy/rfq-credit-sandbox-route.mjs');
      const headers=new Headers();
      for(const name of ['origin','content-type','content-length','cookie','stripe-signature']){
        const value=req.get(name);if(value)headers.set(name,value);
      }
      const request=new Request(ctx.origin+req.path,{method:req.method,headers,...(req.method==='POST'?{body:req.body}:{})});
      return sendStageResponse(res,await rfqCreditSandboxRoute(request,{...ctx.env,DANINI_DB:db},productDependencies));
    }catch(e){if(e.code==='commerce_qa_not_found')return res.sendStatus(404);const code=typeof e?.code==='string'&&/^(?:ER_[A-Z_]+|[a-z_]{3,80}|ERR_[A-Z_]+|E[A-Z]{2,20})$/.test(e.code)?e.code:'unclassified';console.error(JSON.stringify({event:'rfq_credit_runtime_error',code,errno:Number.isSafeInteger(e?.errno)?e.errno:undefined,kind:typeof e?.name==='string'&&/^[A-Za-z]{1,30}$/.test(e.name)?e.name:'Error'}));return res.status(503).json({error:'rfq_credit_unavailable'});}
  };
  app.all(/^\/api\/academy\/rfq-credit\/(?:public-config|config|run|orders(?:\/[0-9a-f-]{36}(?:\/checkout)?)?|webhook)$/, (req,res,next)=>{
    const ctx=commerceRequestContext(academyContext(env,req.hostname),req.query);
    if(!stageRfqCreditConfig(env,ctx))return res.sendStatus(404);
    const hook=req.path==='/api/academy/rfq-credit/webhook';
    if(hook&&req.method!=='POST'||!hook&&!['GET','POST'].includes(req.method))return res.sendStatus(405);
    if(!hook&&req.method==='POST'&&req.get('origin')!==ctx.origin)return res.status(403).json({error:'invalid_origin'});
    const parser=hook?parseRawHook:parseBody;
    return parser(req,res,error=>error?res.status(error.status===413?413:400).json({error:error.status===413?'too_large':'invalid_body'}):next());
  },rfqCreditSend);
  app.all(/^\/api\/academy\/(?:office-membership|team-membership)\/(?:public-config|config|checkout|cancel|webhook)$/, (req,res,next)=>{
    const ctx=academyContext(env,req.hostname);if(!membershipConfig(env,ctx,req.path.includes('/team-membership/')?'TEAM':'BUS-PRO')||!connectionOptions)return res.sendStatus(404);
    const hook=req.path.endsWith('/webhook');
    if(hook&&req.method!=='POST'||!hook&&!['GET','POST'].includes(req.method))return res.sendStatus(405);
    if(!hook&&req.method==='POST'&&req.get('origin')!==ctx.origin)return res.sendStatus(403);
    return (hook?parseRawHook:parseBody)(req,res,error=>error?res.sendStatus(error.status===413?413:400):next());
  },async(req,res)=>{
    const ctx=academyContext(env,req.hostname),office=membershipConfig(env,ctx,req.path.includes('/team-membership/')?'TEAM':'BUS-PRO');
    try{
      const {isConfigured}=await import('./src/academy/auth.mjs');if(!isConfigured({...ctx.env,DANINI_DB:true}))return res.sendStatus(404);
      const {db,pool}=await getConnection(true);const {membershipStore}=await import('./src/academy/membership.mjs');const {membershipRoute}=await import('./src/academy/membership-route.mjs');
      const Stripe=require('stripe');const stripe=new Stripe(office.secret,{timeout:10000,maxNetworkRetries:0});
      const headers=new Headers();for(const name of ['origin','content-type','content-length','cookie','stripe-signature']){const v=req.get(name);if(v)headers.set(name,v);}
      const request=new Request(ctx.origin+req.path,{method:req.method,headers,...(req.method==='POST'?{body:req.body}:{})});
      return sendStageResponse(res,await membershipRoute(request,{...ctx.env,DANINI_DB:db},{store:membershipStore(pool,office.config,await confirmationFor(pool,'live')),stripe,config:office.config}));
    }catch{return res.status(503).json({error:'membership_unavailable'});}
  });
  app.all(/^\/api\/academy\/(?:config|auth\/(?:start|verify)|session|logout|account|team\/(?:shared|accept|projects\/[0-9a-f-]{36}(?:\/(?:members|invite|revoke|steps\/[a-z_]+))?)|rfq(?:\/[0-9a-f-]{36})?|projects(?:\/[0-9a-f-]{36}(?:\/export|\/steps\/[a-z_]+)?)?)$/, (req, res, next) => {
    const ctx = academyContext(env, req.hostname);
    if (!ctx) return res.sendStatus(404);
    if (!['GET', 'HEAD', 'POST', 'PUT', 'DELETE'].includes(req.method)) return res.sendStatus(405);
    if (!['GET', 'HEAD'].includes(req.method) && req.get('origin') !== ctx.origin) {
      return res.status(403).json({ error: 'invalid_origin' });
    }
    return parseBody(req, res, error => {
      if (!error) return next();
      return res.status(error.status === 413 ? 413 : 400).json({
        error: error.status === 413 ? 'too_large' : 'invalid_body'
      });
    });
  }, send);
}

module.exports = { mountHostingerAcademy, academyContext };
