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
 if(typeof livemode!=='boolean'||!rateId(policy?.taxRateId)||tax?.id!==policy.taxRateId||tax.active!==true||tax.inclusive!==true||tax.livemode!==livemode||tax.country!==policy.country||tax.percentage!==policy.rate||tax.tax_type!=='vat')fail();
 return true;
}
export function verifiedVatTotal(session,quote){
 // Completed-session evidence only. A mismatched or unknown location is
 // a review case, not grounds to silently discard an already-paid order.
 return session?.status==='complete'&&session?.payment_status==='paid'&&session?.currency===quote.currency&&session.amount_total===quote.gross&&session.automatic_tax?.enabled===false&&session.total_details?.amount_tax===quote.vat&&session.customer_details?.address?.country===quote.country;
}
