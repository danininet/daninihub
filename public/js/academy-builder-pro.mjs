// Deterministic extension of the existing Builder dossier. No external calls,
// private persistence, automatic translation, paid entitlement or public checkout.
const STAGE='https://gleaming-orangered-crow-58.hostingersite.com';
export const isBuilderProStage=origin=>origin===STAGE;
const IDS=['niche','market','offer','online_presence','operations','validation'];
const KEYS=['a','b','c'];
const MONEY=['price','variable','fixed','initial'];
const VOLUMES=['low','base','high','capacity'];
const safeText=(v,max=1500)=>{
 if(v==null||v==='')return '';
 if(typeof v!=='string'||v.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(v))throw Error('invalid_project');
 return v.trim();
};
const invalid=field=>{throw Object.assign(Error('invalid_financial_input'),{field})};
function cents(v,field){
 if(typeof v!=='string'||!/^\d{1,7}(?:[.,]\d{1,2})?$/.test(v.trim()))invalid(field);
 const [whole,fraction='']=v.trim().replace(',','.').split('.');
 const n=Number(whole)*100+Number(fraction.padEnd(2,'0'));
 if(n>100000000||!Number.isSafeInteger(n))invalid(field);return n;
}
function units(v,field){
 if(typeof v!=='string'||!/^\d{1,6}$/.test(v.trim()))invalid(field);
 const n=Number(v);if(n>100000||!Number.isSafeInteger(n))invalid(field);return n;
}
export function builderProEconomics(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))invalid('data');
 const values=Object.fromEntries([...MONEY.map(k=>[k,cents(raw[k],k)]),...VOLUMES.map(k=>[k,units(raw[k],k)])]);
 if(values.price===0)invalid('price');
 if(values.capacity===0)invalid('capacity');
 if(values.low>values.base||values.base>values.high)invalid('scenarios');
 const contribution=values.price-values.variable;
 const breakEven=contribution>0?Math.ceil(values.fixed/contribution):null;
 const scenarios=['low','base','high'].map(key=>{
  const plannedUnits=values[key],feasibleUnits=Math.min(plannedUnits,values.capacity);
  const revenue=feasibleUnits*values.price,variableCost=feasibleUnits*values.variable;
  return {key,plannedUnits,feasibleUnits,capacityShortfall:plannedUnits-feasibleUnits,revenueCents:revenue,variableCostCents:variableCost,surplusCents:revenue-variableCost-values.fixed};
 });
 const base=scenarios[1], paybackMonths=values.initial===0?0:base.surplusCents>0?Math.ceil(values.initial/base.surplusCents):null;
 return {currency:'EUR',values,contributionCents:contribution,marginPct:Math.round(1000*contribution/values.price)/10,breakEvenUnits:breakEven,breakEvenWithinCapacity:breakEven!==null&&breakEven<=values.capacity,paybackMonths,scenarios};
}
// Free, anonymous cost specification: no saved project, API, token or entitlement.
export function builderCostSpec(raw, asOf=new Date().toISOString().slice(0,10)){
 const economics=builderProEconomics(raw);
 if(typeof asOf!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(asOf)||!Number.isFinite(Date.parse(asOf))||new Date(asOf).toISOString().slice(0,10)!==asOf)throw Error('invalid_date');
 const rate=raw.taxRate??'';
 if(typeof rate!=='string'||(rate.trim()!==''&&!/^\d{1,3}(?:[.,]\d{1,2})?$/.test(rate.trim())))invalid('taxRate');
 const taxRate=rate.trim()===''?null:Number(rate.replace(',','.'));
 if(taxRate!==null&&(taxRate<0||taxRate>100))invalid('taxRate');
 const taxCents=taxRate===null?null:Math.round(economics.values.price*taxRate/100);
 return {economics,taxRate,taxCents,grossUnitCents:taxCents===null?null:economics.values.price+taxCents,source:safeText(raw.source,240),sourceVerified:false,asOf};
}
const COPY={
 sr:{title:'DANINI Business Builder Pro — plan i ekonomika',draft:'Radni scenario, ne potvrda tržišta, kupaca, cene, uspeha ili poreskog tretmana. Iznosi su unosi korisnika; sve projekcije su mesečne, u EUR, bez poreza, finansiranja i troškova koje nisi uneo. Tekst unosa se ne prevodi.',missing:'Nije uneto',sections:[['Niša','Ciljna grupa','Problem kupca','Pretpostavke'],['Tržište','Provereni izvor i datum (navod korisnika)','Alternativa / konkurencija','Otvoreni dokazi'],['Ponuda','Konkretan rezultat','Obim i granice','Cenovna hipoteza'],['Online prisustvo','Cilj sajta','Poruka i stranice','Sadržaj i odobrenje'],['Operacije','Upiti kupaca','Proces i odgovornosti','Privatnost i odobravanja'],['Validacija','Tržišni test','Merilo i rok','Odluka PASS / REVIEW / STOP']],economy:'Ekonomika po jedinici',scenarios:'Mesečni scenariji u granicama kapaciteta',action:'Operativni plan — narednih 30 dana',units:['Cena bez poreza po prodajnoj jedinici','Varijabilni trošak po jedinici','Mesečni fiksni troškovi','Početno ulaganje','Mesečni kapacitet (jedinice)','Doprinos pokriću po jedinici','Stopa doprinosa pokriću','Prag rentabilnosti (jedinica mesečno)','Prag moguć u okviru kapaciteta','Procenjeni povraćaj ulaganja (meseci, bazni scenario)'],scenarioNames:['Konzervativni','Bazni','Optimistični'],scenarioLabels:['Planirana količina','Izvodljiva količina','Mesečni prihod','Varijabilni trošak','Operativni višak/manjak','Neostvarivi deo zbog kapaciteta'],undefined:'Nije izračunljivo',yes:'Da',no:'Ne',actionRows:['Dan 1–3 · istraživanje','Dan 4–7 · ponuda','Dan 8–14 · operacije i finansije','Dan 15–21 · mali tržišni test','Dan 22–30 · odluka'],actionBody:['Dokumentuj stvaran javni izvor sa datumom i proveri problem izabrane ciljne grupe. Odvoji dokaze od hipoteza.','Definiši merljiv rezultat, šta nije uključeno i kako dobijaš odobrenje kupca. Radnu cenu proveri kroz test, ne obećavaj prodaju.','Izmeri stvarno vreme i sve troškove po jedinici. Proveri kapacitet, privatnost, odobrenja i plaćanje. Ne širi poslovanje dok ekonomika nije održiva.','Izvedi ograničen, dobrovoljan i zakonit tržišni test. Zabeleži metriku, rok, odziv i dokaz; ne izmišljaj kupce.','Uporedi stvarni rezultat sa unapred definisanim kriterijumom. Nastavi, prepravi ili zaustavi ulaganje; zabeleži razlog.'],warnMargin:'STOP za skaliranje: doprinos pokriću nije pozitivan. Revidiraj cenu ili trošak.',warnCapacity:'Prag rentabilnosti prelazi kapacitet ili nije dostižan. Revidiraj proces i troškove.',warnBase:'Bazni scenario ne pokriva mesečne troškove. Prvo proveri održivost.',warnDemand:'Brojevi nisu potvrda potražnje. Proveri pretpostavke pre ulaganja.',warnOverflow:'Najmanje jedan scenario prelazi uneseni kapacitet; račun koristi izvodljivu količinu.',context:'Relevantni postojeći koraci (originalni unosi)',evidence:'Rizici i uslovi odluke'},
 de:{title:'DANINI Business Builder Pro — Plan und Wirtschaftlichkeit',draft:'Arbeitsszenario, kein Nachweis für Nachfrage, Kunden, Preise, Erfolg oder steuerliche Behandlung. Beträge sind Nutzereingaben; alle Projektionen monatlich in EUR, ohne Steuern, Finanzierung und nicht erfasste Kosten. Eigene Texte werden nicht übersetzt.',missing:'Nicht angegeben',sections:[['Nische','Zielgruppe','Kundenproblem','Annahmen'],['Markt','Geprüfte Quelle und Datum (Nutzerangabe)','Alternative / Wettbewerb','Offene Nachweise'],['Angebot','Konkretes Ergebnis','Leistungsumfang und Grenzen','Preishypothese'],['Online-Auftritt','Ziel der Website','Botschaft und Seiten','Inhalte und Freigabe'],['Abläufe','Kundenanfragen','Ablauf und Verantwortung','Datenschutz und Freigaben'],['Validierung','Markttest','Messgröße und Termin','PASS / REVIEW / STOP']],economy:'Stückwirtschaftlichkeit',scenarios:'Monatliche Szenarien innerhalb der Kapazität',action:'Operativer Plan — die nächsten 30 Tage',units:['Nettopreis je Verkaufseinheit','Variable Kosten je Einheit','Monatliche Fixkosten','Anfangsinvestition','Monatliche Kapazität (Einheiten)','Deckungsbeitrag je Einheit','Deckungsbeitragsquote','Gewinnschwelle (Einheiten pro Monat)','Gewinnschwelle innerhalb der Kapazität','Geschätzte Amortisation (Monate, Basisszenario)'],scenarioNames:['Konservativ','Basis','Optimistisch'],scenarioLabels:['Geplante Menge','Realisierbare Menge','Monatsumsatz','Variable Kosten','Operativer Überschuss/Fehlbetrag','Mengenlücke zur Kapazität'],undefined:'Nicht berechenbar',yes:'Ja',no:'Nein',actionRows:['Tag 1–3 · Recherche','Tag 4–7 · Angebot','Tag 8–14 · Betrieb und Finanzen','Tag 15–21 · kleiner Markttest','Tag 22–30 · Entscheidung'],actionBody:['Dokumentieren Sie eine tatsächlich geprüfte öffentliche Quelle mit Datum und prüfen Sie das Problem der gewählten Zielgruppe. Trennen Sie Nachweise und Hypothesen.','Definieren Sie ein messbares Ergebnis, klare Grenzen und die Freigabe durch den Kunden. Prüfen Sie den Arbeitspreis im Test; versprechen Sie keinen Verkauf.','Messen Sie den tatsächlichen Zeitaufwand und alle Stückkosten. Prüfen Sie Kapazität, Datenschutz, Freigaben und Zahlungsablauf. Skalieren Sie erst bei tragfähiger Wirtschaftlichkeit.','Führen Sie einen begrenzten, freiwilligen und rechtmäßigen Markttest durch. Dokumentieren Sie Messgröße, Termin, Rücklauf und Nachweis; erfinden Sie keine Kunden.','Vergleichen Sie das tatsächliche Ergebnis mit dem vorab definierten Kriterium. Fahren Sie fort, überarbeiten oder stoppen Sie die Investition mit Begründung.'],warnMargin:'STOP für Skalierung: Der Deckungsbeitrag ist nicht positiv. Preis oder Kosten überarbeiten.',warnCapacity:'Gewinnschwelle außerhalb der Kapazität oder nicht erreichbar. Prozess und Kosten prüfen.',warnBase:'Das Basisszenario deckt die monatlichen Kosten nicht. Zuerst Tragfähigkeit prüfen.',warnDemand:'Die Zahlen belegen keine Nachfrage. Prüfen Sie Annahmen vor einer Investition.',warnOverflow:'Mindestens ein Szenario übersteigt die eingegebene Kapazität; gerechnet wird mit der realisierbaren Menge.',context:'Relevante vorhandene Schritte (Originalangaben)',evidence:'Risiken und Entscheidungsvoraussetzungen'}
};
const validateLanguage=x=>{if(!Object.hasOwn(COPY,x))throw Error('invalid_language');return x};
const normalizeProject=p=>{
 if(!p||typeof p!=='object'||!p.steps||typeof p.steps!=='object'||Array.isArray(p.steps))throw Error('invalid_project');
 const title=safeText(p.name,120);if(!title)throw Error('invalid_project');
 return {title,steps:Object.fromEntries(IDS.map(id=>[id,Object.fromEntries(KEYS.map(k=>[k,safeText(p.steps[id]?.[k])]))]))};
};
export function buildBuilderProPlan(project,input,language){
 validateLanguage(language);const p=normalizeProject(project),economics=builderProEconomics(input),c=COPY[language];
 const refs=[['niche','market'],['offer'],['operations','offer'],['validation','market'],['validation']];
 const actions=c.actionRows.map((label,i)=>({label,task:c.actionBody[i],context:refs[i].map(id=>({step:id,fields:p.steps[id]}))}));
 const risks=[c.warnDemand];
 if(economics.contributionCents<=0)risks.push(c.warnMargin);
 if(!economics.breakEvenWithinCapacity)risks.push(c.warnCapacity);
 if(economics.scenarios[1].surplusCents<0)risks.push(c.warnBase);
 if(economics.scenarios.some(x=>x.capacityShortfall>0))risks.push(c.warnOverflow);
 return {product:'DANINI-BUILDER-PRO',version:1,language,project:p,economics,actions,risks,disclaimer:c.draft};
}
export function builderProSections(plan){
 const c=COPY[validateLanguage(plan.language)],e=plan.economics,v=e.values;
 const money=n=>new Intl.NumberFormat(plan.language==='de'?'de-DE':'sr-Latn-RS',{style:'currency',currency:'EUR'}).format(n/100);
 const value=x=>x==null?c.undefined:String(x);
 const fields=vals=>vals.map((x,i)=>({label:c.units[i],value:x}));
 const sections=IDS.map((id,i)=>({heading:c.sections[i][0],fields:KEYS.map((k,j)=>({label:c.sections[i][j+1],value:plan.project.steps[id][k]||c.missing}))}));
 sections.push({heading:c.economy,fields:fields([money(v.price),money(v.variable),money(v.fixed),money(v.initial),String(v.capacity),money(e.contributionCents),e.marginPct+' %',value(e.breakEvenUnits),e.breakEvenWithinCapacity?c.yes:c.no,value(e.paybackMonths)])});
 e.scenarios.forEach((s,i)=>sections.push({heading:c.scenarios+' · '+c.scenarioNames[i],fields:[s.plannedUnits,s.feasibleUnits,money(s.revenueCents),money(s.variableCostCents),money(s.surplusCents),s.capacityShortfall].map((x,j)=>({label:c.scenarioLabels[j],value:String(x)}))}));
 sections.push({heading:c.action,fields:plan.actions.map(a=>({label:a.label,value:a.task+'\n'+c.context+': '+a.context.map(x=>c.sections[IDS.indexOf(x.step)][0]+': '+KEYS.map((k,j)=>c.sections[IDS.indexOf(x.step)][j+1]+' = '+(x.fields[k]||c.missing)).join('; ')).join('\n')}))});
 sections.push({heading:c.evidence,fields:plan.risks.map(x=>({label:'',value:x}))});
 return sections;
}
export function builderProText(plan){
 const c=COPY[validateLanguage(plan.language)];
 return [c.title,plan.project.title,c.draft,'',...builderProSections(plan).flatMap(s=>[s.heading,...s.fields.map(f=>f.label?f.label+': '+f.value:f.value),''])].join('\n');
}
function download(name,data,type){const url=URL.createObjectURL(new Blob([data],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
export function connectBuilderProPanel(root,{getProject,canExport,locale}){
 if(!isBuilderProStage(window.location.origin))return null;
 validateLanguage(locale);const de=locale==='de',pick=(sr,ger)=>de?ger:sr,q=s=>root.querySelector(s);
 const form=q('[data-pro-form]'),result=q('[data-pro-result]'),status=q('[data-pro-status]'),exports=q('[data-pro-exports]'),language=q('[data-pro-lang]');
 let plan=null,busy=false;
 const invalidate=(reset=false)=>{plan=null;result.replaceChildren();exports.hidden=true;if(reset)form.reset();status.textContent='';};
 const render=()=>{
  result.replaceChildren();
  const heading=document.createElement('p');heading.textContent=COPY[plan.language].draft;result.append(heading);
  for(const s of builderProSections(plan)){
   const h=document.createElement('h4');h.textContent=s.heading;const dl=document.createElement('dl');
   for(const f of s.fields){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=f.label;dd.textContent=f.value;if(f.label)dl.append(dt);dl.append(dd);}result.append(h,dl);
  }
  exports.hidden=false;status.textContent=pick('Izračunat je tvoj radni scenario. Proveri unose i izvezi plan.','Ihr Arbeitsszenario ist berechnet. Prüfen und exportieren Sie den Plan.');
 };
 form.addEventListener('input',()=>invalidate());
 form.addEventListener('submit',e=>{e.preventDefault();if(busy||!canExport())return;invalidate();
  try{plan=buildBuilderProPlan(getProject(),Object.fromEntries(new FormData(form)),language.value);render();}
  catch(err){status.textContent=err.message==='invalid_financial_input'?pick('Proveri sve iznose i količine: nisu dozvoljene negativne ili prazne vrednosti; scenariji moraju biti rastući.','Beträge und Mengen prüfen: keine leeren oder negativen Werte; Szenarien müssen aufsteigend sein.'):pick('Sačuvaj ispravne podatke projekta.','Speichern Sie gültige Projektdaten.');}
 });
 q('[data-pro-json]').addEventListener('click',()=>{if(plan&&!busy&&canExport())download('DANINI-Builder-Pro-'+plan.language.toUpperCase()+'.json',JSON.stringify(plan,null,2),'application/json');});
 q('[data-pro-txt]').addEventListener('click',()=>{if(plan&&!busy&&canExport())download('DANINI-Builder-Pro-'+plan.language.toUpperCase()+'.txt',builderProText(plan),'text/plain;charset=utf-8');});
 q('[data-pro-pdf]').addEventListener('click',async()=>{
  if(!plan||busy||!canExport())return;busy=true;const snapshot=plan,button=q('[data-pro-pdf]');button.disabled=true;
  try{const {makeDaniniPdf,offerDaniniPdf}=await import('./danini-pdf-v1.js');const pdf=await makeDaniniPdf({logo:document.querySelector('#editor-dossier .bb-export-brand img'),title:snapshot.project.title,sections:builderProSections(snapshot),disclaimer:snapshot.disclaimer,brand:'BUILDER PRO',de:snapshot.language==='de'});
   if(plan===snapshot&&canExport())offerDaniniPdf(pdf,{filename:'DANINI-Builder-Pro-'+snapshot.language.toUpperCase()+'.pdf',status,de:snapshot.language==='de'});
  }catch{status.textContent=pick('PDF nije napravljen. Sačuvaj TXT ili JSON.','PDF nicht erstellt. Bitte TXT oder JSON speichern.');}
  finally{busy=false;button.disabled=false;}
 });
 root.hidden=false;return {invalidate};
}


export function connectBuilderCostSpec(root,locale){
 if(!root)return;
 const de=validateLanguage(locale)==='de';
 const tr=(sr,ger)=>de?ger:sr;
 const form=root.querySelector('[data-cost-form]'), output=root.querySelector('[data-cost-result]'), status=root.querySelector('[data-cost-status]'), actions=root.querySelector('[data-cost-exports]');
 const money=n=>n===null?tr('Nepoznato','Unbekannt'):new Intl.NumberFormat(de?'de-DE':'sr-Latn-RS',{style:'currency',currency:'EUR'}).format(n/100);
 let spec=null,lines=[];
 function clear(){spec=null;lines=[];output.replaceChildren();actions.hidden=true;status.textContent='';}
 function row(label,value){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=String(value);output.append(dt,dd);lines.push(label+': '+value);}
 const unknown=tr('Nepoznato','Unbekannt');
 const note=tr('Radni scenario na osnovu tvojih unosa, bez potvrde tržišta ili poreskog tretmana. Porez na prodajnu cenu prikazan je odvojeno; troškovi i projekcije su bez poreza.','Arbeitsszenario auf Grundlage Ihrer Eingaben, kein Nachweis von Nachfrage oder steuerlicher Behandlung. Die Steuer auf den Verkaufspreis wird getrennt ausgewiesen; Kosten und Projektionen sind netto.');
 form.addEventListener('input',clear);
 form.addEventListener('submit',event=>{
  event.preventDefault();clear();
  try{
   spec=builderCostSpec(Object.fromEntries(new FormData(form)));
   const e=spec.economics,v=e.values;
   lines=[tr('DANINI – specifikacija troškova','DANINI – Kostenübersicht'),note,''];
   row(tr('Datum obračuna','Berechnungsdatum'),spec.asOf);
   row(tr('Izvor (navod korisnika, nije nezavisno potvrđen)','Quelle (Nutzerangabe, nicht unabhängig geprüft)'),spec.source||unknown);
   row(tr('Početno ulaganje','Anfangsinvestition'),money(v.initial));
   row(tr('Mesečni fiksni troškovi','Monatliche Fixkosten'),money(v.fixed));
   row(tr('Trošak po prodajnoj jedinici','Variable Stückkosten'),money(v.variable));
   row(tr('Neto cena po jedinici','Nettopreis je Einheit'),money(v.price));
   row(tr('Pretpostavljeni porez po jedinici','Angenommene Steuer je Einheit'),money(spec.taxCents));
   row(tr('Bruto cena po jedinici','Bruttopreis je Einheit'),money(spec.grossUnitCents));
   row(tr('Doprinos pokriću po jedinici','Deckungsbeitrag je Einheit'),money(e.contributionCents));
   row(tr('Prag rentabilnosti, jedinica mesečno','Gewinnschwelle, Einheiten pro Monat'),e.breakEvenUnits??unknown);
   row(tr('Prag dostižan u okviru kapaciteta','Gewinnschwelle innerhalb der Kapazität'),e.breakEvenWithinCapacity?tr('Da','Ja'):tr('Ne','Nein'));
   row(tr('Procena povraćaja ulaganja, meseci','Geschätzte Amortisation, Monate'),e.paybackMonths??unknown);
   const titles=[tr('Minimalni scenario','Minimalszenario'),tr('Osnovni scenario','Basisszenario'),tr('Profesionalni scenario','Professionelles Szenario')];
   e.scenarios.forEach((s,i)=>row(titles[i],tr('Izvodljive jedinice: ','Realisierbare Einheiten: ')+s.feasibleUnits+' / '+s.plannedUnits+'; '+tr('prihod: ','Umsatz: ')+money(s.revenueCents)+'; '+tr('promenljivi troškovi: ','variable Kosten: ')+money(s.variableCostCents)+'; '+tr('višak/manjak: ','Überschuss/Fehlbetrag: ')+money(s.surplusCents)));
   status.textContent=note;actions.hidden=false;
  }catch{clear();status.textContent=tr('Proveri unose, redosled scenarija i procenat poreza (0–100).','Eingaben, Reihenfolge der Szenarien und Steuersatz (0–100) prüfen.');}
 });
 root.querySelector('[data-cost-txt]').addEventListener('click',()=>{if(spec)download('DANINI-Kosten-'+locale.toUpperCase()+'.txt',lines.join('\n'),'text/plain;charset=utf-8');});
 root.querySelector('[data-cost-json]').addEventListener('click',()=>{if(spec)download('DANINI-Kosten-'+locale.toUpperCase()+'.json',JSON.stringify({...spec,notice:note},null,2),'application/json');});
}

/** Catalog routing, not external market or supplier research. Local input only. */
export function selectBuilderSolutions(raw,catalog){
 const goal=safeText(raw?.goal,400),domain=raw?.domain,market=safeText(raw?.market,100),constraints=safeText(raw?.constraints,400),budget=safeText(raw?.budget,16);
 if(!goal||!market||!['vehicle','business','startup','location'].includes(domain)||!Array.isArray(catalog))throw Error('invalid_solution_input');
 const cap=budget?cents(budget,'budget'):null;
 const options=catalog.filter(x=>x.groups.includes(domain)&&(x.amountCents==null||cap==null||x.amountCents<=cap)).sort((a,b)=>a.priority-b.priority).slice(0,5);
 return {criteria:{goal,domain,market,budget,constraints},options,marketResearch:false};
}
export function connectBuilderSolutions(root,locale){
 const de=validateLanguage(locale)==='de',tr=(sr,ger)=>de?ger:sr,q=s=>root.querySelector(s);
 const form=q('[data-solution-form]'),output=q('[data-solution-output]'),status=q('[data-solution-status]'),exportBtn=q('[data-solution-export]');
 const entries=[...root.querySelectorAll('[data-solution-option]')].map(el=>({id:el.dataset.solutionOption,groups:el.dataset.groups.split(','),priority:Number(el.dataset.priority),amountCents:el.dataset.amount?Number(el.dataset.amount):null,title:el.querySelector('h3').textContent.trim(),output:el.querySelector('p').textContent.trim(),href:el.querySelector('a').href,element:el}));
 let result=null;
 const note=tr('Predlozi su iz postojećeg DANINI kataloga, na osnovu izabrane potrebe i budžeta za alat. Nisu pretraga tržišta, potvrda dostupnosti prodavaca ili individualna ponuda.','Die Empfehlungen stammen aus dem bestehenden DANINI-Katalog und berücksichtigen den gewählten Bedarf und das Werkzeugbudget. Keine externe Marktsuche, Lieferbarkeitsprüfung oder individuelle Offerte.');
 function clear(){result=null;output.hidden=true;exportBtn.hidden=true;status.textContent='';entries.forEach(x=>x.element.hidden=true);}
 form.addEventListener('input',clear);
 form.addEventListener('submit',event=>{
  event.preventDefault();clear();
  try{
   result=selectBuilderSolutions(Object.fromEntries(new FormData(form)),entries);
   result.options.forEach(x=>{x.element.hidden=false;output.append(x.element);});
   const c=result.criteria;status.textContent=tr('Cilj: ','Ziel: ')+c.goal+' · '+tr('Tržište: ','Markt: ')+c.market+' · '+tr('Budžet za alat: ','Werkzeugbudget: ')+(c.budget?c.budget+' EUR':tr('nije naveden','nicht angegeben'))+(c.constraints?' · '+tr('Ograničenja: ','Randbedingungen: ')+c.constraints:'')+'. '+note;
   output.hidden=false;exportBtn.hidden=false;
  }catch{status.textContent=tr('Unesi cilj, izaberi oblast i tržište. Budžet je opcion, nenegativan iznos u evrima.','Ziel, Bereich und Markt angeben. Budget ist optional und muss ein nichtnegativer Eurobetrag sein.');}
 });
 exportBtn.addEventListener('click',()=>{
  if(!result)return;
  const {criteria,options}=result;
  const lines=['DANINI · '+tr('Moj izbor rešenja','Meine Lösungsauswahl'),note,new Date().toISOString().slice(0,10),criteria.goal,criteria.market,criteria.budget?criteria.budget+' EUR':'—',criteria.constraints,...options.flatMap(x=>['',x.title,x.output,x.href])];
  download('DANINI-Loesungswahl-'+locale.toUpperCase()+'.txt',lines.join('\n'),'text/plain;charset=utf-8');
 });
}
