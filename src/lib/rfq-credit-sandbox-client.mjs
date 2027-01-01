import {catalogPrice,fetchPublicOffer,APPROVED_CATALOG_PRICES} from './public-product-offer.mjs';
import {checkoutDestination,isCommerceTestPage,commerceAccountLink,commerceApiPath,pollReturnedOrder,returnedCheckoutOrder} from './autocheck-sandbox-client.mjs';
const api='/api/academy/rfq-credit/';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
export function rfqCreditOrderState(o,mode='sandbox'){
 if(o?.sku!=='RFQ-10'||o.mode!==mode||o.currency!=='eur'||(mode==='sandbox'?![1234,APPROVED_CATALOG_PRICES['RFQ-10']].includes(o.amount):!Number.isSafeInteger(o.amount)||o.amount<1||o.amount>100000)||!uuid.test(o.id||'')||!['pending','paid','revoked','payment_failed'].includes(o.status))throw Error('invalid_order');
 return {id:o.id,checkout:o.status==='pending',status:o.status};
}
async function request(path,body){
 const res=await fetch(commerceApiPath(api+path,window.location.origin,window.location.search),{method:body===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:body===undefined?{}:{'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const json=await res.json().catch(()=>({}));if(!res.ok)throw Object.assign(Error(json.error||'request_failed'),{status:res.status});return json;
}
export async function connectRfqCreditSandbox(root){
 const testPage=isCommerceTestPage(window.location.origin,window.location.search);if(!testPage&&window.location.origin!=='https://daninihub.com')return;
 const lang=root.dataset.locale==='de'?'de':'sr',t=(de,sr)=>lang==='de'?de:sr,$=s=>root.querySelector('[data-credit-'+s+']');
 const controls=$('controls'),login=$('login'),status=$('status'),history=$('history'),prepare=$('prepare'),checkout=$('checkout'),refresh=$('refresh'),run=$('run'),download=$('download'),result=$('result'),output=$('output');
 login.href=commerceAccountLink(lang,'rfq',window.location.origin,window.location.search);
 const fields=root.closest('#offer-draft')?.querySelector('[data-offer-tool]');
 const returnedId=returnedCheckoutOrder(window.location.search,'rfq_credit_order');
 let current=null,busy=false,pendingDraft=null,mode='sandbox',manual=false;
 const consent=$('consent'),consentRow=$('live-consent');
 const say=m=>{status.textContent=m};
 const copyLive=()=>{
  $('live-badge').textContent=t('DIGITALES PRODUKT','DIGITALNI PROIZVOD');
  $('live-description').textContent=t('Einmalkauf: zehn zusätzliche Vorgänge. Rückfragen ohne Angebot und wiederholter Abruf verbrauchen kein weiteres Guthaben.','Jednokratna kupovina: deset dodatnih upita. Potpitanja bez ponude i ponovni prikaz ne troše dodatne kredite.');
  login.textContent=t('RFQ-10 kaufen','Kupi RFQ-10')+' · '+catalogPrice(lang,'RFQ-10')+' — '+t('weiter zur Anmeldung','nastavi na prijavu');
  login.href=commerceAccountLink(lang,'rfq',window.location.origin,window.location.search);
  prepare.textContent=t('RFQ-10 kaufen','Kupi RFQ-10')+' · '+catalogPrice(lang,'RFQ-10');
  checkout.textContent=t('Mit Karte bezahlen','Plati karticom');
 };
 const signInNotice=()=>say(t('Melden Sie sich an oder erstellen Sie ein Konto. Danach gelangen Sie zurück zur Bestellung.','Prijavi se ili otvori nalog. Nakon toga vraćaš se na naručivanje.'));
 const draftKey='danini.rfq.credit.'+(testPage?'sandbox':'live')+'.draft';
 const saved=()=>{try{return sessionStorage.getItem(draftKey)}catch{return null}};
 const persist=v=>{pendingDraft=v;try{if(v)sessionStorage.setItem(draftKey,v);else sessionStorage.removeItem(draftKey)}catch{}};
 const showBalance=n=>{if(!Number.isSafeInteger(n)||n<0)throw Error('invalid_balance');$('balance').textContent=String(n)};
 const clearOutput=()=>{output.value='';result.hidden=download.hidden=true;};
 const showOrder=o=>{current=rfqCreditOrderState(o,mode);$('order').hidden=false;$('id').textContent=o.id;$('amount').textContent=new Intl.NumberFormat(lang==='de'?'de-DE':'sr-RS',{style:'currency',currency:'EUR'}).format(o.amount/100);const awaiting=mode==='live'&&current.id===returnedId&&current.status==='pending';checkout.hidden=!current.checkout||awaiting;consentRow.hidden=mode!=='live'||!current.checkout||awaiting;prepare.disabled=current.checkout;if(!current.checkout)persist(null);if(current.status==='revoked')clearOutput();if(current.status==='payment_failed'){clearOutput();say(manual?t('Autorisierung aufgehoben; kein Betrag eingezogen. Ihre Bank kann die Reservierung vorübergehend anzeigen.','Autorizacija poništena; naplata nije izvršena. Banka može privremeno prikazivati rezervaciju.'):t('Zahlung fehlgeschlagen.','Uplata nije uspela.'));}};
 const recent=async()=>{const r=await request('orders');history.replaceChildren(new Option(t('Neue Bestellung','Nova porudžbina'),''));
  if(!Array.isArray(r.orders)||r.orders.length>20)throw Error('invalid_history');
  for(const item of r.orders){if(!uuid.test(item.id||'')||!['pending','paid','revoked','payment_failed'].includes(item.status))throw Error('invalid_history');history.append(new Option(item.id.slice(0,8)+' · '+({pending:t('offen','čeka uplatu'),paid:mode==='live'?t('bezahlt','plaćeno'):t('bezahlt TEST','plaćeno TEST'),revoked:t('erstattet','refundirano'),payment_failed:t('Zahlung fehlgeschlagen','uplata nije uspela')})[item.status],item.id));}
  if(current)history.value=current.id;
 };
 const read=async id=>{if(!uuid.test(id||''))return;const r=await request('orders/'+id);showOrder(r.order);showBalance(r.balance);};
 const work=async fn=>{if(busy)return;busy=true;for(const b of [prepare,checkout,refresh,run,history])b.disabled=true;try{await fn()}catch(e){
  if(e.status===401){controls.hidden=true;login.hidden=false;}
  if(e.message==='account_refund_review_required'||e.message==='insufficient_credits')clearOutput();
  say(e.message==='account_refund_review_required'?t('Rückerstattung: Prüfung erforderlich.','Refundacija: potrebna provera.'):e.message==='insufficient_credits'?t('Keine weiteren Vorgänge verfügbar.','Nema preostalih upita.'):(mode==='live'?t('Bestellung nicht verfügbar. Nicht erneut bezahlen.','Porudžbina nedostupna. Ne plaćajte ponovo.'):t('Testdienst nicht verfügbar oder ungültiger Vorgang. Nicht erneut zahlen.','Test servis nedostupan ili neispravan upit. Ne plaćajte ponovo.')));
 }finally{busy=false;for(const b of [prepare,checkout,refresh,run,history])b.disabled=false;prepare.disabled=!!current?.checkout;}};
 prepare.addEventListener('click',()=>work(async()=>{if(current?.checkout)return;const id=saved()||pendingDraft||crypto.randomUUID();persist(id);const r=await request('orders',{language:lang,draftId:id});showOrder(r.order);await recent();say(mode==='live'?t('Bestellung erstellt.','Porudžbina pripremljena.'):t('Testbestellung erstellt.','Testna porudžbina pripremljena.'));}));
 checkout.addEventListener('click',()=>work(async()=>{if(!current?.checkout)return;if(mode==='live'&&!consent.checked){say(t('Bestätigen Sie die sofortige digitale Bereitstellung.','Potvrdite neposrednu digitalnu isporuku.'));return;}const r=await request('orders/'+current.id+'/checkout',mode==='live'?{immediateDeliveryConsent:true}:{});window.location.assign(checkoutDestination(r,mode));}));
 refresh.addEventListener('click',()=>work(async()=>{if(current)await read(current.id);else showBalance((await request('config')).balance);await recent();}));
 history.addEventListener('change',()=>work(async()=>{if(history.value)await read(history.value);else{current=null;$('order').hidden=checkout.hidden=true;}}));
 run.addEventListener('click',()=>work(async()=>{clearOutput();if(!fields)throw Error('missing_fields');
  const get=k=>fields.querySelector('[data-'+k+']')?.value?.trim()||'';
  const r=await request('run',{language:lang,service:get('service'),quantity:get('quantity'),unit:get('unit'),extra:get('extra'),destination:get('destination'),requestedDate:get('requested-date')});
  if(r.productId!=='RFQ-10'||r.sandbox!==(mode==='sandbox')||typeof r.draft?.text!=='string')throw Error('invalid_result');
  showBalance(r.balance);output.value=r.draft.text;result.hidden=download.hidden=false;say(r.freeClarification?t('Rückfrage: kein Guthaben verbraucht.','Potpitanja: kredit nije potrošen.'):r.duplicate?t('Vorgang bereits bearbeitet. Kein weiterer Abzug.','Upit je već obrađen. Kredit nije ponovo potrošen.'):t('Entwurf erstellt. Ein Vorgang verbraucht.','Nacrt napravljen. Potrošen jedan upit.'));
 }));
 download.addEventListener('click',()=>{if(!output.value)return;const url=URL.createObjectURL(new Blob([output.value],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=mode==='live'?'DANINI-RFQ-Entwurf.txt':'DANINI-RFQ-Entwurf-TEST.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
 try{if(!testPage){const p=await fetchPublicOffer('RFQ-10');if(!p)return;mode='live';copyLive();root.hidden=false;login.hidden=false;signInNotice();}const c=await request('config');if(c.enabled!==true||c.sku!=='RFQ-10'||c.mode!==mode)return;manual=c.paymentAuthorization==='manual'&&c.billingCountry==='DE';if(manual){$('live-description').textContent+=' '+t('Nur mit Rechnungsadresse und Kartenausgabe in Deutschland. Der Betrag wird zunächst reserviert und erst nach Prüfung eingezogen.','Samo sa adresom za račun i karticom izdatom u Nemačkoj. Iznos se rezerviše, a naplaćuje tek posle provere.');checkout.textContent=t('Karte autorisieren und bestellen','Autorizuj karticu i naruči');}root.hidden=false;login.hidden=true;controls.hidden=false;say('');showBalance(c.balance);
  const id=new URLSearchParams(location.search).get('rfq_credit_order');if(uuid.test(id||'')){if(mode==='live'&&id===returnedId){await work(async()=>{const state=await pollReturnedOrder(async()=>{await read(id);return current.status;});if(state==='pending')say(t('Bestätigung steht noch aus. Status aktualisieren, nicht erneut bezahlen.','Potvrda još nije stigla. Osvežite status bez ponovnog plaćanja.'));else if(state==='paid')say(t('Zahlung bestätigt. Ihr Guthaben ist verfügbar.','Uplata potvrđena. Krediti su dostupni.'));else if(state==='revoked')say(t('Erstattung: Zugang widerrufen.','Povraćaj sredstava: pristup opozvan.'));});}else await read(id);}await recent();
 }catch(e){if(e.status===401){root.hidden=false;login.hidden=false;controls.hidden=true;if(mode==='live')signInNotice();}else if(root.hidden===false)say(mode==='live'?t('Bestellstatus derzeit nicht verfügbar. Bitte erneut anmelden.','Status narudžbine trenutno nije dostupan. Prijavi se ponovo.'):t('Teststatus konnte nicht gelesen werden.','Status testa nije dostupan.'));}
}
