import {auditProcesses,auditReport,auditCsv} from './business-audit.mjs';
const number=v=>v.trim()===''?null:Number(v);
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
for(const root of document.querySelectorAll('[data-business-audit]')){
 const locale=root.dataset.locale==='de'?'de':'sr',de=locale==='de';
 const form=root.querySelector('[data-audit-form]'),rows=root.querySelector('[data-audit-rows]'),template=root.querySelector('[data-audit-template]'),add=root.querySelector('[data-audit-add]'),run=root.querySelector('[data-audit-run]'),result=root.querySelector('[data-audit-result]'),output=root.querySelector('[data-audit-output]'),status=root.querySelector('[data-audit-status]');
 if(!form||!rows||!template||!add||!run||!result||!output||!status)continue;
 let audit=null,report='';
 const reset=()=>{audit=null;report='';result.hidden=true;status.textContent='';};
 const refresh=()=>{const fields=rows.querySelectorAll('fieldset');add.disabled=fields.length>=5;for(const b of rows.querySelectorAll('[data-audit-remove]'))b.disabled=fields.length<=1;};
 const insert=()=>{if(rows.children.length>=5)return;const fragment=template.content.cloneNode(true);const field=fragment.querySelector('fieldset');field.querySelector('[data-audit-remove]').addEventListener('click',()=>{if(rows.children.length>1){field.remove();reset();refresh();}});rows.append(fragment);reset();refresh();};
 add.addEventListener('click',insert);
 form.addEventListener('input',reset);
 form.addEventListener('submit',e=>{
  e.preventDefault();reset();
  if(!form.reportValidity())return;
  try{
   const data=[...rows.querySelectorAll('fieldset')].map(field=>{
    const v=name=>field.querySelector('[name="'+name+'"]').value;
    return {name:v('name'),owner:v('owner'),evidence:v('evidence'),...Object.fromEntries(['count','before','after','rate','monthly','setup'].map(k=>[k,number(v(k))]))};
   });
   audit=auditProcesses(data);report=auditReport(audit,locale);output.textContent=report;result.hidden=false;result.querySelector('h4')?.focus();status.textContent=de?'Ihr Bericht ist bereit.':'Vaš izveštaj je spreman.';
  }catch{status.textContent=de?'Bitte prüfen Sie die Eingaben.':'Proverite unete podatke.';}
 });
 const download=(text,type,ext)=>{const url=URL.createObjectURL(new Blob([text],{type}));const a=document.createElement('a');a.href=url;a.download='DANINI-Business-Audit-'+locale+'.'+ext;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);};
 root.querySelector('[data-audit-print]')?.addEventListener('click',()=>{
  if(!audit)return;
  document.documentElement.classList.add('business-audit-print');
  const restore=()=>document.documentElement.classList.remove('business-audit-print');
  window.addEventListener('afterprint',restore,{once:true});
  try{window.print();}catch{restore();}
 });
 root.querySelector('[data-audit-csv]')?.addEventListener('click',()=>{if(audit)download('\uFEFF'+auditCsv(audit,locale),'text/csv;charset=utf-8','csv');});
 root.querySelector('[data-audit-html]')?.addEventListener('click',()=>{
  if(!audit)return;
  download('<!doctype html><html lang="'+locale+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>DANINI Business Audit</title><style>body{font:16px/1.6 system-ui,sans-serif;color:#17364a;max-width:900px;margin:30px auto;padding:20px}header{border-bottom:4px solid #07584f}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit}button{padding:10px 16px}@media print{body{margin:0;padding:0}button{display:none}}</style><header><h1>DANINI Business Audit</h1><p>'+ (de?'Ihr persönlicher Arbeitsbericht':'Vaš personalizovani radni izveštaj')+'</p></header><button onclick="window.print()">'+(de?'Drucken / PDF speichern':'Odštampaj / sačuvaj PDF')+'</button><pre>'+escape(report)+'</pre></html>','text/html;charset=utf-8','html');
 });
 insert();run.disabled=false;
}
