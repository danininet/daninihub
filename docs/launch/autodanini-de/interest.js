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
 const form=document.querySelector('#interest'); if(!form)return;
 const locale=document.body.dataset.locale, de=locale==='de';
 const listing=document.querySelector('#listing'), service=document.querySelector('#service'), sector=document.querySelector('#sector'), referral=document.querySelector('#referral'), result=document.querySelector('#result'), draft=document.querySelector('#draft'), message=document.querySelector('#message'), mail=document.querySelector('#mail');
 const fields=document.querySelector('#parts-fields'), equipment=document.querySelector('#equipment'), partSpec=document.querySelector('#part-spec'), quantity=document.querySelector('#quantity'), condition=document.querySelector('#condition'), destination=document.querySelector('#destination');
 const isPart=()=>['parts','tyres'].includes(sector.value);
 const clearDraft=()=>{draft.hidden=true;message.value='';mail.href='mailto:info@daninihub.com';result.textContent='';};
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
   let partsText='';
   if(isPart()){
    const item=equipment.value.trim(), spec=partSpec.value.trim(), n=Number(quantity.value), country=destination.value.trim(), state=condition.value;
    if(item.length<2||item.length>100||spec.length<2||spec.length>120||!Number.isInteger(n)||n<1||n>10000||country.length>60||!['any','new','used','refurbished'].includes(state)){
     clearDraft();result.textContent=de?'Bitte Fahrzeug/Maschine, Teilenummer oder Spezifikation und eine gültige Menge angeben.':'Unesi vozilo/mašinu, broj ili specifikaciju dela i ispravnu količinu.';equipment.focus();return;
    }
    const states=de?{any:'Offen',new:'Neu',used:'Gebraucht',refurbished:'Instandgesetzt'}:{any:'Svejedno',new:'Novo',used:'Polovno',refurbished:'Reparirano'};
    partsText='\n'+(de?'Fahrzeug/Maschine: ':'Vozilo/mašina: ')+item+'\n'+(de?'Teilenummer/Spezifikation: ':'Kataloški broj/specifikacija: ')+spec+'\n'+(de?'Menge: ':'Količina: ')+n+'\n'+(de?'Zustand: ':'Stanje: ')+states[state]+(country?'\n'+(de?'Zielland: ':'Zemlja isporuke: ')+country:'');
   }
   const name=service.selectedOptions[0].textContent, opt=sector.selectedOptions[0], category=opt.textContent;
   const subject='AutoDanini Interesse / Interesovanje ['+locale.toUpperCase()+'] '+category+' · '+name;
   const body=(de?'Guten Tag,\n\nich interessiere mich unverbindlich für: ':'Dobar dan,\n\nzanima me neobavezujuće: ')+name+'\n'+(de?'Kategorie: ':'Kategorija: ')+category+'\n'+(de?'Inserat / Maschine: ':'Oglas / oprema: ')+(input||(de?'Kein Inserat vorhanden':'Nema konkretnog oglasa'))+partsText+'\n'+(de?'Erste Verkäuferfrage: ':'Prvo pitanje prodavcu (DE): ')+opt.dataset.questionDe+'\n\n'+(de?'Bitte informieren Sie mich, wenn der konkrete Umfang verfügbar ist. Dies ist keine Bestellung.':'Molim da me obavestite kada konkretan obim bude dostupan. Ovo nije narudžbina.')+(ref?'\n\nREF: '+ref:'')+(sources?'\n\nQuelle / Izvor: '+sources:'');
   message.value=body;mail.href='mailto:info@daninihub.com?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);draft.hidden=false;
   result.textContent=de?'Entwurf erstellt. Es wurde nichts gesendet.':'Nacrt je pripremljen. Ništa nije poslato.';
 });
 document.querySelector('#copy').addEventListener('click',async()=>{if(draft.hidden)return;try{await navigator.clipboard.writeText(message.value);result.textContent=result.dataset.copied;}catch{message.focus();message.select();result.textContent=de?'Text markiert. Bitte manuell kopieren.':'Tekst je označen. Kopiraj ručno.';}});
})();
