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
async function readPublicOffer(sku,fetcher){
 try{
  const response=await fetcher(endpoints[sku],{method:'GET',cache:'no-store',redirect:'error',credentials:'omit'});
  return response.ok?publicOffer(sku,await response.json()):null;
 }catch{return null;}
}
export async function fetchPublicOffer(sku,fetcher){
 if(!Object.hasOwn(endpoints,sku))return null;
 if(fetcher)return readPublicOffer(sku,fetcher);
 // The visible offer and the gated public order panel share one anonymous
 // read per page; no customer identity is sent and the server still checks price.
 if(!pageOffers.has(sku))pageOffers.set(sku,readPublicOffer(sku,globalThis.fetch));
 return pageOffers.get(sku);
}
export function displayOfferPrice(locale,offer){
 return offer?new Intl.NumberFormat(locale==='de'?'de-DE':'sr-RS',{style:'currency',currency:'EUR'}).format(offer.amount/100):'';
}
