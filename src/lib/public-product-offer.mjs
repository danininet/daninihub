// Display gate only: actual order creation remains server-authenticated and separately verified.
const endpoints=Object.freeze({
 'AUTO-CHECK':'/api/academy/autocheck/public-config',
 'ACADEMY-STARTER':'/api/academy/starter-pack/public-config',
 'RFQ-10':'/api/academy/rfq-credit/public-config'
});
export function publicOffer(sku,payload){
 if(!Object.hasOwn(endpoints,sku)||!payload||payload.enabled!==true||
    payload.mode!=='live'||payload.sku!==sku||payload.currency!=='eur'||
    !Number.isSafeInteger(payload.amount)||payload.amount<1||payload.amount>100000)return null;
 // AUTO-CHECK's existing storefront and server agree on the exact approved amount.
 if(sku==='AUTO-CHECK'&&(payload.amount!==2900||payload.amountCents!==2900))return null;
 return Object.freeze({sku,amount:payload.amount,currency:'eur'});
}
export async function fetchPublicOffer(sku,fetcher=globalThis.fetch){
 if(!Object.hasOwn(endpoints,sku))return null;
 try{
  const response=await fetcher(endpoints[sku],{method:'GET',cache:'no-store',redirect:'error',credentials:'omit'});
  return response.ok?publicOffer(sku,await response.json()):null;
 }catch{return null;}
}
export function displayOfferPrice(locale,offer){
 return offer?new Intl.NumberFormat(locale==='de'?'de-DE':'sr-RS',{style:'currency',currency:'EUR'}).format(offer.amount/100):'';
}
