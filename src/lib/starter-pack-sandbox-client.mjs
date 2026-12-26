// The existing Stripe hosted checkout URL validator is shared. Production
// makes no request unless the owner explicitly opens the private QA URL; server auth is mandatory.
import {isCommerceTestPage,checkoutDestination,recentOrders} from './autocheck-sandbox-client.mjs';
const API='/api/academy/starter-pack/';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
export function starterOrderState(o){
 if(!UUID.test(o?.id||'')||o.sku!=='ACADEMY-STARTER'||o.mode!=='sandbox'||o.currency!=='eur'||!Number.isSafeInteger(o.amount)||o.amount<1||o.amount>100000||!['pending','paid','revoked'].includes(o.status))throw Error('invalid_order');
 return {id:o.id,amount:o.amount,status:o.status,download:o.status==='paid',checkout:o.status==='pending'};
}
async function request(path,body){
 const r=await fetch(API+path,{method:body===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:body===undefined?{}:{'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
 if(!r.ok)throw Object.assign(Error('request_failed'),{status:r.status});return r.json();
}
export async function connectStarterPackPanel(root){
 if(!isCommerceTestPage(window.location.origin,window.location.search))return;
 const de=root.dataset.locale==='de',pick=(sr,ger)=>de?ger:sr;
 const q=s=>root.querySelector(s),status=q('[data-status]'),orderBox=q('[data-order]'),prepare=q('[data-prepare]'),login=q('[data-login]'),checkout=q('[data-checkout]'),download=q('[data-download]'),refresh=q('[data-refresh]');
 let order=null,busy=false;
 const say=s=>{status.textContent=s};
 const hideDownload=()=>{download.hidden=true;download.removeAttribute('href')};
 const error=e=>{hideDownload();checkout.hidden=true;
  if(e?.status===401){root.hidden=false;orderBox.hidden=true;prepare.hidden=true;login.hidden=false;say(pick('Prijavi se postojećim testnim nalogom pa se vrati.','Melden Sie sich mit dem Testkonto an und kehren Sie hierher zurück.'));return;}
  if(e?.status===404){order=null;orderBox.hidden=true;prepare.hidden=false;say(pick('Porudžbina nije dostupna ovom nalogu.','Bestellung für dieses Konto nicht verfügbar.'));return;}
  say(pick('Testni servis nije dostupan. Osveži status; ne ponavljaj plaćanje.','Testdienst nicht verfügbar. Status aktualisieren, nicht erneut bezahlen.'));
 };
 const render=raw=>{order=starterOrderState(raw);orderBox.hidden=false;prepare.hidden=true;login.hidden=true;
  q('[data-order-id]').textContent=order.id;q('[data-amount]').textContent=new Intl.NumberFormat(de?'de-DE':'sr-RS',{style:'currency',currency:'EUR'}).format(order.amount/100);
  checkout.hidden=!order.checkout;hideDownload();if(order.download){download.hidden=false;download.href=API+'orders/'+order.id+'/download';}
  say(order.status==='paid'?pick('Testna uplata potvrđena. Preuzmi paket.','Testzahlung bestätigt. Laden Sie das Paket herunter.'):order.status==='revoked'?pick('Refundacija je opozvala preuzimanje.','Rückerstattung hat den Download widerrufen.'):pick('Čeka se potvrda testne uplate.','Warten auf bestätigte Testzahlung.'));
 };
 const run=async fn=>{if(busy)return;busy=true;for(const b of [prepare,checkout,refresh])b.disabled=true;try{await fn()}catch(e){error(e)}finally{busy=false;for(const b of [prepare,checkout,refresh])b.disabled=false;}};
 const load=id=>run(async()=>render((await request('orders/'+id)).order));
 prepare.addEventListener('click',()=>run(async()=>render((await request('orders',{language:de?'de':'sr'})).order)));
 checkout.addEventListener('click',()=>run(async()=>{if(order?.checkout)window.location.assign(checkoutDestination(await request('orders/'+order.id+'/checkout',{})));}));
 refresh.addEventListener('click',()=>{if(order)load(order.id)});
 try{
  const c=await request('config');if(c.enabled!==true||c.mode!=='sandbox'||c.sku!=='ACADEMY-STARTER')return;
  root.hidden=false;prepare.hidden=false;
  const id=new URLSearchParams(window.location.search).get('starter_pack_order');
  if(UUID.test(id||'')){await load(id);return;}
  // Reopen the current owner’s existing order without writing another order
  // or calling Stripe, even when the checkout return URL was lost.
  await run(async()=>{const recent=recentOrders(await request('orders'));if(recent.length)render((await request('orders/'+recent[0].id)).order);});
 }catch(e){if(e.status===401)error(e);}
}
