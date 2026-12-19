'use strict';
(() => {
 const form=document.querySelector('#interest'); if(!form)return;
 const locale=document.body.dataset.locale, de=locale==='de';
 const listing=document.querySelector('#listing'), service=document.querySelector('#service'), result=document.querySelector('#result'), draft=document.querySelector('#draft'), message=document.querySelector('#message'), mail=document.querySelector('#mail');
 const params=new URLSearchParams(location.search);
 const safe=(key)=>{const v=params.get(key)||'';return /^[a-z0-9_-]{1,60}$/i.test(v)?v:'';};
 const sources=['utm_source','utm_medium','utm_campaign','utm_content'].map(k=>safe(k)?k+'='+safe(k):'').filter(Boolean).join(' / ');
 for(const cta of document.querySelectorAll('[data-plan]'))cta.addEventListener('click',()=>{service.value=cta.dataset.plan;clearDraft();});
 const clearDraft=()=>{draft.hidden=true;message.value='';mail.href='mailto:info@daninihub.com';result.textContent='';};
 listing.addEventListener('input',clearDraft);service.addEventListener('change',clearDraft);
 form.addEventListener('submit',ev=>{
   ev.preventDefault();const input=listing.value.trim();
   const looksUrl=/^[a-z][a-z0-9+.-]*:|^\/\//i.test(input);
   let valid=input.length>=10&&input.length<=500;
   if(looksUrl){try{const u=new URL(input);valid=valid&&['http:','https:'].includes(u.protocol)&&!u.username&&!u.password&&!!u.hostname;}catch{valid=false;}}
   if(!valid){clearDraft();result.textContent=result.dataset.invalid;listing.focus();return;}
   const name=service.selectedOptions[0].textContent;
   const subject='AutoDanini Interesse / Interesovanje ['+locale.toUpperCase()+'] '+name;
   const body=(de?'Guten Tag,\n\nich interessiere mich unverbindlich für: ':'Dobar dan,\n\nzanima me neobavezujuće: ')+name+'\n'+(de?'Inserat / Fahrzeug: ':'Oglas / vozilo: ')+input+'\n\n'+(de?'Bitte informieren Sie mich, wenn der konkrete Umfang verfügbar ist. Dies ist keine Bestellung.':'Molim da me obavestite kada konkretan obim bude dostupan. Ovo nije narudžbina.')+(sources?'\n\nQuelle / Izvor: '+sources:'');
   message.value=body;mail.href='mailto:info@daninihub.com?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);draft.hidden=false;
   result.textContent=de?'Entwurf erstellt. Es wurde nichts gesendet.':'Nacrt je pripremljen. Ništa nije poslato.';
 });
 document.querySelector('#copy').addEventListener('click',async()=>{if(draft.hidden)return;try{await navigator.clipboard.writeText(message.value);result.textContent=result.dataset.copied;}catch{message.focus();message.select();result.textContent=de?'Text markiert. Bitte manuell kopieren.':'Tekst je označen. Kopiraj ručno.';}});
})();
