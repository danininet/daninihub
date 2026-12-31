import catalogPrices from '../../core/commercial-prices.json' with {type:'json'};
export const APPROVED_CATALOG_PRICES=Object.freeze(catalogPrices);
export function catalogPrice(locale,sku){
 const amount=APPROVED_CATALOG_PRICES[sku];
 return Number.isSafeInteger(amount)?displayOfferPrice(locale,{amount}):'';
}
// Display gate only: actual order creation remains server-authenticated and separately verified.
const endpoints=Object.freeze({
 'AUTO-CHECK':'/api/academy/autocheck/public-config',
 'ACADEMY-STARTER':'/api/academy/starter-pack/public-config',
 'RFQ-10':'/api/academy/rfq-credit/public-config',
 'AUTO-KIT-SR':'/api/academy/auto-kit-sr/public-config',
 'AUTO-KIT-DE':'/api/academy/auto-kit-de/public-config',
 'DPL-SR':'/api/academy/digitalna-prodaja-lokacije/public-config'
});
export function publicOffer(sku,payload){
 if(!Object.hasOwn(endpoints,sku)||!payload||payload.enabled!==true||
    payload.mode!=='live'||payload.sku!==sku||payload.currency!=='eur'||
    !Number.isSafeInteger(payload.amount)||payload.amount!==APPROVED_CATALOG_PRICES[sku])return null;
 // AUTO-CHECK's existing storefront and server agree on the exact approved amount.
 if(sku==='AUTO-CHECK'&&(payload.amount!==2900||payload.amountCents!==2900))return null;
 return Object.freeze({sku,amount:payload.amount,currency:'eur'});
}
const pageOffers=new Map();
// Retry only anonymous GET configuration on transient transport/server errors.
// Never retry an order, checkout, cancellation or payment; invalid price remains fail closed.
export async function fetchCommercePublicConfig(path,validate,fetcher=globalThis.fetch){
 for(let attempt=0;attempt<2;attempt++){
  try{
   const response=await fetcher(path,{method:'GET',cache:'no-store',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(7000)});
   if(!response.ok){if(attempt===0&&response.status>=500&&response.status<=599)continue;return null;}
   const payload=await response.json();
   return validate(payload)?payload:null;
  }catch{if(attempt===1)return null;}
 }
 return null;
}
export async function fetchPublicOfferConfig(sku,fetcher){
 if(!Object.hasOwn(endpoints,sku))return null;
 const read=()=>fetchCommercePublicConfig(endpoints[sku],payload=>publicOffer(sku,payload),fetcher??globalThis.fetch);
 if(fetcher)return read();
 // Concurrent visible offer and order panel share one read; a failed read
 // must not keep this product unavailable for the rest of the page session.
 if(!pageOffers.has(sku)){
  const pending=read();
  pageOffers.set(sku,pending);
  void pending.then(offer=>{if(!offer&&pageOffers.get(sku)===pending)pageOffers.delete(sku);});
 }
 return pageOffers.get(sku);
}
export async function fetchPublicOffer(sku,fetcher){
 return publicOffer(sku,await fetchPublicOfferConfig(sku,fetcher));
}
export function displayOfferPrice(locale,offer){
 return offer?new Intl.NumberFormat(locale==='de'?'de-DE':'sr-RS',{style:'currency',currency:'EUR'}).format(offer.amount/100):'';
}
