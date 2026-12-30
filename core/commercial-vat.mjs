// Shared gross-price VAT verification for the existing DANINI checkout.
// Calculation only: no Stripe mutation, no tax determination, no network.
import prices from './commercial-prices.json' with {type:'json'};
const fail=()=>{throw Object.assign(Error('vat_configuration_invalid'),{code:'vat_configuration_invalid'});};
const rateId=id=>typeof id==='string'&&/^txr_[A-Za-z0-9_]{1,180}$/.test(id);
// Rate and place of supply must be explicitly established per SKU.
// Never default to 19%, 7%, language, IP or merchant address.
export function grossVatQuote(sku,{country,rate,approved}={}){
 if(!Object.hasOwn(prices,sku)||approved!==true||country!=='DE'||![7,19].includes(rate))fail();
 const gross=prices[sku],vat=Math.floor((gross*rate*2+100+rate)/(2*(100+rate)));
 return Object.freeze({sku,country,rate,currency:'eur',gross,net:gross-vat,vat});
}
export function validateInclusiveTaxRate(tax,policy,{livemode}={}){
 if(typeof livemode!=='boolean'||!rateId(policy?.taxRateId)||tax?.id!==policy.taxRateId||tax.active!==true||tax.inclusive!==true||tax.livemode!==livemode||tax.country!==policy.country||tax.percentage!==policy.rate||!(tax.tax_type==='vat'||(tax.tax_type===null&&tax.display_name==='VAT'&&tax.id==='txr_1Us7Ng6iSvUb5eve16km24bX'&&policy.country==='DE'&&policy.rate===19&&livemode===true)))fail();
 return true;
}
export function verifiedVatTotal(session,quote){
 // Completed-session evidence only. A mismatched or unknown location is
 // a review case, not grounds to silently discard an already-paid order.
 return session?.status==='complete'&&session?.payment_status==='paid'&&session?.currency===quote.currency&&session.amount_total===quote.gross&&session.automatic_tax?.enabled===false&&session.total_details?.amount_tax===quote.vat&&session.customer_details?.address?.country===quote.country;
}

// Shared adapter for existing payment and subscription Checkout Sessions.
// This module never enables a live configuration. The runtime must provide
// an approved policy after the billing jurisdiction control has been verified.
export function checkoutVatQuote(c){
 if(c?.taxMode==='none'||c?.taxMode===undefined)return null;
 if(c.vatPolicy?.checkoutAuthorized!==true)fail();
 if(c.taxMode==='stripe_auto_de'){if(!['BUS-PRO','TEAM'].includes(c.sku)||c.vatPolicy.country!=='DE'||!/^taxreg_[A-Za-z0-9_]+$/.test(c.vatPolicy.registrationId||''))fail();}
 else if(c.taxMode!=='manual_inclusive'||!rateId(c.vatPolicy.taxRateId))fail();
 const q=grossVatQuote(c.sku,c.vatPolicy);if(q.gross!==c.amount)fail();return q;
}
export function checkoutVatParams(c){
 const q=checkoutVatQuote(c);
 if(c?.taxMode==='stripe_auto_de')return {line_items:[{price:c.priceId,quantity:1}],automatic_tax:{enabled:true}};
 return {line_items:[{price:c.priceId,quantity:1,...(q?{tax_rates:[c.vatPolicy.taxRateId]}:{})}],automatic_tax:{enabled:false},...(q?{billing_address_collection:'required'}:{})};
}
export async function checkoutVatRateReady(stripe,c){
 const q=checkoutVatQuote(c);if(!q)return true;
 if(c.taxMode==='stripe_auto_de'){
  const [r,s]=await Promise.all([stripe.tax.registrations.retrieve(c.vatPolicy.registrationId),stripe.tax.settings.retrieve()]);
  if(r?.id!==c.vatPolicy.registrationId||r.livemode!==true||r.status!=='active'||r.country!=='DE'||s?.status!=='active'||s.head_office?.address?.country!=='DE'||!['inclusive','inferred_by_currency'].includes(s.defaults?.tax_behavior))fail();
  return true;
 }
 return validateInclusiveTaxRate(await stripe.taxRates.retrieve(c.vatPolicy.taxRateId),c.vatPolicy,{livemode:c.mode==='live'});
}
export function checkoutVatMatches(s,c,{completed=false}={}){
 try{const q=checkoutVatQuote(c);
 if(!q)return s?.automatic_tax?.enabled===false&&s.total_details?.amount_tax===0;
 if(c.taxMode==='stripe_auto_de'){
  if(s?.automatic_tax?.enabled!==true||s.amount_total!==q.gross)return false;
  if(completed)return s.status==='complete'&&s.payment_status==='paid'&&s.automatic_tax.status==='complete'&&s.total_details?.amount_tax===q.vat;
  return [null,undefined,'complete','requires_location_inputs'].includes(s.automatic_tax.status)&&[null,undefined,0,q.vat].includes(s.total_details?.amount_tax);
 }
 if(completed)return verifiedVatTotal(s,q);
 return s?.automatic_tax?.enabled===false&&s.amount_total===q.gross&&s.total_details?.amount_tax===q.vat;
 }catch{return false;}
}
export function invoiceVatMatches(invoice,c){
 try{const q=checkoutVatQuote(c);if(!q)return true;
 const t=invoice?.total_taxes;
 if(c.taxMode==='stripe_auto_de')return invoice.customer_address?.country===q.country&&invoice.total===q.gross&&invoice.automatic_tax?.enabled===true&&invoice.automatic_tax?.status==='complete'&&Array.isArray(t)&&t.length===1&&t[0].amount===q.vat&&t[0].tax_behavior==='inclusive'&&t[0].taxability_reason==='standard_rated';
 return invoice.customer_address?.country===q.country&&invoice.total===q.gross&&invoice.automatic_tax?.enabled===false&&Array.isArray(t)&&t.length===1&&t[0].amount===q.vat&&t[0].tax_behavior==='inclusive'&&t[0].tax_rate_details?.tax_rate===c.vatPolicy.taxRateId;
 }catch{return false;}
}

export function checkoutVatConfigured(c){
 if(c?.taxMode==='none')return true;
 try{return ['manual_inclusive','stripe_auto_de'].includes(c?.taxMode)&&!!checkoutVatQuote(c);}catch{return false;}
}

// Owner-approved domestic standard rate, verified active in DANINI Stripe LIVE 2026-12-29.
// Tax rate IDs are public configuration, not credentials. This is not an
// authorization to charge; billing-jurisdiction enforcement is still required.
export function approvedDomesticVatPolicy(sku){
 if(!['AUTO-CHECK','RFQ-10','BUS-PRO','TEAM'].includes(sku))return null;
 return Object.freeze({country:'DE',rate:19,taxRateId:'txr_1Us7Ng6iSvUb5eve16km24bX',approved:true,checkoutAuthorized:false});
}
