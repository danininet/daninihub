'use strict';
// Private owner-only Stripe TEST transport on the existing public host.
// Never enables LIVE billing or changes the public Academy workspace.
const PUBLIC='https://daninihub.com';
const CATALOG_PRICES=require('./core/commercial-prices.json');
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
// Query mode is only a route selector; sandboxConnection still authenticates the owner.
function commerceRequestContext(ctx,query){return ctx&&query?.danini_qa==='1'?{...ctx,qaRequested:true}:ctx;}
function sandboxHostPolicy(env,ctx,stagingOrigin){
 if(ctx?.production===false&&ctx.origin===stagingOrigin)return {};
 const owner=env.HOSTINGER_COMMERCE_QA_OWNER_ID,actor=env.HOSTINGER_COMMERCE_QA_ACTOR_ID;
 if(ctx?.production!==true||ctx.hostname!=='daninihub.com'||ctx.origin!==PUBLIC||env.HOSTINGER_COMMERCE_QA_ON_PUBLIC_HOST!=='true'||!UUID.test(owner||'')||!UUID.test(actor||'')||owner.toLowerCase()===actor.toLowerCase())return null;
 return {sandboxOrigin:PUBLIC,qaOwnerId:owner.toLowerCase(),qaActorId:actor.toLowerCase()};
}
function liveProductConfig(env,ctx,prefix,sku){
 if(ctx?.production!==true||ctx.hostname!=='daninihub.com'||ctx.origin!==PUBLIC||env.HOSTINGER_COMMERCE_LIVE_ENABLED!=='true'||env.HOSTINGER_COMMERCE_PUBLIC_REGISTRATION_APPROVED!=='true'||env.HOSTINGER_COMMERCE_LEGAL_APPROVED!=='true'||env[prefix+'_LIVE_APPROVED']!=='true'||env[prefix+'_LIVE_TAX_APPROVED']!=='true'||!['none','manual_inclusive'].includes(env[prefix+'_LIVE_TAX_MODE'])||!['ACADEMY-STARTER','RFQ-10','AUTO-CHECK','AUTO-KIT-SR','AUTO-KIT-DE','DPL-SR'].includes(sku))return null;
 const account=env[prefix+'_STRIPE_LIVE_ACCOUNT'],priceId=env[prefix+'_STRIPE_LIVE_PRICE'],signingSecret=env[prefix+'_STRIPE_LIVE_WEBHOOK_SECRET'],raw=env[prefix+'_LIVE_AMOUNT_CENTS'],amount=Number(raw);
 // Share the existing LIVE API credential only within the explicitly configured same merchant account. Each SKU retains its own price and webhook configuration.
 const secret=env[prefix+'_STRIPE_LIVE_KEY']||(account&&account===env.HOSTINGER_RFQ10_STRIPE_LIVE_ACCOUNT?env.HOSTINGER_RFQ10_STRIPE_LIVE_KEY:undefined);
 const key=(value,start)=>typeof value==='string'&&value.startsWith(start)&&value.length>start.length&&value.length<=200;
 if(!key(secret,'sk_live_')||!key(account,'acct_')||!key(priceId,'price_')||!key(signingSecret,'whsec_')||!/^\d{1,6}$/.test(raw||'')||amount!==CATALOG_PRICES[sku])return null;
 const taxMode=env[prefix+'_LIVE_TAX_MODE'];
 // The already-authorized domestic rate is not a global tax classification.
 // Provider-tested authorization/capture plus a separate owner release are mandatory.
 const manual=taxMode==='manual_inclusive';
 // Explicit owner decision to launch LIVE without further provider TEST runs.
 // This is not a claim that a provider test was performed. All existing order,
 // VAT, card/billing country, contract and capture checks remain enforced.
 const direct=env.HOSTINGER_COMMERCE_DIRECT_LIVE_APPROVED==='true';
 if(direct&&!manual)return null;
 // ZIP SKUs: owner confirmed domestic 19% inclusive for all four on 2026-12-30.
 if(manual&&!direct&&env[prefix+'_LIVE_DOMESTIC_CAPTURE_VERIFIED']!=='true')return null;
 const vatPolicy=manual?Object.freeze({country:'DE',rate:19,taxRateId:'txr_1Us7Ng6iSvUb5eve16km24bX',approved:true,checkoutAuthorized:true}):undefined;
 return {secret,config:Object.freeze({sku,amount,mode:'live',production:true,enabled:true,liveApproved:true,taxApproved:true,taxMode,account,priceId,signingSecret,publicOrigin:PUBLIC,...(manual?{manualCapture:true,vatPolicy}:{})})};
}
function denial(){return Object.assign(Error('commerce_qa_not_found'),{code:'commerce_qa_not_found'});}
async function sandboxConnection(ctx,config,req,getConnection){
 if(config.mode==='live')return getConnection(true);
 if(!config.qaOwnerId)return getConnection(false);
 // A Stripe webhook is authorized by its TEST provider signature in the
 // product route. It never authenticates against the public customer DB.
 if(req.path.endsWith('/webhook'))return getConnection(false);
 const {db}=await getConnection(true);
 const {authenticate}=await import('./src/academy/auth.mjs');
 const headers=new Headers();
 const cookie=req.get('cookie');if(cookie)headers.set('cookie',cookie);
 let owner;
 try{owner=await authenticate(new Request(ctx.origin+req.path,{headers}),{...ctx.env,DANINI_DB:db});}
 catch(e){if([401,403,404].includes(e.status))throw denial();throw e;}
 if(owner.userId?.toLowerCase()!==config.qaOwnerId)throw denial();
 const isolated=await getConnection(false);
 // Only a dedicated synthetic ID in the existing sandbox namespace.
 // Never write a real customer's public ID, email or project into test data.
 await isolated.pool.execute('INSERT IGNORE INTO academy_users(id,email_hash,created_at) VALUES (?,NULL,?)',[config.qaActorId,Date.now()]);
 const [rows]=await isolated.pool.execute('SELECT email_hash FROM academy_users WHERE id=?',[config.qaActorId]);
 if(rows.length!==1||rows[0].email_hash!==null)throw denial();
 return {db,pool:isolated.pool};
}
module.exports={sandboxHostPolicy,sandboxConnection,liveProductConfig,commerceRequestContext};
