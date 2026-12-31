'use strict';
// Dedicated, explicitly enabled sandbox only. Paid file is provisioned outside
// the application release; no GitHub commit, public asset or build copy.
const path=require('node:path');
const fs=require('node:fs/promises');
const STAGING_ORIGIN='https://gleaming-orangered-crow-58.hostingersite.com';
const {sandboxHostPolicy,liveProductConfig}=require('./hostinger-commerce-qa.cjs');
const catalogPrices=require('./core/commercial-prices.json');
const prefix=(s,p)=>typeof s==='string'&&s.startsWith(p)&&s.length>p.length&&s.length<=200;
const packagePrefixes={'ACADEMY-STARTER':'HOSTINGER_STARTER_PACK','AUTO-KIT-SR':'HOSTINGER_AUTO_KIT_SR','AUTO-KIT-DE':'HOSTINGER_AUTO_KIT_DE','DPL-SR':'HOSTINGER_DPL_SR'};
function stageStarterPackConfig(env,ctx,sku='ACADEMY-STARTER'){
 const key=packagePrefixes[sku];if(!key)return null;
 if(ctx?.production&&env.HOSTINGER_COMMERCE_LIVE_ENABLED==='true'&&!ctx.qaRequested){
  const live=liveProductConfig(env,ctx,key,sku),privateZipPath=env[key+'_PRIVATE_ZIP'];
  if(!live||typeof privateZipPath!=='string'||!path.isAbsolute(privateZipPath))return null;
  return {...live,config:Object.freeze({...live.config,privateZipPath})};
 }
 const qa=sandboxHostPolicy(env,ctx,STAGING_ORIGIN);
 if(!qa||
  env[key+'_SANDBOX_ENABLED']!=='true'||env[key+'_SANDBOX_APPROVED']!=='true'||
  env[key+'_SANDBOX_TAX_APPROVED']!=='true'||env[key+'_SANDBOX_TAX_MODE']!=='none')return null;
 const account=env[key+'_STRIPE_ACCOUNT'];
 // Reuse the existing TEST API key only for the same explicitly configured Stripe account.
 const secret=env[key+'_STRIPE_TEST_KEY']||(account&&account===env.HOSTINGER_STARTER_PACK_STRIPE_ACCOUNT?env.HOSTINGER_STARTER_PACK_STRIPE_TEST_KEY:undefined),
 priceId=env[key+'_STRIPE_TEST_PRICE'],signingSecret=env[key+'_STRIPE_WEBHOOK_SECRET'],
 rawAmount=env[key+'_TEST_AMOUNT_CENTS'],amount=Number(rawAmount),privateZipPath=env[key+'_PRIVATE_ZIP'];
 if(!prefix(secret,'sk_test_')||!prefix(account,'acct_')||!prefix(priceId,'price_')||!prefix(signingSecret,'whsec_')||
  !/^\d{1,6}$/.test(rawAmount||'')||!Number.isSafeInteger(amount)||amount<1||amount>100000||(sku!=='ACADEMY-STARTER'&&amount!==catalogPrices[sku])||typeof privateZipPath!=='string'||!path.isAbsolute(privateZipPath))return null;
 return {secret,config:Object.freeze({...qa,sku,amount,mode:'sandbox',production:false,enabled:true,taxApproved:true,taxMode:'none',account,priceId,signingSecret,privateZipPath})};
}
async function createStarterPackStageDependencies(pool,s,confirmation){
 const {readStarterPackZip}=await import('./core/academy-starter-pack.mjs');
 const real=await fs.realpath(s.config.privateZipPath);
 const app=await fs.realpath(__dirname);
 if(real===app||real.startsWith(app+path.sep)||real.split(path.sep).some(p=>['public','public_html','dist','hostinger-release'].includes(p)))throw Error('private_package_location_required');
 await readStarterPackZip(real,s.config.sku);
 const config=Object.freeze({...s.config,privateZipPath:real});
 const {initializeSandboxOrders,createSandboxOrderStore}=await import('./core/autocheck-sandbox-orders.mjs');
 const Stripe=require('stripe');
 const client=new Stripe(s.secret,{timeout:10000,maxNetworkRetries:0});
 await initializeSandboxOrders(pool,config);
 return {store:createSandboxOrderStore(pool,config,{confirmation}),client,config};
}
module.exports={stageStarterPackConfig,createStarterPackStageDependencies};
