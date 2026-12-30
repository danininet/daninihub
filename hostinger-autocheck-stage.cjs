'use strict';
// Explicit sandbox gate: separate test origin or authenticated owner QA on canonical public host.
const fs=require('node:fs/promises');
const path=require('node:path');
const {createHmac}=require('node:crypto');
const STAGING_ORIGIN='https://gleaming-orangered-crow-58.hostingersite.com';
const {sandboxHostPolicy,liveProductConfig}=require('./hostinger-commerce-qa.cjs');
const prefix=(s,p)=>typeof s==='string'&&s.startsWith(p)&&s.length>p.length&&s.length<=200;
function stageConfig(env,ctx){
 if(ctx?.production&&env.HOSTINGER_COMMERCE_LIVE_ENABLED==='true'&&!ctx.qaRequested){
  const live=liveProductConfig(env,ctx,'HOSTINGER_AUTOCHECK','AUTO-CHECK'),token=env.HOSTINGER_AUTOCHECK_OPENROUTER_KEY||env.OPENROUTER_API_KEY,identitySecret=env.DANINI_TURNSTILE_SECRET;
  const ready={stripeConfig:!!live,amount:live?.config.amount===2900,aiApproved:env.HOSTINGER_AUTOCHECK_AI_LIVE_APPROVED==='true',providerKeyConfigured:typeof token==='string'&&token.startsWith('sk-or-v1-')&&token.length>9,identityConfigured:typeof identitySecret==='string'&&identitySecret.length>=32};
  if(!Object.values(ready).every(Boolean)){console.warn('[autocheck-live-readiness]',JSON.stringify(ready));return null;}
  return {...live,candidateCredentials:{token,identitySecret},config:Object.freeze({...live.config,fixtureOnly:false,aiCandidateApproved:true,aiCandidateDeliveryApproved:true,aiCandidateGenerationApproved:true})};
 }
 const qa=sandboxHostPolicy(env,ctx,STAGING_ORIGIN);
 if(!qa||
  env.HOSTINGER_AUTOCHECK_SANDBOX_ENABLED!=='true'||env.HOSTINGER_AUTOCHECK_SANDBOX_APPROVED!=='true'||
  env.HOSTINGER_AUTOCHECK_FIXTURE_ONLY!=='true'||env.HOSTINGER_AUTOCHECK_SANDBOX_TAX_APPROVED!=='true'||env.HOSTINGER_AUTOCHECK_SANDBOX_TAX_MODE!=='none')return null;
 const secret=env.HOSTINGER_AUTOCHECK_STRIPE_TEST_KEY,account=env.HOSTINGER_AUTOCHECK_STRIPE_ACCOUNT,
  priceId=env.HOSTINGER_AUTOCHECK_STRIPE_TEST_PRICE,signingSecret=env.HOSTINGER_AUTOCHECK_STRIPE_WEBHOOK_SECRET;
 if(!prefix(secret,'sk_test_')||!prefix(account,'acct_')||!prefix(priceId,'price_')||!prefix(signingSecret,'whsec_'))return null;
 const candidateReview=env.HOSTINGER_AUTOCHECK_AI_CANDIDATE_REVIEW_APPROVED==='true';
 const candidateGeneration=candidateReview&&env.HOSTINGER_AUTOCHECK_AI_CANDIDATE_GENERATION_APPROVED==='true'&&
  typeof env.HOSTINGER_AUTOCHECK_OPENROUTER_KEY==='string'&&env.HOSTINGER_AUTOCHECK_OPENROUTER_KEY.startsWith('sk-or-v1-')&&env.HOSTINGER_AUTOCHECK_OPENROUTER_KEY.length>9&&
  typeof env.DANINI_TURNSTILE_SECRET==='string'&&env.DANINI_TURNSTILE_SECRET.length>=32;
 const candidateCredentials=candidateGeneration?{token:env.HOSTINGER_AUTOCHECK_OPENROUTER_KEY,identitySecret:env.DANINI_TURNSTILE_SECRET}:null;
 return {secret,candidateCredentials,config:Object.freeze({...qa,aiCandidateGenerationApproved:candidateGeneration,aiCandidateApproved:candidateReview,aiCandidateDeliveryApproved:candidateReview,mode:'sandbox',production:false,enabled:true,fixtureOnly:true,taxApproved:true,taxMode:'none',account,priceId,signingSecret})};
}
async function createStageDependencies(pool,s,confirmation){
 // Trusted server assets only; no paths supplied by user and no network font loads.
 const dir=path.join(__dirname,'private','autocheck-assets');
 const {daniniBrandLogo}=await import('./src/lib/danini-brand-logo.ts');
 const logo=Buffer.from(daniniBrandLogo.split(',')[1],'base64');
 const [regular,bold]=await Promise.all(['DejaVuSans.ttf','DejaVuSans-Bold.ttf'].map(name=>fs.readFile(path.join(dir,name))));
 if(![logo,regular,bold].every(v=>v.length>100))throw Error('trusted_assets_required');
 const {initializeSandboxOrders,createSandboxOrderStore}=await import('./core/autocheck-sandbox-orders.mjs');
 const Stripe=require('stripe');
 const client=new Stripe(s.secret,{timeout:10000,maxNetworkRetries:0});
 await initializeSandboxOrders(pool,s.config);
 let candidateProvider;
 if(s.config.aiCandidateGenerationApproved===true&&s.candidateCredentials){
  const {createOpenRouterAutoCheck,createOpenRouterAutoCheckQuota,initializeAIQuota}=require('./hostinger-ai-provider.cjs');
  await initializeAIQuota(pool);
  candidateProvider={async suggest(facts,owner){
   const identity='account:'+createHmac('sha256',s.candidateCredentials.identitySecret).update('danini-ai-account:'+owner).digest('hex').slice(0,48);
   const reserve=createOpenRouterAutoCheckQuota(pool,{approved:true,identity,limit:8});
   return createOpenRouterAutoCheck({token:s.candidateCredentials.token,approved:true,reserve}).suggest(facts);
  }};
 }
 return {store:createSandboxOrderStore(pool,s.config,{candidateProvider,confirmation}),client,config:s.config,assets:{logo,regular,bold}};
}
async function sendStageResponse(res,response){
 res.set(Object.fromEntries(response.headers));
 return res.status(response.status).send(Buffer.from(await response.arrayBuffer()));
}
module.exports={stageConfig,createStageDependencies,sendStageResponse};
