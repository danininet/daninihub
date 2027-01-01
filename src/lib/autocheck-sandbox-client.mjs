import {fetchPublicOffer} from './public-product-offer.mjs';
// Same-origin, invite-only fixture UI. No live payments or card collection; AI candidate generation is separately gated on the server.
const STAGE='https://gleaming-orangered-crow-58.hostingersite.com';
const API='/api/academy/autocheck/';
const SECTORS=new Set(['cars','trucks','trailers','tankers','construction','agriculture','industrial','parts','tyres']);
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
export const isAutoCheckStage=origin=>origin===STAGE;
// The URL is only an opt-in to a hidden config probe; the server verifies the owner.
export const isCommerceTestPage=(origin,search='')=>isAutoCheckStage(origin)||(origin==='https://daninihub.com'&&new URLSearchParams(search).get('danini_qa')==='1');
export function commerceApiPath(path,origin,search=''){
 // Only the established canonical owner QA page opts in; regular purchases are unchanged.
 return origin==='https://daninihub.com'&&isCommerceTestPage(origin,search)?path+(path.includes('?')?'&':'?')+'danini_qa=1':path;
}
export function commerceAccountLink(locale,product,origin,search=''){
 if(!['de','sr'].includes(locale)||!['autocheck','rfq','academy','auto-kit-sr','auto-kit-de','digitalna-prodaja-lokacije'].includes(product))throw Error('invalid_purchase_context');
 const qa=origin==='https://daninihub.com'&&isCommerceTestPage(origin,search);
 return '/'+locale+'/akademija/builder/?purchase='+product+(qa?'&danini_qa=1':'')+'#account';
}
const money=v=>{
 if(typeof v!=='string'||!/^\d{1,8}(?:\.\d{1,2})?$/.test(v))throw Error('invalid_amount');
 const [whole,fraction='']=v.split('.'), cents=Number(whole)*100+Number(fraction.padEnd(2,'0'));
 if(!Number.isSafeInteger(cents)||cents>1_000_000_000)throw Error('invalid_amount');
 return cents;
};
export function buildAutoCheckDraft(values,language,draftId){
 if(!UUID.test(draftId||'')||!['de','sr'].includes(language))throw Error('invalid_input');
 const text=(k,max,optional=false)=>{const s=String(values[k]??'').trim();if(s.length>max||/[\x00-\x1f\x7f]/.test(s))throw Error('invalid_input');return optional?s||null:s};
 const listing=text('listing',500),sourceUrl=text('sourceUrl',800);
 if(listing.length<10)throw Error('invalid_input');
 const priceCents=money(values.price),travelCents=money(values.travel),budgetCents=money(values.budget);
 if(!priceCents||!budgetCents)throw Error('invalid_amount');
 const input={language,listing,sourceUrl,priceCents,travelCents,budgetCents,answers:Object.fromEntries(['documents','seller','condition','costs'].map(k=>[k,text(k,300,true)]))};
 if(values.sector!==undefined&&values.sector!=='cars'){const sector=values.sector;if(!SECTORS.has(sector))throw Error('invalid_input');let parts=null;
  if(['parts','tyres'].includes(sector)){const quantity=Number(values.partQuantity);if(!Number.isInteger(quantity)||quantity<1||quantity>10000||!['any','new','used','refurbished'].includes(values.partCondition))throw Error('invalid_input');parts={equipment:text('partEquipment',100),specification:text('partSpecification',120),quantity,condition:values.partCondition,destination:text('partDestination',60)};if(!parts.equipment||!parts.specification)throw Error('invalid_input');}
  return {draftId,input:{...input,sector,parts}};
 }
 return {draftId,input};
}
export function orderReference(search){const value=new URLSearchParams(search).get('autocheck_order');return UUID.test(value||'')?value:null}
export function orderState(order){
 if(!UUID.test(order?.id||'')||!['pending','paid','revoked','payment_failed'].includes(order.status)||order.amount!==2900||order.currency!=='eur')throw Error('invalid_order');
 return {id:order.id,status:order.status,amount:order.amount,download:order.status==='paid',checkout:order.status==='pending'};
}
export function recentOrders(value){
 const orders=value?.orders;
 if(!Array.isArray(orders)||orders.length>20)throw Error('invalid_orders');
 const seen=new Set();
 return orders.map(o=>{
  if(!o||Object.keys(o).length!==4||!UUID.test(o.id||'')||seen.has(o.id)||!['sr','de'].includes(o.language)||!['pending','paid','revoked','payment_failed'].includes(o.status)||!Number.isSafeInteger(o.createdAt)||o.createdAt<0||o.createdAt>8640000000000000)throw Error('invalid_orders');
  seen.add(o.id);return {id:o.id,language:o.language,status:o.status,createdAt:o.createdAt};
 });
}
// The return URL is only a hint for read-only polling, never proof of payment.
export function returnedCheckoutOrder(search,param){
 const q=new URLSearchParams(search);
 const refs=q.getAll(param),returns=q.getAll('checkout');
 return returns.length===1&&returns[0]==='returned'&&refs.length===1&&UUID.test(refs[0])?refs[0]:null;
}
export async function pollReturnedOrder(read,delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
 for(let n=0;n<6;n++){
  if(n)await delay(2000);
  const state=await read();
  if(!['pending','paid','revoked','payment_failed'].includes(state))throw Error('invalid_order_state');
  if(state!=='pending')return state;
 }
 return 'pending';
}
export function checkoutDestination(value,mode='sandbox'){
 const id=value?.sessionId;
 if(typeof id!=='string'||!['sandbox','live'].includes(mode)||!(mode==='live'?/^cs_live_[A-Za-z0-9_-]+$/:/^cs_test_[A-Za-z0-9_-]+$/).test(id))throw Error('invalid_checkout');
 const url=new URL(value.url);
 if(url.protocol!=='https:'||url.hostname!=='checkout.stripe.com'||url.port||url.username||url.password||!['/c/pay/'+id,'/g/pay/'+id].includes(url.pathname))throw Error('invalid_checkout');
 return url.href;
}
export async function resolvePaidCandidate(config,raw,send){
 const order=orderState(raw);
 if(config?.candidateGenerationEnabled!==true||order.status!=='paid')return {state:'disabled',path:null};
 const response=await send('orders/'+order.id+'/generate-candidate',{});
 if(!['complete','reserved','failed'].includes(response?.state))throw Error('invalid_candidate');
 return {state:response.state,path:response.state==='complete'?API+'orders/'+order.id+'/candidate-pdf':null};
}
async function request(path,body){
 const res=await fetch(commerceApiPath(API+path,window.location.origin,window.location.search),{method:body===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:body===undefined?{}:{'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
 if(!res.ok)throw Object.assign(Error('request_failed'),{status:res.status});
 return res.json();
}
export async function connectAutoCheckPanel(root){
 // Return before even querying the DOM or making a request on either public site.
 const testPage=isCommerceTestPage(window.location.origin,window.location.search);if(!testPage&&window.location.origin!=='https://daninihub.com')return;
 const de=root.dataset.locale==='de',pick=(sr,ger)=>de?ger:sr,key='danini.autocheck.'+(testPage?'sandbox':'live')+'.order.'+(de?'de':'sr');
 const form=root.querySelector('form'),status=root.querySelector('[data-status]'),orderBox=root.querySelector('[data-order]'),orderId=root.querySelector('[data-order-id]'),orderAmount=root.querySelector('[data-order-amount]'),login=root.querySelector('[data-login]'),checkout=root.querySelector('[data-checkout]'),download=root.querySelector('[data-download]'),refresh=root.querySelector('[data-refresh]'),reset=root.querySelector('[data-reset]'),submit=root.querySelector('[type=submit]'),candidate=root.querySelector('[data-candidate-download]');
 login.href=commerceAccountLink(de?'de':'sr','autocheck',window.location.origin,window.location.search);
 const history=root.querySelector('[data-history]'),historyButton=root.querySelector('[data-history-load]'),historySelect=root.querySelector('[data-history-select]'),historyOpen=root.querySelector('[data-history-open]');
 const sectorField=form.querySelector('select[name=sector]'),partsFields=form.querySelector('[data-parts-fields]');
 const syncParts=()=>{if(partsFields&&sectorField){const active=['parts','tyres'].includes(sectorField.value);partsFields.hidden=!active;partsFields.disabled=!active;}};
 if(sectorField){sectorField.addEventListener('change',syncParts);syncParts();}
 const returnedId=returnedCheckoutOrder(window.location.search,'autocheck_order');
 let current=null,draftId=crypto.randomUUID(),draftFingerprint=null,busy=false,config={},mode='sandbox';
 const say=s=>{status.textContent=s};
 const q=s=>root.querySelector(s),consent=q('[data-consent]'),consentRow=q('[data-live-consent]');
 const copyLive=()=>{
  q('[data-live-badge]').textContent=pick('LIČNI AUTO-CHECK DOSIJE','PERSÖNLICHES AUTO-CHECK-KAUFDOSSIER');
  q('[data-live-title]').textContent=pick('Pripremi svoj dosije pre kupovine','Ihr persönliches Kaufdossier erstellen');
  q('[data-live-description]').textContent=pick('Unesi tehničke podatke i opis oglasa. Sistem strukturira tvoje navode, poznate troškove i otvorene dokaze i generiše AI pitanja pre nego što omogući kupovinu. Nema nezavisne provere oglasa, istorije ili stanja.','Technische Angaben und Inseratsbeschreibung eingeben. Das System strukturiert Nutzerdaten, bekannte Kosten, offene Nachweise und erstellt KI-Rückfragen vor der Kaufmöglichkeit. Keine unabhängige Prüfung von Inserat, Historie oder Zustand.');
  q('[data-live-legend]').textContent=pick('Podaci o kupovini','Kaufangaben');q('[data-live-order-title]').textContent=pick('Moj AUTO-CHECK dosije','Mein AUTO-CHECK-Dossier');
  q('[data-live-price-label]').textContent=pick('Ukupna cena:','Gesamtpreis:');submit.textContent=pick('Pripremi moj dosije','Mein Dossier vorbereiten');
  login.textContent=pick('Kupi AUTO-CHECK · 29,00 € — prijava','AUTO-CHECK kaufen · 29,00 € — anmelden');login.href=commerceAccountLink(de?'de':'sr','autocheck',window.location.origin,window.location.search);
  historyButton.textContent=pick('Moji dosijei','Meine Dossiers');checkout.textContent=pick('Plati i preuzmi dosije','Bezahlen und Dossier herunterladen');download.textContent=pick('Preuzmi lični PDF','Persönliches PDF herunterladen');reset.textContent=pick('Novi dosije','Neues Dossier');
 };

 const saved=()=>{try{return sessionStorage.getItem(key)}catch{return null}};
 const remember=id=>{try{id?sessionStorage.setItem(key,id):sessionStorage.removeItem(key)}catch{}};
 const showError=e=>{
  if(e?.status===401){form.hidden=true;orderBox.hidden=true;login.hidden=false;history.hidden=true;say(mode==='live'?pick('Prijavi se za privatni dosije.','Melden Sie sich für Ihr privates Dossier an.'):pick('Prijavi se postojećim testnim nalogom, pa se vrati na ovu stranicu.','Melden Sie sich mit dem vorhandenen Testkonto an und kehren Sie hierher zurück.'));return;}
  if(e?.status===404){current=null;remember(null);if(orderReference(window.location.search))window.history.replaceState(null,'',window.location.pathname+(testPage&&window.location.origin==='https://daninihub.com'?'?danini_qa=1':'')+'#autocheck-sandbox');orderBox.hidden=true;form.hidden=false;login.hidden=true;say(pick('Predmet nije pronađen ili nije dostupan tom nalogu.','Der Vorgang ist nicht vorhanden oder für dieses Konto nicht verfügbar.'));return;}
  if(e?.status===409){say(pick('Predmet je u drugom stanju. Osveži status; ne kreiraj novu uplatu.','Der Vorgang hat einen anderen Status. Aktualisieren Sie den Status; erstellen Sie keine erneute Zahlung.'));return;}
  say(pick('Testni servis trenutno nije dostupan ili su podaci neispravni. Pokušaj ponovo bez duplog plaćanja.','Testdienst nicht verfügbar oder ungültige Daten. Versuchen Sie es erneut ohne doppelte Zahlung.'));
 };
 const render=async raw=>{
  current=orderState(raw);remember(current.id);form.hidden=true;login.hidden=true;orderBox.hidden=false;
  orderId.textContent=current.id;orderAmount.textContent=new Intl.NumberFormat(de?'de-DE':'sr-RS',{style:'currency',currency:'EUR'}).format(current.amount/100);
  checkout.hidden=!current.checkout||mode==='live';consentRow.hidden=true;download.hidden=!current.download||(mode==='sandbox'&&config.candidateGenerationEnabled===true);
  candidate.hidden=true;candidate.removeAttribute('href');
  if(current.download&&(mode==='live'||config.candidateGenerationEnabled!==true))download.href=commerceApiPath(API+'orders/'+current.id+'/download',window.location.origin,window.location.search);else download.removeAttribute('href');
  const msg={pending:pick('Čeka se potvrda testne uplate.','Warten auf die bestätigte Testzahlung.'),paid:pick('Uplata u sandboxu potvrđena. Preuzmi svoj testni dosije.','Testzahlung bestätigt. Laden Sie Ihr Testdossier herunter.'),revoked:pick('Testna refundacija je opozvala preuzimanje.','Die Testrückerstattung hat den Download widerrufen.'),payment_failed:pick('Testna uplata nije uspela.','Die Testzahlung war nicht erfolgreich.')};
  if(mode==='live'){
   if(current.status==='pending'){
    if(current.id===returnedId){say(pick('Proverava se potvrda uplate. Ne plaćajte ponovo.','Zahlungsbestätigung wird geprüft. Bitte nicht erneut bezahlen.'));return;}
    say(pick('AI priprema pitanja za tvoj dosije pre plaćanja…','KI erstellt Rückfragen vor der Zahlung…'));
    try{const out=await request('orders/'+current.id+'/generate-candidate',{});
     if(out.state==='complete'){checkout.hidden=false;consentRow.hidden=false;say(pick('Dosije je pripremljen. Plati za privatni PDF.','Dossier vorbereitet. Bezahlen und privates PDF herunterladen.'));}
     else say(pick('Dosije nije završen. Plaćanje nije dozvoljeno.','Dossier nicht abgeschlossen. Zahlung nicht möglich.'));
    }catch{say(pick('AI trenutno nije dostupan. Nije izvršena naplata.','KI derzeit nicht verfügbar. Keine Zahlung erfolgt.'));}
   }else say(current.status==='paid'?pick('Plaćanje potvrđeno. Preuzmi svoj dosije.','Zahlung bestätigt. Laden Sie Ihr Dossier herunter.'):current.status==='payment_failed'&&config.paymentAuthorization==='manual'?pick('Autorizacija je poništena; naplata nije izvršena. Banka može privremeno prikazivati rezervaciju.','Die Autorisierung wurde aufgehoben; es wurde kein Betrag eingezogen. Ihre Bank kann die Reservierung vorübergehend anzeigen.'):pick('Dosije nije dostupan za preuzimanje.','Dossier nicht zum Download verfügbar.'));
   return;
  }
  say(msg[current.status]);
  if(config.candidateGenerationEnabled===true&&current.status==='paid'){
   say(pick('Potvrđena testna uplata. Pripremam privatnog AI kandidata…','Testzahlung bestätigt. Privater KI-Kandidat wird erstellt…'));
   try{
    const out=await resolvePaidCandidate(config,raw,request);
    if(out.state==='complete'){candidate.href=commerceApiPath(out.path,window.location.origin,window.location.search);candidate.hidden=false;say(pick('Privatni AI kandidat je spreman za pregled i preuzimanje. Nije komercijalna analiza.','Privater KI-Kandidat ist zur Prüfung und zum Download bereit. Keine kommerzielle Analyse.'));}
    else if(out.state==='reserved')say(pick('Obrada je rezervisana. Osveži status; ne plaćaj ponovo.','Erstellung reserviert. Status aktualisieren, nicht erneut zahlen.'));
    else say(pick('AI kandidat nije napravljen. Testni dosije nije zamenjen neproverenim rezultatom. Ne plaćaj ponovo.','KI-Kandidat nicht erstellt. Kein Ersatz durch ein ungeprüftes Ergebnis. Nicht erneut zahlen.'));
   }catch{say(pick('Privatni AI rezultat trenutno nije dostupan. Ne plaćaj ponovo; osveži status ili koristi podršku.','Privates KI-Ergebnis derzeit nicht verfügbar. Nicht erneut zahlen; Status aktualisieren oder Support nutzen.'));}
  }
 };
 const run=async fn=>{if(busy)return;busy=true;for(const b of [submit,checkout,refresh,reset,historyButton,historyOpen])b.disabled=true;try{await fn()}catch(e){showError(e)}finally{busy=false;for(const b of [submit,checkout,refresh,reset,historyButton,historyOpen])b.disabled=false;}};
 const read=id=>run(async()=>{const v=await request('orders/'+id);await render(v.order)});
 const recover=async()=>{
  const data=recentOrders(await request('orders'));
  historySelect.replaceChildren();
  historySelect.hidden=historyOpen.hidden=data.length===0;
  if(!data.length){say(mode==='live'?pick('Nema prethodnih dosijea.','Keine früheren Dossiers.'):pick('Nema sačuvanih testnih predmeta na ovom nalogu.','Keine gespeicherten Testvorgänge für dieses Konto.'));return;}
  const labels={pending:pick('Čeka uplatu','Zahlung offen'),paid:mode==='live'?pick('Plaćeno','Bezahlt'):pick('Plaćeno (test)','Bezahlt (Test)'),revoked:pick('Refundirano','Erstattet'),payment_failed:pick('Uplata nije uspela','Zahlung fehlgeschlagen')};
  for(const entry of data){const option=document.createElement('option');option.value=entry.id;option.textContent=new Intl.DateTimeFormat(de?'de-DE':'sr-RS',{dateStyle:'short',timeStyle:'short'}).format(entry.createdAt)+' · '+entry.language.toUpperCase()+' · '+labels[entry.status]+' · '+entry.id.slice(0,8);historySelect.append(option);}
  say(pick('Izaberi postojeći predmet. Ne moraš ponovo da platiš.','Vorhandenen Vorgang auswählen. Keine erneute Zahlung erforderlich.'));
 };
 historyButton.addEventListener('click',()=>run(recover));
 historyOpen.addEventListener('click',()=>{if(UUID.test(historySelect.value||''))read(historySelect.value)});

 form.addEventListener('submit',e=>{e.preventDefault();run(async()=>{
  const values=Object.fromEntries(new FormData(form)),fingerprint=JSON.stringify(values);
  if(draftFingerprint!==null&&draftFingerprint!==fingerprint)draftId=crypto.randomUUID();draftFingerprint=fingerprint;
  const draft=buildAutoCheckDraft(values,de?'de':'sr',draftId);
  say(mode==='live'?pick('Pripremam tvoj dosije…','Ihr Dossier wird vorbereitet…'):pick('Pripremam testni predmet…','Testvorgang wird vorbereitet…'));
  const r=await request('orders',draft);await render(r.order);
 })});
 checkout.addEventListener('click',()=>run(async()=>{
  if(!current?.checkout)return;
  if(mode==='live'&&!consent.checked){say(pick('Potvrdi neposrednu digitalnu isporuku.','Bestätigen Sie die sofortige digitale Bereitstellung.'));return;}say(mode==='live'?pick('Otvaram Stripe…','Stripe wird geöffnet…'):pick('Otvaram isključivo Stripe sandbox…','Stripe-Sandbox wird geöffnet…'));
  const r=await request('orders/'+current.id+'/checkout',mode==='live'?{immediateDeliveryConsent:true}:{});window.location.assign(checkoutDestination(r,mode));
 }));
 refresh.addEventListener('click',()=>{if(current?.id)read(current.id)});
 reset.addEventListener('click',()=>{current=null;remember(null);orderBox.hidden=true;form.hidden=false;login.hidden=true;draftId=crypto.randomUUID();draftFingerprint=null;form.reset();syncParts();download.removeAttribute('href');candidate.hidden=true;candidate.removeAttribute('href');say(mode==='live'?pick('Novi dosije.','Neues Dossier.'):pick('Novi testni predmet.','Neuer Testvorgang.'));window.history.replaceState(null,'',window.location.pathname+(testPage&&window.location.origin==='https://daninihub.com'?'?danini_qa=1':'')+'#autocheck-sandbox')});
 try{if(!testPage){const p=await fetchPublicOffer('AUTO-CHECK');if(!p)return;mode='live';copyLive();}const c=await request('config');if(c.enabled!==true||c.mode!==mode||c.fixtureOnly!==(mode==='sandbox'))return;config=c;if(config.paymentAuthorization==='manual'&&config.billingCountry==='DE'){q('[data-live-description]').textContent+=' '+pick('Kupovina je dostupna sa adresom za račun i karticom izdatom u Nemačkoj. Iznos se rezerviše, a naplaćuje tek posle provere.','Der Kauf ist mit Rechnungsadresse und Kartenausgabe in Deutschland möglich. Der Betrag wird zunächst reserviert und erst nach Prüfung eingezogen.');checkout.textContent=pick('Autorizuj karticu i naruči','Karte autorisieren und bestellen');}root.hidden=false;form.hidden=false;history.hidden=false;const id=orderReference(window.location.search)||saved();if(UUID.test(id||'')){if(mode==='live'&&id===returnedId){await run(async()=>{const state=await pollReturnedOrder(async()=>{const v=await request('orders/'+id);await render(v.order);return current.status;});if(state==='pending')say(pick('Potvrda još nije stigla. Osvežite status bez ponovnog plaćanja.','Bestätigung steht noch aus. Status aktualisieren, nicht erneut bezahlen.'));});}else await read(id);}else say(mode==='live'?pick('Unesi stvarne tehničke podatke bez ličnih podataka trećih lica.','Geben Sie technische Angaben ohne personenbezogene Daten Dritter ein.'):pick('Koristi izmišljene podatke i Stripe test karticu.','Nutzen Sie fiktive Daten und die Stripe-Testkarte.'));}
 catch(e){if(e.status===401){root.hidden=false;showError(e)}}
}
