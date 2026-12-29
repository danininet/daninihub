'use strict';
// Canonical live customer flow. Explicit per-product owner, terms, tax and delivery gates.
const prices=require('./core/commercial-prices.json');
const ORIGIN='https://daninihub.com';
function membershipConfig(env,ctx,sku='BUS-PRO'){
 const team=sku==='TEAM', prefix=team?'HOSTINGER_TEAM':'HOSTINGER_BUSINESS_PRO';
 // Direct domestic release applies only to the two verified one-time VAT SKUs.
 // Existing subscription path cannot enforce the approved domestic VAT before charging.
 if(env.HOSTINGER_COMMERCE_DIRECT_LIVE_APPROVED==='true')return null;
 if(!['BUS-PRO','TEAM'].includes(sku)||ctx?.production!==true||ctx.hostname!=='daninihub.com'||ctx.origin!==ORIGIN||env.HOSTINGER_COMMERCE_LIVE_ENABLED!=='true'||env.HOSTINGER_COMMERCE_PUBLIC_REGISTRATION_APPROVED!=='true'||env.HOSTINGER_COMMERCE_LEGAL_APPROVED!=='true'||env[prefix+'_LIVE_APPROVED']!=='true'||env[prefix+'_LIVE_TAX_APPROVED']!=='true'||env[prefix+'_LIVE_TAX_MODE']!=='none'||env[prefix+'_DELIVERY_APPROVED']!=='true'||(!team&&env.HOSTINGER_RFQ_PUBLIC_ENABLED!=='true'))return null;
 const seats=Number(env.HOSTINGER_TEAM_APPROVED_SEATS);
 if(team&&(!Number.isSafeInteger(seats)||seats<2||seats>100||env.HOSTINGER_TEAM_TERMS_APPROVED!=='true'))return null;
 const secret=env[prefix+'_STRIPE_LIVE_KEY'],signingSecret=env[prefix+'_STRIPE_LIVE_WEBHOOK_SECRET'],account=env[prefix+'_STRIPE_LIVE_ACCOUNT'],priceId=env[prefix+'_STRIPE_LIVE_PRICE'];
 const id=(x,p)=>typeof x==='string'&&x.startsWith(p)&&x.length>p.length&&x.length<=200;
 if(!id(secret,'sk_live_')||!id(signingSecret,'whsec_')||!id(account,'acct_')||!id(priceId,'price_')||env[prefix+'_LIVE_AMOUNT_CENTS']!==String(prices[sku]))return null;
 return {secret,config:Object.freeze({sku,amount:prices[sku],mode:'live',account,priceId,signingSecret,origin:ORIGIN,...(team?{seats}:{})})};
}
const officeConfig=(env,ctx)=>membershipConfig(env,ctx,'BUS-PRO');
const teamConfig=(env,ctx)=>membershipConfig(env,ctx,'TEAM');
module.exports={officeConfig,teamConfig,membershipConfig};
