for(const root of document.querySelectorAll('[data-document-analyzer]')){
 const $=s=>root.querySelector('[data-doc-'+s+']');
 const de=root.dataset.language==='de',lang=de?'de':'sr';
 const t=(a,b)=>de?a:b;
 const status=$('status'),controls=$('controls'),run=$('run'),check=$('check'),text=$('text'),kind=$('kind'),redacted=$('redacted'),result=$('result'),captcha=$('captcha'),clear=$('clear'),file=$('file'),allowance=$('allowance');
 if(![status,controls,run,check,text,kind,redacted,result,captcha,clear,file,allowance].every(Boolean))continue;
 let widget=null,token='',ready=false,busy=false,remaining=null;
 const displayAllowance=data=>{const a=data?.allowance;if(!Number.isInteger(a?.remaining)||a.remaining<0||a.remaining>2){remaining=null;allowance.textContent=t('Restkapazität nicht verfügbar.','Preostala kvota nije dostupna.');return;}remaining=a.remaining;allowance.textContent=t('Restkapazität (nicht garantiert): ','Preostala kvota (nije garantovana): ')+remaining;};
 const update=()=>{run.disabled=!ready||busy||remaining===0||!token||!redacted.checked||text.value.trim().length<40||new TextEncoder().encode(text.value).length>6000;check.disabled=busy;clear.disabled=busy;kind.disabled=busy;text.disabled=busy;redacted.disabled=busy;file.disabled=busy;};
 const reset=()=>{token='';if(widget!==null)window.turnstile?.reset(widget);update();};
 function loadCaptcha(){
  if(window.turnstile)return Promise.resolve();
  return new Promise((resolve,reject)=>{let script=document.querySelector('script[src^="https://challenges.cloudflare.com/turnstile/v0/api.js"]');const timer=setTimeout(()=>reject(Error('timeout')),10000);const done=()=>{clearTimeout(timer);window.turnstile?resolve():reject(Error('captcha'))};if(!script){script=document.createElement('script');script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';script.async=true;script.addEventListener('load',done,{once:true});script.addEventListener('error',()=>{clearTimeout(timer);reject(Error('captcha'))},{once:true});document.head.append(script);}else{script.addEventListener('load',done,{once:true});if(window.turnstile)done();}});
 }
 check.addEventListener('click',async()=>{
  if(busy)return;busy=true;ready=false;controls.hidden=true;token='';result.replaceChildren();update();
  try{
   const response=await fetch('/api/academy/documents/status',{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(8000)});
   if(response.status===401){status.textContent=t('Bitte zuerst im eingeladenen Akademie-Konto anmelden.','Prvo se prijavi u pozvani nalog Akademije.');return;}
   if(!response.ok)throw Error('status');
   const data=await response.json();
   if(data.enabled!==true||data.mode!=='invited_test_only'||typeof data.siteKey!=='string'){status.textContent=t('Test derzeit nicht freigegeben.','Test trenutno nije odobren.');return;}
   displayAllowance(data);await loadCaptcha();if(widget!==null)window.turnstile.remove(widget);
   controls.hidden=false;
   widget=window.turnstile.render(captcha,{sitekey:data.siteKey,action:'danini-document',callback:value=>{token=value;update();},'expired-callback':()=>{token='';update();},'error-callback':()=>{token='';update();}});
   ready=true;status.textContent=t('Testzugang bestätigt. Verbleibendes Kontingent wird serverseitig geprüft.','Testni pristup potvrđen. Server proverava preostalu kvotu.');
  }catch{ready=false;controls.hidden=true;status.textContent=t('Testzugang oder Sicherheitsprüfung nicht verfügbar.','Testni pristup ili bezbednosna provera nisu dostupni.');}
  finally{busy=false;update();}
 });
 text.addEventListener('input',()=>{redacted.checked=false;result.replaceChildren();update()});
 file.addEventListener('change',async()=>{const selected=file.files?.[0];file.value='';if(!selected||busy||!ready)return;busy=true;redacted.checked=false;result.replaceChildren();update();try{if(!/\.txt$/i.test(selected.name)||selected.size>6000)throw Error('file');const value=new TextDecoder('utf-8',{fatal:true}).decode(await selected.arrayBuffer());if(/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value))throw Error('binary');text.value=value;status.textContent=t('Datei lokal gelesen. Bitte Angaben anonymisieren und bestätigen.','Datoteka je lokalno pročitana. Anonimizuj podatke i potvrdi.');}catch{text.value='';status.textContent=t('Nur gültige UTF-8-TXT-Dateien bis 6.000 Byte.','Samo ispravne UTF-8 TXT datoteke do 6.000 bajtova.');}finally{busy=false;update();}});kind.addEventListener('change',()=>result.replaceChildren());redacted.addEventListener('change',update);
 clear.addEventListener('click',()=>{text.value='';redacted.checked=false;result.replaceChildren();reset()});
 run.addEventListener('click',async()=>{
  update();if(run.disabled)return;busy=true;const excerpt=text.value.trim(),verification=token;token='';update();result.replaceChildren();
  status.textContent=t('KI verarbeitet den Auszug …','AI obrađuje odlomak …');
  try{
   const response=await fetch('/api/academy/documents/analyze',{method:'POST',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(25000),headers:{'content-type':'application/json'},body:JSON.stringify({language:lang,kind:kind.value,text:excerpt,redacted:true,turnstileToken:verification})});
   if(response.status===429){status.textContent=t('Gemeinsames Tageslimit erreicht.','Zajednička dnevna kvota je potrošena.');return;}
   if(response.status===401){ready=false;controls.hidden=true;status.textContent=t('Bitte erneut anmelden.','Prijavi se ponovo.');return;}
   if(!response.ok)throw Error('response');
   const data=await response.json();
   if(data.aiUsed!==true||data.unverified!==true||data.requiresHuman!==true||!Array.isArray(data.items)||data.items.length<1||data.items.length>5)throw Error('result');
   const labels={obligation:t('Verpflichtung','Obaveza'),deadline:t('Frist','Rok'),requirement:t('Anforderung','Zahtev'),question:t('Prüffrage','Pitanje za proveru')};
   const fragment=document.createDocumentFragment(),heading=document.createElement('h3');heading.textContent=t('KI-Ergebnis – ungeprüft','AI rezultat – neproveren');fragment.append(heading);
   for(const item of data.items){if(!Object.hasOwn(labels,item.type)||typeof item.quote!=='string'||!excerpt.includes(item.quote)||typeof item.note!=='string')throw Error('item');const section=document.createElement('section'),h=document.createElement('h4'),quote=document.createElement('blockquote'),note=document.createElement('p');h.textContent=labels[item.type];quote.textContent=item.quote;note.textContent=item.note;section.append(h,quote,note);fragment.append(section);}
   result.append(fragment);status.textContent=t('Auswertung erstellt. Menschliche Prüfung erforderlich.','Rezultat je izrađen. Potrebna je ljudska provera.');
  }catch{result.replaceChildren();status.textContent=t('Keine bestätigte KI-Auswertung verfügbar.','Nema potvrđenog AI rezultata.');}
  finally{try{const r=await fetch('/api/academy/documents/status',{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(8000)});displayAllowance(r.ok?await r.json():null);}catch{displayAllowance(null);}busy=false;reset();}
 });
 update();
}
