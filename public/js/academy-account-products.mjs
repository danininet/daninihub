// Display only information returned by the existing authenticated product APIs.
// No browser-side entitlement grants, user identifiers, purchases or mutations.
export const ACCOUNT_PRODUCTS=Object.freeze([
 Object.freeze({id:'autocheck',sku:'AUTO-CHECK',title:'AUTO-CHECK',path:'auto-check/#autocheck-sandbox',download:'PDF'}),
 Object.freeze({id:'rfq-credit',sku:'RFQ-10',title:'RFQ-10',path:'business/#rfq-credit-sandbox'}),
 Object.freeze({id:'starter-pack',sku:'ACADEMY-STARTER',title:'Academy Starter Pack',path:'akademija/starter-pack/#starter-pack-sandbox',download:'ZIP'}),
 Object.freeze({id:'auto-kit-sr',sku:'AUTO-KIT-SR',title:'AutoDanini Kit SR',path:'wissen/produkte/auto-kit-sr/#starter-pack-sandbox',download:'ZIP'}),
 Object.freeze({id:'auto-kit-de',sku:'AUTO-KIT-DE',title:'AutoDanini Kit DE',path:'wissen/produkte/auto-kit-de/#starter-pack-sandbox',download:'ZIP'}),
 Object.freeze({id:'digitalna-prodaja-lokacije',sku:'DPL-SR',title:'Digitalna prodaja lokacije',path:'wissen/produkte/digitalna-prodaja-lokacije/#starter-pack-sandbox',download:'ZIP'}),
]);
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const validOrder=o=>o&&UUID.test(o.id)&&['de','sr'].includes(o.language)&&['pending','paid','revoked','payment_failed'].includes(o.status)&&Number.isSafeInteger(o.createdAt)&&o.createdAt>=0&&o.createdAt<=8640000000000000;
export async function loadAccountProducts(api){
 return Promise.all(ACCOUNT_PRODUCTS.map(async product=>{
  try{
   const config=await api(product.id+'/config');
   if(config.enabled!==true||!['sandbox','live'].includes(config.mode)||(config.sku!==undefined&&config.sku!==product.sku))throw Error('unavailable');
   if(config.mode==='live'&&(!Number.isSafeInteger(config.amount)||config.amount<=0||config.currency!=='eur'))throw Error('unavailable');
   const history=await api(product.id+'/orders');
   if(!Array.isArray(history.orders)||history.orders.length>20||!history.orders.every(validOrder)||new Set(history.orders.map(o=>o.id)).size!==history.orders.length)throw Error('unavailable');
   let balance=null,refundReviewRequired=null;
   if(product.id==='rfq-credit'){
    if(!Number.isSafeInteger(config.balance)||config.balance<0||config.balance>1000000||typeof config.refundReviewRequired!=='boolean')throw Error('unavailable');
    balance=config.balance;refundReviewRequired=config.refundReviewRequired;
   }
   return {product,available:true,mode:config.mode,orders:history.orders.map(({id,language,status,createdAt})=>({id,language,status,createdAt})),balance,refundReviewRequired};
  }catch{return {product,available:false,mode:null,orders:[],balance:null,refundReviewRequired:null};}
 }));
}
const COPY={
 de:{unavailable:'Bestellungen konnten nicht abgerufen werden. Derzeit ist kein Zugriff bestätigt.',test:'TEST · Kein echter Kauf',live:'Bestellungen',empty:'Keine Bestellungen in diesem Bereich.',pending:'Zahlung nicht bestätigt',paid:'Zahlung bestätigt',revoked:'Erstattung / Zugriff gesperrt',payment_failed:'Zahlung fehlgeschlagen',credit:'Verbleibende RFQ-Guthaben',hold:'Guthaben gesperrt: Erstattung wird geprüft.',open:'Zum Produkt',download:'Herunterladen',testDownload:'Testdatei herunterladen',reference:'Referenz',latest:'Letzte 20 Bestellungen'},
 sr:{unavailable:'Narudžbine trenutno nisu učitane. Pristup nije potvrđen.',test:'TEST · Nije stvarna kupovina',live:'Narudžbine',empty:'Nema narudžbina u ovoj oblasti.',pending:'Plaćanje nije potvrđeno',paid:'Plaćanje potvrđeno',revoked:'Refundacija / pristup blokiran',payment_failed:'Plaćanje nije uspelo',credit:'Preostali RFQ krediti',hold:'Krediti su blokirani: refundacija se proverava.',open:'Idi na proizvod',download:'Preuzmi',testDownload:'Preuzmi testni fajl',reference:'Referenca',latest:'Poslednjih 20 narudžbina'}
};
export function renderAccountProducts(container,items,language){
 const t=COPY[language==='de'?'de':'sr'],doc=container.ownerDocument;
 const node=(tag,text,className)=>{const el=doc.createElement(tag);if(text!=null)el.textContent=text;if(className)el.className=className;return el;};
 container.replaceChildren();
 for(const item of items){
  const {product,available,mode,orders,balance,refundReviewRequired}=item,card=node('article',null,'bb-purchase-card');
  card.dataset.accountProduct=product.id;card.dataset.mode=mode||'unavailable';
  card.append(node('h4',product.title));
  if(!available)card.append(node('p',t.unavailable,'bb-purchase-status'));
  else {
   card.append(node('p',mode==='sandbox'?t.test:t.live,'bb-purchase-status'));
   if(product.id==='rfq-credit'){
    card.append(node('p',refundReviewRequired?t.hold:t.credit+': '+String(balance),'bb-purchase-credit'));
   }
   if(!orders.length)card.append(node('p',t.empty));
   else {
    if(orders.length===20)card.append(node('p',t.latest));
    const list=node('ul',null,'bb-purchase-orders');
    for(const order of orders){
     const li=node('li'),date=new Intl.DateTimeFormat(language==='de'?'de-DE':'sr-Latn-RS',{dateStyle:'medium',timeZone:'UTC'}).format(order.createdAt);
     li.append(node('strong',t[order.status]+' · '+date));
     li.append(node('small',t.reference+': '+order.id));
     if(order.status==='paid'&&product.download){
      const download=node('a',(mode==='sandbox'?t.testDownload:t.download)+' '+product.download,'bb-download-link');
      download.href='/api/academy/'+product.id+'/orders/'+order.id+'/download';download.setAttribute('download','');li.append(download);
     }
     list.append(li);
    }
    card.append(list);
   }
  }
  const link=node('a',t.open,'bb-outline bb-product-link');link.href='/'+(language==='de'?'de':'sr')+'/'+product.path;card.append(link);
  container.append(card);
 }
}
