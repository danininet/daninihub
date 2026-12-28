'use strict';
// Canonical live customer flow. Explicit per-product owner, terms, tax and delivery gates.
const prices=require('./core/commercial-prices.json');
const ORIGIN='https://daninihub.com';
function officeConfig(env,ctx){
 if(ctx?.production!==true||ctx.hostname!=='daninihub.com'||ctx.origin!==ORIGIN||env.HOSTINGER_COMMERCE_LIVE_ENABLED!=='true'||env.HOSTINGER_COMMERCE_PUBLIC_REGISTRATION_APPROVED!=='true'||env.HOSTINGER_COMMERCE_LEGAL_APPROVED!=='true'||env.HOSTINGER_BUSINESS_PRO_LIVE_APPROVED!=='true'||env.HOSTINGER_BUSINESS_PRO_LIVE_TAX_APPROVED!=='true'||env.HOSTINGER_BUSINESS_PRO_LIVE_TAX_MODE!=='none'||env.HOSTINGER_BUSINESS_PRO_DELIVERY_APPROVED!=='true'||env.HOSTINGER_RFQ_PUBLIC_ENABLED!=='true')return null;
 const secret=env.HOSTINGER_BUSINESS_PRO_STRIPE_LIVE_KEY, signingSecret=env.HOSTINGER_BUSINESS_PRO_STRIPE_LIVE_WEBHOOK_SECRET, account=env.HOSTINGER_BUSINESS_PRO_STRIPE_LIVE_ACCOUNT,priceId=env.HOSTINGER_BUSINESS_PRO_STRIPE_LIVE_PRICE;
 const id=(x,p)=>typeof x==='string'&&x.startsWith(p)&&x.length>p.length&&x.length<=200;
 if(!id(secret,'sk_live_')||!id(signingSecret,'whsec_')||!id(account,'acct_')||!id(priceId,'price_')||env.HOSTINGER_BUSINESS_PRO_LIVE_AMOUNT_CENTS!==String(prices['BUS-PRO']))return null;
 return {secret,config:Object.freeze({sku:'BUS-PRO',amount:prices['BUS-PRO'],mode:'live',account,priceId,signingSecret,origin:ORIGIN})};
}
module.exports={officeConfig};
