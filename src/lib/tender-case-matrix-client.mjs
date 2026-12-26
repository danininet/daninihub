import { createTenderCaseMatrix } from './tender-case-matrix.mjs';
for(const root of document.querySelectorAll('[data-tender-case]')){
 const de=root.dataset.locale==='de',locale=de?'de':'sr',form=root.querySelector('[data-tcm-form]'), rows=root.querySelector('[data-tcm-rows]'),template=root.querySelector('[data-tcm-template]'), add=root.querySelector('[data-tcm-add]'), generate=root.querySelector('[data-tcm-generate]'), notice=root.querySelector('[data-tcm-notice]'),panel=root.querySelector('[data-tcm-results]'),list=root.querySelector('[data-tcm-list]'),summary=root.querySelector('[data-tcm-summary]'),html=root.querySelector('[data-tcm-html]'),csv=root.querySelector('[data-tcm-csv]');
 if(!form||!rows||!template||!add||!generate||!notice||!panel||!list||!summary||!html||!csv)continue;
 let report=null;
 const invalidate=()=>{report=null;panel.hidden=true;notice.textContent='';list.replaceChildren();summary.textContent='';};
 const refresh=()=>{const fields=Array.from(rows.querySelectorAll('[data-tcm-row]'));fields.forEach((f,i)=>{f.querySelector('[data-tcm-legend]').textContent=(de?'Anforderung ':'Zahtev ')+(i+1);f.querySelector('[data-tcm-remove]').disabled=fields.length===1;});add.disabled=fields.length>=30;generate.disabled=fields.length===0;};
 const append=(focus=true)=>{if(rows.children.length>=30)return;const fragment=template.content.cloneNode(true),field=fragment.querySelector('[data-tcm-row]');rows.append(fragment);refresh();invalidate();if(focus)field.querySelector('[name=requirement]').focus();};
 const value=(container,name)=>container.querySelector('[name="'+name+'"]').value;
 add.addEventListener('click',()=>append());
 rows.addEventListener('click',event=>{const btn=event.target.closest('[data-tcm-remove]');if(!btn||rows.children.length<=1)return;btn.closest('[data-tcm-row]').remove();refresh();invalidate();add.focus();});
 form.addEventListener('input',invalidate);form.addEventListener('change',invalidate);
 form.addEventListener('reset',()=>{rows.replaceChildren();append(false);invalidate();});
 form.addEventListener('submit',event=>{
  event.preventDefault();invalidate();if(!form.reportValidity())return;
  const fields=['reference','title','submissionDate','submissionTime','zone'];const data=Object.fromEntries(fields.map(key=>[key,value(form,key)]));data.source=value(form.querySelector('.tcm-meta'),'source');
  data.rows=Array.from(rows.querySelectorAll('[data-tcm-row]'),row=>Object.fromEntries(['requirement','source','status','evidence','responsible','dueDate','clarification'].map(key=>[key,value(row,key)])));
  try{report=createTenderCaseMatrix(data,locale);}catch{notice.textContent=de?'Bitte prüfen Sie Eingaben, URL und Datumsangaben.':'Proverite unose, vezu i datume.';return;}
  summary.textContent=report.summary;for(const item of report.rows){const li=document.createElement('li'),title=document.createElement('strong'),detail=document.createElement('span');title.textContent=item.requirement+' — '+item.statusLabel;detail.textContent=[item.timing,item.responsible,item.dueDate,item.clarification].filter(Boolean).join(' · ');li.dataset.after=String(item.afterSubmission);li.append(title,detail);list.append(li);}
  panel.hidden=false;notice.textContent=de?'Arbeitsmatrix erstellt. Keine Übermittlung.':'Radna matrica je napravljena. Podaci nisu poslati.';panel.querySelector('h4')?.focus();
 });
 function save(kind){if(!report)return;const url=URL.createObjectURL(new Blob([report[kind]],{type:kind==='html'?'text/html;charset=utf-8':'text/csv;charset=utf-8'}));const link=document.createElement('a');link.href=url;link.download='DANINI-Tender-'+(de?'DE':'SR')+'.'+kind;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 html.addEventListener('click',()=>save('html'));csv.addEventListener('click',()=>save('csv'));append(false);
}
