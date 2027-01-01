// The existing Stripe hosted checkout URL validator is shared. Production
// makes no request unless the owner explicitly opens the private QA URL; server auth is mandatory.
import {isCommerceTestPage,checkoutDestination,recentOrders,commerceAccountLink,commerceApiPath,pollReturnedOrder,returnedCheckoutOrder} from './autocheck-sandbox-client.mjs';
import {fetchPublicOfferConfig} from './public-product-offer.mjs';
const packages={'ACADEMY-STARTER':'starter-pack','AUTO-KIT-SR':'auto-kit-sr','AUTO-KIT-DE':'auto-kit-de','DPL-SR':'digitalna-prodaja-lokacije'};
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
export function starterOrderState(o,mode='sandbox',sku='ACADEMY-STARTER'){
 if(!UUID.test(o?.id||'')||o.sku!==sku||o.mode!==mode||o.currency!=='eur'||!Number.isSafeInteger(o.amount)||o.amount<1||o.amount>100000||!['pending','paid','revoked','payment_failed'].includes(o.status))throw Error('invalid_order');
 return {id:o.id,amount:o.amount,status:o.status,download:o.status==='paid',checkout:o.status==='pending'};
}
async function request(API,path,body){
 const r=await fetch(commerceApiPath(API+path,window.location.origin,window.location.search),{method:body===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:body===undefined?{}:{'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
 if(!r.ok)throw Object.assign(Error('request_failed'),{status:r.status});return r.json();
}
export async function connectStarterPackPanel(root){
 const sku=root.dataset.sku||'ACADEMY-STARTER';if(!Object.hasOwn(packages,sku))return;const purchaseKey=sku==='ACADEMY-STARTER'?'academy':packages[sku];const API='/api/academy/'+packages[sku]+'/';const call=(path,body)=>request(API,path,body);
 const testPage=isCommerceTestPage(window.location.origin,window.location.search);if(!testPage&&window.location.origin!=='https://daninihub.com')return;
 const de=root.dataset.locale==='de',pick=(sr,ger)=>de?ger:sr;
 const q=s=>root.querySelector(s),status=q('[data-status]'),orderBox=q('[data-order]'),prepare=q('[data-prepare]'),login=q('[data-login]'),checkout=q('[data-checkout]'),download=q('[data-download]'),refresh=q('[data-refresh]');
 login.href=commerceAccountLink(de?'de':'sr',purchaseKey,window.location.origin,window.location.search);
 const returnedId=returnedCheckoutOrder(window.location.search,'starter_pack_order');
 let order=null,busy=false,mode='sandbox';
 const say=s=>{status.textContent=s};
 const copyLive=()=>{
  root.querySelector('[data-live-badge]').textContent=pick('DIGITALNI PAKET','DIGITALPAKET');
  root.querySelector('[data-live-title]').textContent=pick('Naruči i preuzmi paket','Paket bestellen und herunterladen');
  root.querySelector('[data-live-description]').textContent=pick('Jednokratna kupovina. ZIP paket postaje dostupan nakon potvrđenog plaćanja.','Einmalkauf. Das ZIP-Paket steht nach bestätigter Zahlung bereit.');
  root.querySelector('[data-live-price-label]').textContent=pick('Ukupna cena:','Gesamtpreis:');
  prepare.textContent=pick('Naruči paket','Paket bestellen');checkout.textContent=pick('Plati karticom','Mit Karte bezahlen');
  login.textContent=pick('Nastavi kupovinu — prijava','Weiter zum Kauf — anmelden');
  login.href=commerceAccountLink(de?'de':'sr',purchaseKey,window.location.origin,window.location.search);
 };
 const consent=q('[data-consent]'),consentRow=q('[data-live-consent]');
 const hideDownload=()=>{download.hidden=true;download.removeAttribute('href')};
 const error=e=>{hideDownload();checkout.hidden=true;
  if(e?.status===401){root.hidden=false;orderBox.hidden=true;prepare.hidden=true;login.hidden=false;say(mode==='live'?pick('Prijavi se za kupovinu i siguran pristup paketu.','Melden Sie sich für den Kauf und sicheren Zugriff an.'):pick('Prijavi se postojećim testnim nalogom pa se vrati.','Melden Sie sich mit dem Testkonto an und kehren Sie hierher zurück.'));return;}
  if(e?.status===404){order=null;orderBox.hidden=true;prepare.hidden=false;say(pick('Porudžbina nije dostupna ovom nalogu.','Bestellung für dieses Konto nicht verfügbar.'));return;}
  say(mode==='live'?pick('Porudžbina nije dostupna. Osveži status; ne ponavljaj plaćanje.','Bestellung nicht verfügbar. Status aktualisieren, nicht erneut bezahlen.'):pick('Testni servis nije dostupan. Osveži status; ne ponavljaj plaćanje.','Testdienst nicht verfügbar. Status aktualisieren, nicht erneut bezahlen.'));
 };
 const render=raw=>{order=starterOrderState(raw,mode,sku);orderBox.hidden=false;prepare.hidden=true;login.hidden=true;
  q('[data-order-id]').textContent=order.id;q('[data-amount]').textContent=new Intl.NumberFormat(de?'de-DE':'sr-RS',{style:'currency',currency:'EUR'}).format(order.amount/100);
  const awaiting=mode==='live'&&order.id===returnedId&&order.status==='pending';checkout.hidden=!order.checkout||awaiting;consentRow.hidden=mode!=='live'||!order.checkout||awaiting;hideDownload();if(order.download){download.hidden=false;download.href=commerceApiPath(API+'orders/'+order.id+'/download',window.location.origin,window.location.search);}
  say(order.status==='paid'?(mode==='live'?pick('Uplata je potvrđena. Preuzmi paket.','Zahlung bestätigt. Laden Sie das Paket herunter.'):pick('Testna uplata potvrđena. Preuzmi paket.','Testzahlung bestätigt. Laden Sie das Paket herunter.')):order.status==='payment_failed'?pick('Autorizacija poništena; naplata nije izvršena. Banka može privremeno prikazivati rezervaciju.','Autorisierung aufgehoben; kein Betrag eingezogen. Ihre Bank kann die Reservierung vorübergehend anzeigen.'):order.status==='revoked'?pick('Povraćaj sredstava je ukinuo pristup preuzimanju.','Rückerstattung hat den Download widerrufen.'):(mode==='live'?pick('Čeka se potvrda uplate.','Warten auf Zahlungsbestätigung.'):pick('Čeka se potvrda testne uplate.','Warten auf bestätigte Testzahlung.')));
 };
 const run=async fn=>{if(busy)return;busy=true;for(const b of [prepare,checkout,refresh])b.disabled=true;try{await fn()}catch(e){error(e)}finally{busy=false;for(const b of [prepare,checkout,refresh])b.disabled=false;}};
 const load=id=>run(async()=>render((await call('orders/'+id)).order));
 prepare.addEventListener('click',()=>run(async()=>render((await call('orders',{language:de?'de':'sr'})).order)));
 checkout.addEventListener('click',()=>run(async()=>{if(order?.checkout){if(mode==='live'&&!consent.checked){say(pick('Potvrdi neposrednu digitalnu isporuku.','Bestätigen Sie die sofortige digitale Bereitstellung.'));return;}window.location.assign(checkoutDestination(await call('orders/'+order.id+'/checkout',mode==='live'?{immediateDeliveryConsent:true}:{}),mode));}}));
 refresh.addEventListener('click',()=>{if(order)load(order.id)});
 try{
  if(!testPage){const p=await fetchPublicOfferConfig(sku);if(!p)return;mode='live';copyLive();if(p.paymentAuthorization==='manual'&&p.billingCountry==='DE'){root.querySelector('[data-live-description]').textContent+=' '+pick('Samo sa adresom za račun i karticom izdatom u Nemačkoj. Naplata tek posle provere.','Nur mit Rechnungsadresse und Kartenausgabe in Deutschland. Abbuchung erst nach Prüfung.');checkout.textContent=pick('Autorizuj karticu i naruči','Karte autorisieren und bestellen');}}
  const c=await call('config');if(c.enabled!==true||c.mode!==mode||c.sku!==sku)return;
  root.hidden=false;prepare.hidden=false;
  const id=new URLSearchParams(window.location.search).get('starter_pack_order');
  if(UUID.test(id||'')){if(mode==='live'&&id===returnedId){await run(async()=>{const state=await pollReturnedOrder(async()=>{render((await call('orders/'+id)).order);return order.status;});if(state==='pending')say(pick('Potvrda još nije stigla. Osvežite status bez ponovnog plaćanja.','Bestätigung steht noch aus. Status aktualisieren, nicht erneut bezahlen.'));});}else await load(id);return;}
  // Reopen the current owner’s existing order without writing another order
  // or calling Stripe, even when the checkout return URL was lost.
  await run(async()=>{const recent=recentOrders(await call('orders'));if(recent.length)render((await call('orders/'+recent[0].id)).order);});
 }catch(e){if(e.status===401)error(e);}
}
