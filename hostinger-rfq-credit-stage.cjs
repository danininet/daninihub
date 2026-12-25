'use strict';
// Dedicated opt-in Stripe TEST RFQ purchase. Never uses public hostname or a live key.
const ORIGIN='https://gleaming-orangered-crow-58.hostingersite.com';
const prefix=(s,p)=>typeof s==='string'&&s.startsWith(p)&&s.length>p.length&&s.length<=200;
function stageRfqCreditConfig(env,ctx){
 if(ctx?.production!==false||ctx.origin!==ORIGIN||
 env.HOSTINGER_RFQ10_STRIPE_SANDBOX_ENABLED!=='true'||env.HOSTINGER_RFQ10_STRIPE_SANDBOX_APPROVED!=='true'||
 env.HOSTINGER_RFQ10_SANDBOX_TAX_APPROVED!=='true'||env.HOSTINGER_RFQ10_SANDBOX_TAX_MODE!=='none'||
 env.HOSTINGER_RFQ10_SANDBOX_AMOUNT_CENTS!=='1234')return null;
 const secret=env.HOSTINGER_RFQ10_STRIPE_TEST_KEY,account=env.HOSTINGER_RFQ10_STRIPE_ACCOUNT,
 priceId=env.HOSTINGER_RFQ10_STRIPE_TEST_PRICE,signingSecret=env.HOSTINGER_RFQ10_STRIPE_WEBHOOK_SECRET;
 if(!prefix(secret,'sk_test_')||!prefix(account,'acct_')||!prefix(priceId,'price_')||!prefix(signingSecret,'whsec_'))return null;
 return {secret,config:Object.freeze({sku:'RFQ-10',amount:1234,mode:'sandbox',production:false,enabled:true,taxApproved:true,taxMode:'none',account,priceId,signingSecret})};
}
async function createRfqCreditStageDependencies(pool,s){
 const {initializeSandboxOrders,createSandboxOrderStore}=await import('./core/autocheck-sandbox-orders.mjs');
 const Stripe=require('stripe');
 const client=new Stripe(s.secret,{timeout:10000,maxNetworkRetries:0});
 await initializeSandboxOrders(pool,s.config);
 return {store:createSandboxOrderStore(pool,s.config),client,config:s.config,pool};
}
module.exports={stageRfqCreditConfig,createRfqCreditStageDependencies};
