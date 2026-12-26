'use strict';
(() => {
 const params=new URLSearchParams(location.search);
 const keys=['utm_source','utm_medium','utm_campaign','utm_content'];
 const safe=(key)=>{const v=params.get(key)||'';return /^[a-z0-9_-]{1,60}$/i.test(v)?v:'';};
 const campaign=new URLSearchParams();
 for(const key of keys){const value=safe(key);if(value)campaign.set(key,value);}
 for(const link of document.querySelectorAll('[data-campaign-link]')){
  if(campaign.size)link.href=link.getAttribute('href')+'?'+campaign.toString();
 }
 const sources=keys.map(k=>safe(k)?k+'='+safe(k):'').filter(Boolean).join(' / ');
 const saveFile=(name,body,type)=>{
  const url=URL.createObjectURL(new Blob([body],{type})),a=document.createElement('a');
  a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
 };
 const sampleButton=document.querySelector('#download-sample');
 if(sampleButton)sampleButton.addEventListener('click',()=>{
  const report=document.querySelector('#sample-report').cloneNode(true);
  report.querySelectorAll('img').forEach(img=>img.remove());
  const lang=document.body.dataset.locale==='de'?'de':'sr-Latn';
  const style='body{font:15px/1.5 system-ui,sans-serif;color:#142033;margin:32px auto;max-width:900px;padding:0 20px}header{border-bottom:2px solid #d5ab22;padding:12px 0;margin-bottom:24px}header strong{display:block;font-size:26px}header small{display:block;color:#526274}h3{font-size:30px;margin:15px 0 0}h4{font-size:17px;margin:0 0 10px}.report-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.report-grid>div{border:1px solid #cbd6e2;border-radius:10px;padding:16px;break-inside:avoid}dl{margin:0}dl>div{display:flex;justify-content:space-between;gap:12px;border-bottom:1px solid #ddd;padding:7px 0}dd{font-weight:bold;text-align:right;margin:0}.report-gap{background:#fff9e7}.report-decision{border-left:4px solid #246b56;padding:16px;background:#edf5f2;margin-top:18px}.note{font-size:13px;color:#526274}@media(max-width:600px){.report-grid{grid-template-columns:1fr}}@media print{body{margin:0;padding:0}.report-grid{grid-template-columns:1fr 1fr}}';
  saveFile('AutoDanini-Beispiel-'+lang+'.html','<!doctype html><html lang="'+lang+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AutoDanini Dossier</title><style>'+style+'</style></head><body>'+report.outerHTML+'</body></html>','text/html;charset=utf-8');
 });
 // A product is only purchasable after the canonical DANINI runtime attests
 // LIVE availability and the approved price. No payment or personal data is
 // sent by this check. On the public AutoDanini origin check once at page load.
 const check=document.querySelector('[data-autocheck-config]');
 const available=document.querySelector('#autocheck-availability');
 const price=document.querySelector('#autocheck-approved-price');
 const pay=document.querySelector('#autocheck-pay');
 if(check&&available&&price&&pay){
  const de=document.body.dataset.locale==='de';
  const reset=()=>{price.hidden=true;price.textContent='';pay.hidden=true;pay.removeAttribute('href');};
  const unavailable=()=>{reset();available.textContent=de?'Die Online-Bestellung ist derzeit nicht verfügbar. Die kostenlosen Werkzeuge können Sie sofort nutzen.':'Kupovina trenutno nije dostupna. Besplatne alate možete odmah koristiti.';};
  const checkAvailability=async()=>{
   check.disabled=true;reset();
   available.textContent=de?'Bestellbarkeit wird geprüft …':'Proveravamo dostupnost kupovine …';
   try{
    const response=await fetch('https://daninihub.com/api/academy/autocheck/public-config',{method:'GET',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(6000)});
    if(!response.ok)throw Error('not_ready');
    const config=await response.json();
    if(config?.enabled!==true||config.mode!=='live'||config.sku!=='AUTO-CHECK'||config.currency!=='eur'||config.amountCents!==2900||(config.amount!==undefined&&config.amount!==2900))throw Error('not_ready');
    price.textContent=new Intl.NumberFormat(de?'de-DE':'sr-Latn-RS',{style:'currency',currency:'EUR'}).format(config.amountCents/100);
    price.hidden=false;
    pay.href='https://daninihub.com/'+(de?'de':'sr')+'/auto-check/#autocheck-purchase';
    pay.hidden=false;
    available.textContent=de?'Bestellung über DANINI Hub. Vor der Zahlung erhalten Sie die Leistungsübersicht und den Gesamtpreis.':'Kupovina preko DANINI Hub-a. Pre plaćanja dobijate pregled usluge i ukupnu cenu.';
   }catch{unavailable();}
   finally{check.disabled=false;}
  };
  check.addEventListener('click',checkAvailability);
  if(location.origin==='https://autodanini.de')void checkAvailability();
 }
 const form=document.querySelector('#interest'); if(!form)return;
 const locale=document.body.dataset.locale, de=locale==='de';
 const listing=document.querySelector('#listing'), service=document.querySelector('#service'), sector=document.querySelector('#sector'), referral=document.querySelector('#referral'), result=document.querySelector('#result'), draft=document.querySelector('#draft'), message=document.querySelector('#message'), mail=document.querySelector('#mail');
 const fields=document.querySelector('#parts-fields'), equipment=document.querySelector('#equipment'), partSpec=document.querySelector('#part-spec'), quantity=document.querySelector('#quantity'), condition=document.querySelector('#condition'), destination=document.querySelector('#destination');
 const isPart=()=>['parts','tyres'].includes(sector.value);
 let caseData=null;
 const itemText = (id, text) => {const node=document.querySelector(id);if(node)node.textContent=text;};
 const commonQuestions=['Können Sie die wesentlichen Angaben zum Angebot und zum Zustand schriftlich bestätigen?','Welche Unterlagen können Sie vorab bereitstellen, und welche Kosten sind im Angebot enthalten?'];
 const partsQuestions=['Können Sie die Teilenummer bzw. Abmessungen sowie den Zustand schriftlich bestätigen?','Für welche Modelle ist das Teil laut Hersteller geeignet, und was ist im Angebot enthalten?'];
 let checklist='';

 const clearDraft=()=>{caseData=null;checklist='';draft.hidden=true;message.value='';mail.href='mailto:info@daninihub.com';result.textContent='';};
 const refreshSector=()=>{const opt=sector.selectedOptions[0];document.querySelector('#sector-question').textContent=opt.dataset.question;const q=document.querySelector('#sector-question-de');if(!de&&q)q.textContent=opt.dataset.questionDe;fields.hidden=!isPart();clearDraft();};
 for(const cta of document.querySelectorAll('[data-plan]'))cta.addEventListener('click',()=>{service.value=cta.dataset.plan;clearDraft();});
 for(const cta of document.querySelectorAll('[data-sector]'))cta.addEventListener('click',()=>{sector.value=cta.dataset.sector;refreshSector();});
 listing.addEventListener('input',clearDraft);service.addEventListener('change',clearDraft);sector.addEventListener('change',refreshSector);referral.addEventListener('input',clearDraft);for(const field of [equipment,partSpec,quantity,condition,destination]){field.addEventListener('input',clearDraft);field.addEventListener('change',clearDraft);}
 form.addEventListener('submit',ev=>{
   ev.preventDefault();const input=listing.value.trim(), ref=referral.value.trim();
   const looksUrl=/^(?:[a-z][a-z0-9+.-]*:(?!\s)|https?:|javascript:|data:|vbscript:|file:|ftp:|mailto:|blob:|tel:|ws:|wss:|about:|\/\/)/i.test(input);
   let valid=(isPart()&&!input)||(input.length>=10&&input.length<=500);
   if(looksUrl){try{const u=new URL(input);valid=valid&&/^https?:\/\//i.test(input)&&['http:','https:'].includes(u.protocol)&&!u.username&&!u.password&&!!u.hostname;}catch{valid=false;}}
   if(!valid){clearDraft();result.textContent=result.dataset.invalid;listing.focus();return;}
   if(ref&&!/^[a-z0-9_-]{1,32}$/i.test(ref)){clearDraft();result.textContent=de?'Ungültiger Empfehlungscode.':'Neispravan kod preporuke.';referral.focus();return;}
   let partsText='',partData=null;
   if(isPart()){
    const item=equipment.value.trim(), spec=partSpec.value.trim(), n=Number(quantity.value), country=destination.value.trim(), state=condition.value;
    if(item.length<2||item.length>100||spec.length<2||spec.length>120||!Number.isInteger(n)||n<1||n>10000||country.length>60||!['any','new','used','refurbished'].includes(state)){
     clearDraft();result.textContent=de?'Bitte Fahrzeug/Maschine, Teilenummer oder Spezifikation und eine gültige Menge angeben.':'Unesi vozilo/mašinu, broj ili specifikaciju dela i ispravnu količinu.';equipment.focus();return;
    }
    partData={equipment:item,specification:spec,quantity:n,condition:state,destination:country};
    const states=de?{any:'Offen',new:'Neu',used:'Gebraucht',refurbished:'Instandgesetzt'}:{any:'Svejedno',new:'Novo',used:'Polovno',refurbished:'Reparirano'};
    partsText='\n'+(de?'Fahrzeug/Maschine: ':'Vozilo/mašina: ')+item+'\n'+(de?'Teilenummer/Spezifikation: ':'Kataloški broj/specifikacija: ')+spec+'\n'+(de?'Menge: ':'Količina: ')+n+'\n'+(de?'Zustand: ':'Stanje: ')+states[state]+(country?'\n'+(de?'Zielland: ':'Zemlja isporuke: ')+country:'');
   }
   const name=service.selectedOptions[0].textContent, opt=sector.selectedOptions[0], category=opt.textContent;
   const subject='AutoDanini Interesse / Interesovanje ['+locale.toUpperCase()+'] '+category+' · '+name;
   const body=(de?'Guten Tag,\n\nich interessiere mich unverbindlich für: ':'Dobar dan,\n\nzanima me neobavezujuće: ')+name+'\n'+(de?'Kategorie: ':'Kategorija: ')+category+'\n'+(de?'Inserat / Maschine: ':'Oglas / oprema: ')+(input||(de?'Kein Inserat vorhanden':'Nema konkretnog oglasa'))+partsText+'\n'+(de?'Erste Verkäuferfrage: ':'Prvo pitanje prodavcu (DE): ')+opt.dataset.questionDe+'\n\n'+(de?'Bitte informieren Sie mich, wenn der konkrete Umfang verfügbar ist. Dies ist keine Bestellung.':'Molim da me obavestite kada konkretan obim bude dostupan. Ovo nije narudžbina.')+(ref?'\n\nREF: '+ref:'')+(sources?'\n\nQuelle / Izvor: '+sources:'');
   caseData={schema:'autodanini.case.v1',locale,service:service.value,sector:sector.value,listing:input,parts:partData,referral:ref||null,campaign:Object.fromEntries(campaign),sellerQuestion:opt.dataset.questionDe,state:'draft',payment:'not_verified',externalCommunication:'not_authorized'};
   const questions=[opt.dataset.questionDe,...(isPart()?partsQuestions:commonQuestions)];
   const conditionLabel=partData?(de?{any:'Offen',new:'Neu',used:'Gebraucht',refurbished:'Instandgesetzt'}:{any:'Svejedno',new:'Novo',used:'Polovno',refurbished:'Reparirano'})[partData.condition]:'';
   const entered=[input,partData&&[partData.equipment,partData.specification,'×'+partData.quantity,(de?'Zustand: ':'Stanje: ')+conditionLabel,partData.destination?(de?'Zielland: ':'Zemlja isporuke: ')+partData.destination:''].filter(Boolean).join(' · ')].filter(Boolean).join(' · ');
   const evidence=isPart()?(de?'Schriftliche Spezifikation, Fotos und Bestätigung der Eignung für Ihr Modell.':'Pisana specifikacija, fotografije i potvrda da deo odgovara tvom modelu.'):(de?'Schriftliche Angaben zum Zustand, passende Unterlagen und Gesamtpreis. Offene Punkte vor Zusage oder Anzahlung klären.':'Pisani podaci o stanju, odgovarajuća dokumentacija i ukupna cena. Nejasnoće razreši pre dogovora ili uplate.');
   itemText('#buyer-input',entered);itemText('#buyer-evidence',evidence);questions.forEach((q,i)=>itemText('#buyer-q'+(i+1),q));
   checklist=['AutoDanini | '+(de?'Persönliche Kauf-Checkliste':'Lična lista pre kupovine'),category,entered,evidence,...questions.map((q,i)=>(i+1)+'. '+q),de?'Nur Vorbereitung. Inserat und Angaben wurden nicht unabhängig geprüft.':'Samo priprema. Oglas i podaci nisu nezavisno provereni.'].join('\n\n')+'\n';
   message.value=body;mail.href='mailto:info@daninihub.com?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);draft.hidden=false;
   result.textContent=de?'Checkliste erstellt. Es wurde nichts gesendet.':'Lista je spremna. Ništa nije poslato.';
   document.querySelector('#buyer-title')?.focus();
 });
 document.querySelector('#download-list')?.addEventListener('click',()=>{if(checklist&&!draft.hidden)saveFile('AutoDanini-checklist-'+locale+'.txt',checklist,'text/plain;charset=utf-8');});
 document.querySelector('#download-case').addEventListener('click',()=>{if(!caseData||draft.hidden)return;saveFile('AutoDanini-request.json',JSON.stringify(caseData,null,2)+'\n','application/json');});
 document.querySelector('#copy').addEventListener('click',async()=>{if(draft.hidden)return;try{await navigator.clipboard.writeText(message.value);result.textContent=result.dataset.copied;}catch{message.focus();message.select();result.textContent=de?'Text markiert. Bitte manuell kopieren.':'Tekst je označen. Kopiraj ručno.';}});
})();
