'use strict';
// Explicitly approved Stripe TEST RFQ purchase; never uses a live key.
const ORIGIN='https://gleaming-orangered-crow-58.hostingersite.com';
const {sandboxHostPolicy,liveProductConfig}=require('./hostinger-commerce-qa.cjs');
const catalogPrices=require('./core/commercial-prices.json');
const prefix=(s,p)=>typeof s==='string'&&s.startsWith(p)&&s.length>p.length&&s.length<=200;
function stageRfqCreditConfig(env,ctx){
 if(ctx?.production&&env.HOSTINGER_COMMERCE_LIVE_ENABLED==='true'&&!ctx.qaRequested)return liveProductConfig(env,ctx,'HOSTINGER_RFQ10','RFQ-10');
 const qa=sandboxHostPolicy(env,ctx,ORIGIN);
 if(!qa||
 env.HOSTINGER_RFQ10_STRIPE_SANDBOX_ENABLED!=='true'||env.HOSTINGER_RFQ10_STRIPE_SANDBOX_APPROVED!=='true'||
 env.HOSTINGER_RFQ10_SANDBOX_TAX_APPROVED!=='true'||env.HOSTINGER_RFQ10_SANDBOX_TAX_MODE!=='none'||
 !['1234',String(catalogPrices['RFQ-10'])].includes(env.HOSTINGER_RFQ10_SANDBOX_AMOUNT_CENTS))return null;
 const secret=env.HOSTINGER_RFQ10_STRIPE_TEST_KEY,account=env.HOSTINGER_RFQ10_STRIPE_ACCOUNT,
 priceId=env.HOSTINGER_RFQ10_STRIPE_TEST_PRICE,signingSecret=env.HOSTINGER_RFQ10_STRIPE_WEBHOOK_SECRET;
 if(!prefix(secret,'sk_test_')||!prefix(account,'acct_')||!prefix(priceId,'price_')||!prefix(signingSecret,'whsec_'))return null;
 return {secret,config:Object.freeze({...qa,sku:'RFQ-10',amount:Number(env.HOSTINGER_RFQ10_SANDBOX_AMOUNT_CENTS),mode:'sandbox',production:false,enabled:true,taxApproved:true,taxMode:'none',account,priceId,signingSecret})};
}
async function createRfqCreditStageDependencies(pool,s,confirmation){
 const {initializeSandboxOrders,createSandboxOrderStore}=await import('./core/autocheck-sandbox-orders.mjs');
 const Stripe=require('stripe');
 const client=new Stripe(s.secret,{timeout:10000,maxNetworkRetries:0});
 await initializeSandboxOrders(pool,s.config);
 return {store:createSandboxOrderStore(pool,s.config,{confirmation}),client,config:s.config,pool};
}
module.exports={stageRfqCreditConfig,createRfqCreditStageDependencies};
