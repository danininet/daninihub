import { assessBusinessCheck, businessCheckReport, checkDetail, statusLabels, evidenceLabels } from "./business-check.mjs";

const MAX_SOURCE=200000;
export function inspectSuppliedSource(source,doc=document){
  if(typeof source!=="string"||source.length>MAX_SOURCE||!/<html(?:\s[^>]*)?>/i.test(source)||!/<\/html\s*>/i.test(source)||!/<head(?:\s[^>]*)?>/i.test(source)||!/<\/head\s*>/i.test(source)||!/<body(?:\s[^>]*)?>/i.test(source)||!/<\/body\s*>/i.test(source)) throw new TypeError("Complete public HTML required");
  // The parsed template content is never attached to the document: scripts,
  // elements, links and resource URLs remain inert. Only counts are retained.
  const template=doc.createElement("template");
  template.innerHTML=source;
  const root=template.content;
  const tags=selector=>Array.from(root.querySelectorAll(selector)).filter(el=>el.namespaceURI==="http://www.w3.org/1999/xhtml");
  const named=(name)=>tags("meta").filter(el=>el.getAttribute("name")?.trim().toLowerCase()===name);
  const validCount=(items,valid)=>items.every(valid)?items.length:0;
  return {
    titles:validCount(tags("title"),el=>!!el.textContent?.trim()),
    descriptions:validCount(named("description"),el=>!!el.getAttribute("content")?.trim()),
    h1s:validCount(tags("h1"),el=>!!el.textContent?.trim()),
    viewports:validCount(named("viewport"),el=>/\bwidth\s*=\s*device-width\b/i.test(el.getAttribute("content")??"")),
    noindex:[...named("robots"),...named("googlebot")].some(el=>/\b(noindex|none)\b/i.test(el.getAttribute("content")??""))
  };
}

for(const root of document.querySelectorAll("[data-business-check]")){
  const locale=root.dataset.locale==="de"?"de":"sr",de=locale==="de";
  const form=root.querySelector("form"), source=root.querySelector("[data-bc-source]");
  const panel=root.querySelector("[data-bc-result]"), notice=root.querySelector("[data-bc-notice]");
  const evaluate=root.querySelector("[data-bc-evaluate]"), download=root.querySelector("[data-bc-download]");
  const print=root.querySelector("[data-bc-print]");
  const score=root.querySelector("[data-bc-coverage]"), priority=root.querySelector("[data-bc-priorities]");
  const unknown=root.querySelector("[data-bc-unknown]"), checks=root.querySelector("[data-bc-checks]");
  if(!form||!source||!panel||!notice||!evaluate||!download||!score||!priority||!unknown||!checks)continue;
  let report="";
  const invalidate=()=>{report=""; panel.hidden=true; download.disabled=true; notice.textContent="";};
  form.addEventListener("input",invalidate);
  form.addEventListener("reset",invalidate);
  const renderList=(list,items,withAdvice)=>{
    list.replaceChildren();
    for(const q of items){
      const li=document.createElement("li"),label=document.createElement("strong"),body=document.createElement("span");
      label.textContent=q.question[locale]+" — "+statusLabels[q.status][locale];
      body.textContent=[evidenceLabels[q.evidence][locale],checkDetail(q,locale),withAdvice?q.recommendation[locale]:""].filter(Boolean).join(" · ");
      li.append(label,body);
      list.append(li);
    }
    if(!items.length){const li=document.createElement("li");li.textContent=de?"Keine Einträge in dieser Gruppe.":"Nema stavki u ovoj grupi.";list.append(li);}
  };
  form.addEventListener("submit",event=>{
    event.preventDefault();
    invalidate();
    let facts=null;
    try{
      if(source.value.trim())facts=inspectSuppliedSource(source.value);
      const answers=Array.from(root.querySelectorAll("[data-bc-answer]"),el=>el.value);
      const result=assessBusinessCheck(answers,facts);
      score.textContent=(de?"Angaben vorhanden: ":"Dostupni podaci: ")+result.coverage.known+"/"+result.coverage.total+" · "+(de?"Positive Angaben/Merkmale: ":"Pozitivni odgovori/stavke: ")+result.confirmed+" · "+(de?"Unbekannt: ":"Nepoznato: ")+result.unverified.length;
      renderList(priority,result.priority,true);
      renderList(unknown,result.unverified,true);
      renderList(checks,result.checks,false);
      report=businessCheckReport(result,locale);
      panel.hidden=false;
      download.disabled=false;
      notice.textContent=de?"Auswertung erstellt. Es wurden keine Prüfdaten übertragen.":"Izveštaj je spreman. Podaci za proveru nisu poslati.";
      panel.querySelector("h3")?.focus();
    }catch{
      notice.textContent=de?"Bitte fügen Sie einen vollständigen öffentlichen HTML-Quelltext mit head/body (max. 200.000 Zeichen) ein oder leeren Sie das optionale Feld.":"Unesite kompletan javni HTML izvor sa head/body (najviše 200.000 znakova) ili obrišite opciono polje.";
      source.focus();
    }
  });
  download.addEventListener("click",()=>{
    if(!report)return;
    const url=URL.createObjectURL(new Blob([report],{type:"text/plain;charset=utf-8"}));
    const a=document.createElement("a");
    a.href=url;
    a.download="DANINI-Business-Check-"+locale.toUpperCase()+".txt";
    a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  print?.addEventListener("click",()=>{
    if(!report)return;
    document.documentElement.classList.add("business-check-print");
    const restore=()=>{document.documentElement.classList.remove("business-check-print");window.removeEventListener("afterprint",restore);};
    window.addEventListener("afterprint",restore,{once:true});
    try{window.print();}catch{restore();}
  });
  evaluate.disabled=false;
}
