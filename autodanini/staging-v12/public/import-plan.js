/* AUTO-IMPORT: client-only document beside the existing vehicle tax calculator.
 * No tax calculation, verification or transmission; cost lines are separate user entries. */
const categories=['cars','trucks','trailers','tankers','construction','agriculture','industrial','parts','tyres'];
const costKeys=['purchase','freight','insurance','export','customs','tax','broker','inspection','handling','other'];
const documentKeys=['identity','ownership','condition','dimensions','transport','customs','compliance','origin'];
const costStatus=['quoted','estimated','unknown','na'],docStatus=['available','requested','unknown','na'],transportModes=['carrier','self','collection','other','unknown'];
const labels={
de:{
title:'AUTO-IMPORT · Persönlicher Transport- und Einfuhrplan',intro:'Arbeitsplan aus Ihren Angaben. Keine amtliche Berechnung, keine Rechts- oder Zollberatung. Einkauf und Lieferung erst nach Bestätigung offener Punkte.',
fields:['Warengruppe','Fahrzeug / Maschine / Artikel (keine personenbezogenen Daten)','Abholort und Ausfuhrland','Zielort und Einfuhrland','Transportart','Abmessungen / Verpackung','Gewicht / Ladegewicht','Gewünschter Liefer- oder Abholtermin','Budget für alle Positionen (EUR, optional)'],
categories:['Pkw','Lkw / Transporter','Anhänger / Auflieger','Tank- und Spezialfahrzeuge','Baumaschinen','Landmaschinen','Industriemaschinen','Ersatzteile / Anbaugeräte','Reifen / Felgen'],
modes:['Spedition / Frachtführer','Selbstüberführung (Eignung bestätigen)','Abholung durch Käufer','Andere vereinbarte Art','Noch offen'],
costs:['Kaufpreis einschließlich vereinbarter Leistungen','Transport / Überführung','Transportversicherung','Ausfuhr- und Abfertigungskosten am Ausgangsort','Zoll / Einfuhrabgaben laut separater Auskunft','Einfuhr- und sonstige Steuern laut separater Auskunft','Zollagent / Spedition (Verwaltungsleistungen)','Prüfung / technische Anpassung / Zulassung','Be- und Entladung / Verpackung','Sonstige klar abgegrenzte Kosten'],
costStatus:['Beleg / Angebot liegt vor (Eigenauskunft)','Schätzung / Annahme','Noch unbekannt','Laut eigener Klärung nicht zutreffend'],
docs:['Identifikation (Modell, FIN / Serien- / Teilenummer)','Rechnung / Vertragsentwurf und nachvollziehbare Verfügungsberechtigung','Zustand, Wartung und offene Mängel','Abmessungen, Gewicht, Verpackung / Verladeplan','Transportangebot mit Leistungsumfang und Übergabepunkt','Zolltarif / Abgaben / Verfahren: Auskunft für konkrete Ware und Route','Anwendbare technische, Sicherheits- oder Zulassungsnachweise geklärt','Ursprung / Präferenznachweis, sofern relevant und bestätigt'],
docsStatus:['Liegt laut Nutzer vor','Angefragt / ausstehend','Nicht bekannt','Laut eigener Klärung nicht zutreffend'],
headings:['1 · Kostenübersicht (EUR)','2 · Nachweise und offene Unterlagen','3 · Ablauf und Verantwortlichkeiten','4 · Offene Fragen an Verkäufer, Spedition und zuständige Stellen'],
totals:['Summe aus vorliegenden Angeboten / Belegen (Eigenauskunft)','Zusätzlich geschätzte Positionen','Zwischensumme der eingetragenen Positionen','Noch ungeklärte Kostenpositionen','Rechnerisch übriges Budget vor offenen Kosten'],
warning:'Kein Gesamtpreis. Offene Positionen werden nicht als 0 € behandelt; Einordnung und Nachweise sind nicht unabhängig geprüft.',
roles:['Verkäufer','Spedition','Zollagent / zuständige Stelle'],source:'Beleg / Referenz (für belegte Beträge erforderlich)',amount:'EUR',status:'Status',unknown:'Noch offen',
stages:['Vor einer verbindlichen Zusage: Bezeichnung, Berechtigung und Nachweise mit dem Verkäufer klären.','Vor Transportbuchung: Abhol- und Zielort, Maße, Gewicht, Beladung, Leistungsumfang und Versicherung schriftlich abstimmen.','Vor Ausfuhr / Einfuhr: fachkundige Auskunft für konkrete Ware und Strecke zur Dokumentation, Abgaben und Verfahren einholen.','Vor Übernahme: Übergabepunkt, Zustand, vollständige Unterlagen und abschließende Kosten kontrollieren.'],
general:['Welche Leistungen und Unterlagen sind ausdrücklich im Preis enthalten und wo liegt der Übergabepunkt?','Welche Positionen enthält Ihr schriftliches Transportangebot (Verladung, Wartezeiten, Versicherung, Entladung), und was ist ausgeschlossen?','Welche Nachweise, Einfuhrverfahren und Abgaben gelten für diese konkrete Ware, Herkunft und Zielland? Bitte schriftlich und mit Quelle beantworten.'],
questions:[
['Welche FIN, Modellvariante und Fahrzeugunterlagen gehören zum Pkw?','Gibt es Prüf- oder Wartungsnachweise und welche bekannten Schäden müssen betrachtet werden?'],
['Welche Abmessungen, Gewichte, Aufbau- und Achsdaten sind dokumentiert?','Welche Wartungsnachweise und Mängel sind bekannt?'],
['Welche Achs-, Kupplungs-, Brems- und Nutzlastdaten sind dokumentiert?','Welche Zustands- und Verwendungsnachweise liegen vor?'],
['Für welchen Einsatzzweck ist der Tank oder Sonderaufbau vorgesehen?','Welche Reinigungs-, Zustands-, Prüf- und Sicherheitsnachweise sind verfügbar?'],
['Welche Betriebsstunden, Hydraulik, Anbaugeräte und Funktionsnachweise liegen vor?','Welche Transportmaße und Verladebedingungen inklusive Zubehör sind bestätigt?'],
['Welche Betriebsstunden, Anbaugeräte, Anschlüsse und technischen Daten sind bestätigt?','Wie werden Maschine und Zubehör zur Verladung vorbereitet und dokumentiert?'],
['Welche Seriennummer, Stromversorgung, Leistungsdaten und Funktionsnachweise liegen vor?','Welche Demontage, Hebepunkte, Verpackung und Wiederinbetriebnahme sind erforderlich?'],
['Welche Teilenummer, Kompatibilität, Menge und dokumentierter Zustand liegen vor?','Welche Verpackung, Rückgabebedingungen und Liefergrenzen gelten laut Angebot?'],
['Welche Dimension, Kennzeichnung, Herstellungsdaten und Mengen sind bestätigt?','Welcher Zustand und welche Verpackung / Ladebedingungen sind dokumentiert?']],
 generated:'Erstellt aus Ihren Eingaben · keine Datenübertragung',button:'Meinen Importplan erstellen',download:'Plan als druckbares HTML speichern',txt:'Text speichern',preview:'Vorschau des persönlichen Plans',instruction:'Fahrzeuge, Maschinen und Teile: Beträge aus schriftlichen Angeboten oder eigenen Schätzungen getrennt eintragen. Platzhalter im Rechner werden nicht übernommen. Vermeiden Sie doppelte Positionen. Persönliche Dokumente hier nicht eingeben.',error:'Pflichtangaben, Status und Beträge prüfen. Ein belegter Betrag benötigt eine Referenz; unbekannte/nicht zutreffende Beträge bleiben leer.',formTitle:'Transport und Einfuhr konkret planen',example:'Beispiel laden (fiktiv)',notAvailable:'Keine Angabe'
},
sr:{
title:'AUTO-IMPORT · Lični plan transporta i uvoza',intro:'Radni plan izveden iz vaših podataka. Nije zvanični obračun niti pravni ili carinski savet. Kupovina i isporuka tek kada se razjasne otvorene stavke.',
fields:['Kategorija robe','Vozilo / mašina / artikal (bez ličnih podataka)','Mesto preuzimanja i država izvoza','Odredište i država uvoza','Način prevoza','Dimenzije / pakovanje','Masa / ukupna masa tereta','Željeni datum isporuke ili preuzimanja','Budžet za sve stavke (EUR, opciono)'],
categories:['Automobili','Kamioni / kombiji','Prikolice / poluprikolice','Cisterne i specijalna vozila','Građevinske mašine','Poljoprivredne mašine','Industrijske mašine','Rezervni delovi / priključci','Gume / felne'],
modes:['Špediter / prevoznik','Samostalni dovoz (potvrditi uslove)','Preuzimanje od strane kupca','Drugi dogovoreni način','Još nije utvrđeno'],
costs:['Kupoprodajna cena sa dogovorenim uslugama','Transport / dovoz','Osiguranje transporta','Izvozni troškovi i obrada na polazištu','Carina / uvozne dažbine prema posebnoj potvrdi','Uvozni i drugi porezi prema posebnoj potvrdi','Špedicija / carinski zastupnik (administrativne usluge)','Pregled / tehničko prilagođavanje / registracija','Utovar, istovar i pakovanje','Drugi jasno razdvojeni troškovi'],
costStatus:['Postoji ponuda / dokaz (navod korisnika)','Procena / pretpostavka','Još nepoznato','Po sopstvenoj proveri nije primenljivo'],
docs:['Identifikacija (model, VIN / serijski / kataloški broj)','Račun / nacrt ugovora i proverljiv pravni osnov prodaje','Stanje, održavanje i poznati nedostaci','Dimenzije, masa, pakovanje / plan utovara','Ponuda prevoza sa obimom usluge i mestom predaje','Tarifna klasifikacija / dažbine / postupak: potvrda za konkretnu robu i put','Razjašnjena primenljiva tehnička, bezbednosna ili registraciona dokumentacija','Poreklo / preferencijalni dokaz, ako je relevantan i potvrđen'],
docsStatus:['Dostupno prema navodu korisnika','Zatraženo / čeka se','Nije poznato','Po sopstvenoj proveri nije primenljivo'],
headings:['1 · Pregled troškova (EUR)','2 · Dokumentacija i nedostajući podaci','3 · Koraci i odgovornosti','4 · Otvorena pitanja prodavcu, prevozniku i nadležnima'],
totals:['Zbir prema dostupnim ponudama / dokazima (navod korisnika)','Dodatne procenjene stavke','Međuzbir unetih stavki','Broj još nepoznatih troškova','Računski ostatak budžeta pre nepoznatih troškova'],
warning:'Ovo nije konačna cena. Nepoznate stavke nisu 0 €. Unosi i dokumentacija nisu nezavisno provereni.',
roles:['Prodavac','Prevoznik / špediter','Carinski zastupnik / nadležni organ'],source:'Dokaz / referenca (obavezno za potkrepljen iznos)',amount:'EUR',status:'Status',unknown:'Još nepoznato',
stages:['Pre obavezujuće odluke: s prodavcem razjasniti oznaku, osnov prodaje i dokaze.','Pre rezervacije prevoza: pismeno usaglasiti polazište, odredište, dimenzije, masu, utovar, obim usluge i osiguranje.','Pre izvoza / uvoza: zatražiti stručnu potvrdu za konkretnu robu i put, dokumentaciju, dažbine i postupak.','Pre preuzimanja: proveriti mesto predaje, stanje, kompletnu dokumentaciju i završne iznose.'],
general:['Koje usluge i dokumenta su izričito uključeni u cenu i gde je mesto predaje?','Koje stavke su uključene u pisanu ponudu prevoza (utovar, čekanje, osiguranje i istovar) i šta je isključeno?','Koji dokazi, postupak uvoza i dažbine važe za konkretnu robu, poreklo i državu odredišta? Molimo pisanu potvrdu i izvor.'],
questions:[
['Koji VIN, varijanta modela i dokumentacija odgovaraju oglašenom automobilu?','Postoje li evidencije pregleda i održavanja i koji nedostaci treba da se provere pre kupovine?'],
['Koje dimenzije, mase, podaci o nadogradnji i osovinama su dokumentovani?','Koji servisni dokazi i nedostaci su poznati?'],
['Koji podaci o osovinama, spojnici, kočnicama i nosivosti su dokumentovani?','Koji dokazi o stanju i predviđenoj upotrebi su dostupni?'],
['Za koju namenu je cisterna ili posebna nadogradnja predviđena?','Koji dokazi o čišćenju, stanju, pregledima i bezbednosti su dostupni?'],
['Koji su radni sati, hidraulika, priključci i dokazi funkcionalnosti?','Koje transportne dimenzije i uslovi utovara, uključujući opremu, su potvrđeni?'],
['Koji radni sati, oprema, priključci i tehnički podaci su potvrđeni?','Kako se pripremaju mašina i priključci za utovar i zasebno evidentiranje?'],
['Koji serijski broj, napajanje, karakteristike i dokazi funkcionalnosti su dostupni?','Koja demontaža, tačke podizanja, pakovanje i ponovno puštanje u rad su potrebni?'],
['Koji kataloški broj, kompatibilnost, količina i dokumentovano stanje su dostupni?','Koje pakovanje, uslovi povrata i granice isporuke stoje u ponudi?'],
['Koje dimenzije, oznake, datumi proizvodnje i količine su potvrđeni?','Koje stanje, pakovanje i uslovi utovara su dokumentovani?']],
generated:'Napravljeno na osnovu vašeg unosa · bez slanja podataka',button:'Napravi moj plan uvoza',download:'Sačuvaj plan kao HTML za štampu',txt:'Sačuvaj tekst',preview:'Pregled ličnog plana',instruction:'Vozila, mašine i delovi: posebno unesite iznose iz pisanih ponuda i sopstvenih procena. Primeri u kalkulatoru se ne prenose. Izbegnite dupliranje stavki. Ne unosite lična dokumenta.',error:'Proverite obavezne podatke, statuse i iznose. Iznos iz ponude zahteva referencu; nepoznate i neprimenljive stavke ostaju prazne.',formTitle:'Konkretno planirajte transport i uvoz',example:'Učitaj fiktivan primer',notAvailable:'Nije uneto'
}};
const isPlain=o=>!!o&&Object.getPrototypeOf(o)===Object.prototype;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function short(v,max,required=false){
 if(v===undefined||v===null)v='';
 if(typeof v!=='string'||/[\x00-\x1f\x7f]/.test(v)||v.length>max||required&&!v.trim())throw Error('invalid_input');return v.trim();
}
function cents(v){
 if(v===''||v===undefined||v===null)return null;
 if(typeof v!=='string'||!/^\d{1,8}(?:[.,]\d{1,2})?$/.test(v.trim()))throw Error('invalid_amount');
 const [a,b='']=v.trim().replace(',','.').split('.'),n=Number(a)*100+Number(b.padEnd(2,'0'));
 if(!Number.isSafeInteger(n)||n<0||n>10000000000)throw Error('invalid_amount');return n;
}
function buildPlan(input,locale){
 if(!isPlain(input)||!labels[locale]||!categories.includes(input.category)||!transportModes.includes(input.transport)||!isPlain(input.costs)||!isPlain(input.documents)||Object.keys(input.costs).some(k=>!costKeys.includes(k))||Object.keys(input.documents).some(k=>!documentKeys.includes(k)))throw Error('invalid_input');
 const t=labels[locale],p={locale,category:input.category,item:short(input.item,160,true),origin:short(input.origin,120,true),destination:short(input.destination,120,true),transport:input.transport,size:short(input.size,80),weight:short(input.weight,80),schedule:short(input.schedule,80),budgetCents:cents(input.budget)};
 p.costs=costKeys.map((key,i)=>{
  const raw=input.costs[key]??{status:'unknown',amount:''};if(!isPlain(raw)||!costStatus.includes(raw.status))throw Error('invalid_cost_status');
  const amountCents=cents(raw.amount),source=short(raw.source,100);
  if(['quoted','estimated'].includes(raw.status)?amountCents===null:amountCents!==null)throw Error('invalid_cost_amount');
  if(raw.status==='quoted'&&!source)throw Error('missing_reference');
  return {key,label:t.costs[i],status:raw.status,amountCents,source};
 });
 p.documents=documentKeys.map((key,i)=>{const status=input.documents[key]??'unknown';if(!docStatus.includes(status))throw Error('invalid_document_status');return {key,label:t.docs[i],status};});
 p.confirmedCents=p.costs.filter(x=>x.status==='quoted').reduce((n,x)=>n+x.amountCents,0);
 p.estimatedCents=p.costs.filter(x=>x.status==='estimated').reduce((n,x)=>n+x.amountCents,0);
 p.knownSubtotalCents=p.confirmedCents+p.estimatedCents;
 p.openCostCount=p.costs.filter(x=>x.status==='unknown').length;
 p.unallocatedCents=p.budgetCents===null?null:p.budgetCents-p.knownSubtotalCents;
 p.categoryQuestions=t.questions[categories.indexOf(p.category)].slice();
 return p;
}
const money=(p,n)=>new Intl.NumberFormat(p.locale==='de'?'de-DE':'sr-RS',{style:'currency',currency:'EUR'}).format(n/100);
function dataRows(p){const t=labels[p.locale];return t.fields.map((k,i)=>[k,[t.categories[categories.indexOf(p.category)],p.item,p.origin,p.destination,t.modes[transportModes.indexOf(p.transport)],p.size,p.weight,p.schedule,p.budgetCents===null?'':money(p,p.budgetCents)][i]]);}
function summaryRows(p){const t=labels[p.locale];return t.totals.map((label,i)=>[label,[money(p,p.confirmedCents),money(p,p.estimatedCents),money(p,p.knownSubtotalCents),String(p.openCostCount),p.unallocatedCents===null?t.notAvailable:money(p,p.unallocatedCents)][i]]);}
function questions(p){const t=labels[p.locale];return [[t.roles[0],[t.general[0],...p.categoryQuestions]],[t.roles[1],[t.general[1],...(!p.size||!p.weight?[p.locale==='de'?'Maße und Gesamtgewicht vor Buchung bestätigen.':'Potvrditi dimenzije i ukupnu masu pre rezervacije.']:[])]],[t.roles[2],[t.general[2],...p.documents.filter(x=>['unknown','requested'].includes(x.status)&&['customs','compliance','origin'].includes(x.key)).map(x=>x.label)]]];}
function renderPlanText(p){
 const t=labels[p.locale],line=([k,v])=>k+': '+(v||t.notAvailable);
 return [t.title,t.generated,t.intro,...dataRows(p).map(line),'',t.headings[0],...summaryRows(p).map(line),...p.costs.map(x=>x.label+': '+(x.amountCents===null?'—':money(p,x.amountCents))+' · '+t.costStatus[costStatus.indexOf(x.status)]+(x.source?' · '+x.source:'')),t.warning,'',t.headings[1],...p.documents.map(x=>x.label+': '+t.docsStatus[docStatus.indexOf(x.status)]),'',t.headings[2],...t.stages.map((s,i)=>(i+1)+'. '+s),'',t.headings[3],...questions(p).flatMap(([role,items])=>[role+':',...items.map(x=>'• '+x)]),'',t.intro].join('\n');
}
const reportCSS='*{box-sizing:border-box}body{margin:0;color:#142536;background:#eef3f6;font:15px/1.5 system-ui,sans-serif}.paper{margin:20px auto;background:#fff;max-width:900px;padding:38px;border:1px solid #d6e0e7;border-radius:12px}.brand{font-weight:850;font-size:16px;letter-spacing:.14em;color:#e6bc57;background:#10293f;padding:14px 18px;border-radius:7px}.plan-heading{font-size:30px;line-height:1.16;color:#10293f;margin:18px 0 8px}h2{font-size:21px;color:#143a4d;margin:26px 0 10px}h3{font-size:16px;color:#235e59}.bar{padding:10px 12px;border-left:4px solid #d5a636;background:#fff6dd;color:#523d16}.muted{color:#45576a}table{width:100%;border-collapse:collapse;table-layout:fixed;margin:10px 0 15px}th,td{text-align:left;overflow-wrap:anywhere;padding:8px 7px;border-bottom:1px solid #dbe5e9;vertical-align:top}th{font-weight:750;color:#12354a;background:#eff4f6}.cost-table th:first-child{width:34%}.summary{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.summary div{border:1px solid #dbe5e9;border-radius:6px;padding:9px;min-width:0}.summary span{font-size:12px;color:#33495e;display:block}.summary b{font-size:19px;color:#102c40}.steps{padding-left:25px}li{margin:6px 0}.footer{border-top:1px solid #dbe5e9;padding-top:10px;color:#45576a;font-size:12px}@media(max-width:600px){.paper{padding:15px;margin:0;border:0;border-radius:0}.plan-heading{font-size:24px}.summary{grid-template-columns:1fr}th,td{font-size:12px;padding:5px}}@media print{body{background:#fff;font-size:10pt}.paper{padding:0;border:0;margin:0;max-width:none}.brand,.bar,th{print-color-adjust:exact;-webkit-print-color-adjust:exact}h2,h3{break-after:avoid}tr,.summary div{break-inside:avoid}@page{margin:16mm}}';
const table=(rows,cls='')=>'<table class="'+cls+'"><tbody>'+rows.map(r=>'<tr>'+r.map((v,i)=>i===0?'<th scope="row">'+esc(v)+'</th>':'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
function renderPlanHtml(p){
 const t=labels[p.locale],list=items=>'<ul>'+items.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>';
 const body='<article class="paper"><div class="brand">AUTODANINI · AUTO-IMPORT</div><h1 class="plan-heading">'+esc(t.title)+'</h1><p class="muted">'+esc(t.generated)+'</p><p>'+esc(t.intro)+'</p>'+table(dataRows(p).map(([k,v])=>[k,v||t.notAvailable]))+'<h2>'+esc(t.headings[0])+'</h2><div class="summary">'+summaryRows(p).map(([k,v])=>'<div><span>'+esc(k)+'</span><b>'+esc(v)+'</b></div>').join('')+'</div>'+table(p.costs.map(x=>[x.label,x.amountCents===null?'—':money(p,x.amountCents),t.costStatus[costStatus.indexOf(x.status)],x.source||'—']),'cost-table')+'<p class="bar">'+esc(t.warning)+'</p><h2>'+esc(t.headings[1])+'</h2>'+table(p.documents.map(x=>[x.label,t.docsStatus[docStatus.indexOf(x.status)]]))+'<h2>'+esc(t.headings[2])+'</h2><ol class="steps">'+t.stages.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ol><h2>'+esc(t.headings[3])+'</h2>'+questions(p).map(([role,items])=>'<h3>'+esc(role)+'</h3>'+list(items)).join('')+'<p class="footer">'+esc(t.intro)+'</p></article>';
 return '<!doctype html><html lang="'+p.locale+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><title>'+esc(t.title)+'</title><style>'+reportCSS+'</style></head><body>'+body+'</body></html>';
}
export default {buildPlan,renderPlanHtml,renderPlanText,categories,costKeys,documentKeys};
const fieldKeys=['category','item','origin','destination','transport','size','weight','schedule','budget'];
const example={
 category:'construction',item:'Mini-Bagger 1,8 t (fiktiv)',origin:'Duisburg, Deutschland',destination:'Novi Sad, Srbija',transport:'carrier',size:'4,0 × 1,3 × 2,4 m',weight:'1.800 kg',schedule:'15.02.2027',budget:'25000',
 costs:{purchase:{status:'quoted',amount:'17000',source:'Fiktives Angebot 01'},freight:{status:'estimated',amount:'800.50',source:'Fiktiver Richtwert'},broker:{status:'quoted',amount:'150',source:'Fiktives Angebot 02'},handling:{status:'estimated',amount:'100'}},
 documents:{identity:'available',ownership:'available',condition:'requested',dimensions:'available',transport:'requested'}
};
function mount(){
 const host=document.querySelector('.calc');if(!host||document.body.dataset.page!=='import'||document.getElementById('import-plan'))return;
 const root=document.createElement('section');root.id='import-plan';root.className='danini-import-plan';root.setAttribute('aria-labelledby','import-plan-title');
 host.after(root);
 const css=document.createElement('style');css.textContent='#import-plan{scroll-margin:20px;margin-top:32px;padding:clamp(16px,3vw,34px);border:1px solid #d5e0e6;border-radius:16px;background:#fff;color:#152a3a;box-shadow:0 12px 30px #102e4210}#import-plan h2,#import-plan h3{color:#102d43}#import-plan input,#import-plan select{box-sizing:border-box;width:100%;max-width:100%;min-width:0;min-height:44px;background:white;color:#182b3b;border:1px solid #8299a6;border-radius:7px;padding:9px;font:inherit}#import-plan label{display:flex;flex-direction:column;gap:6px;min-width:0;color:#253b4d;font-size:.88rem;font-weight:650}#import-plan .ip-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}#import-plan .ip-line{display:grid;grid-template-columns:minmax(0,1.3fr) repeat(3,minmax(0,1fr));gap:10px;padding:13px 0;border-bottom:1px solid #d9e3e9;align-items:end}#import-plan .ip-line strong{font-size:.92rem;color:#153a4a;overflow-wrap:anywhere;align-self:center}#import-plan .ip-doc{display:grid;grid-template-columns:1.5fr 1fr;gap:12px;align-items:center;margin:10px 0}#import-plan fieldset{margin:18px 0;padding:16px;border:1px solid #cad9e2;border-radius:12px;min-width:0}#import-plan legend{font-weight:800;color:#173b4e;padding:0 7px}#import-plan .ip-actions{display:flex;flex-wrap:wrap;gap:10px;margin:16px 0}#import-plan button{font:inherit;font-weight:750;cursor:pointer;padding:12px 18px;min-height:44px;border:1px solid #174b51;background:#174b51;color:white;border-radius:8px;text-align:left}#import-plan button.secondary{background:#fff;color:#174b51}#import-plan button:disabled{opacity:.55;cursor:not-allowed}#import-plan pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#eef4f7;border:1px solid #ccdae2;padding:16px;border-radius:8px;color:#183346;font:14px/1.6 system-ui,sans-serif}#import-plan [hidden]{display:none!important}#import-plan .ip-error{color:#9e2525;font-weight:750}#import-plan :is(button,input,select):focus-visible{outline:3px solid #b57d15;outline-offset:3px}@media(max-width:720px){#import-plan .ip-line{grid-template-columns:repeat(2,minmax(0,1fr))}#import-plan .ip-line strong{grid-column:1/-1}#import-plan .ip-line label:last-child{grid-column:1/-1}#import-plan .ip-fields,#import-plan .ip-doc{grid-template-columns:1fr}}';
 document.head.append(css);
 let lang=document.documentElement.lang==='de'?'de':'sr',latest=null;
 const opts=(values,text,selected='')=>values.map((v,i)=>'<option value="'+esc(v)+'"'+(selected===v?' selected':'')+'>'+esc(text[i])+'</option>').join('');
 const q=s=>root.querySelector(s),field=n=>q('[name="'+n+'"]');
 function draft(){
  const o=Object.fromEntries(fieldKeys.map(k=>[k,field(k)?.value??'']));o.costs=Object.fromEntries(costKeys.map(k=>[k,{status:field(k+'-status').value,amount:field(k+'-amount').value,source:field(k+'-source').value}]));o.documents=Object.fromEntries(documentKeys.map(k=>[k,field('doc-'+k).value]));return o;
 }
 function fill(input){
  for(const k of fieldKeys)if(input[k]!==undefined)field(k).value=input[k];
  for(const k of costKeys){const v=input.costs?.[k]||{status:'unknown',amount:'',source:''};field(k+'-status').value=v.status;field(k+'-amount').value=v.amount||'';field(k+'-source').value=v.source||'';toggleCost(k);}
  for(const k of documentKeys)field('doc-'+k).value=input.documents?.[k]||'unknown';
 }
 function toggleCost(k){
  const s=field(k+'-status').value,a=field(k+'-amount'),src=field(k+'-source');
  a.disabled=!['quoted','estimated'].includes(s);a.required=!a.disabled;src.required=s==='quoted';if(a.disabled){a.value='';src.value='';}
 }
 function resetResult(){latest=null;q('.ip-result').hidden=true;q('.ip-export').hidden=true;q('.ip-error').hidden=true;}
 function render(previous=null){
  const t=labels[lang],label=(k,i)=>'<label>'+esc(t.fields[i])+(k==='category'?'<select name="'+k+'">'+opts(categories,t.categories)+'</select>':k==='transport'?'<select name="'+k+'">'+opts(transportModes,t.modes,'unknown')+'</select>':'<input name="'+k+'" '+(['item','origin','destination'].includes(k)?'required ':'')+(k==='budget'?'inputmode="decimal" ':'')+'maxlength="'+(k==='item'?160:['origin','destination'].includes(k)?120:k==='budget'?12:80)+'" autocomplete="off">')+'</label>';
  root.innerHTML='<p style="font-size:.78rem;color:#79541c;font-weight:800;letter-spacing:.08em">AUTODANINI / AUTO-IMPORT</p><h2 id="import-plan-title">'+esc(t.formTitle)+'</h2><p>'+esc(t.instruction)+'</p><form novalidate><div class="ip-fields">'+fieldKeys.map(label).join('')+'</div><fieldset><legend>'+esc(t.headings[0])+'</legend>'+costKeys.map((k,i)=>'<div class="ip-line"><strong>'+esc(t.costs[i])+'</strong><label>'+esc(t.status)+'<select name="'+k+'-status">'+opts(costStatus,t.costStatus,'unknown')+'</select></label><label>'+esc(t.amount)+'<input name="'+k+'-amount" inputmode="decimal" maxlength="12" disabled></label><label>'+esc(t.source)+'<input name="'+k+'-source" maxlength="100"></label></div>').join('')+'</fieldset><fieldset><legend>'+esc(t.headings[1])+'</legend>'+documentKeys.map((k,i)=>'<label class="ip-doc"><span>'+esc(t.docs[i])+'</span><select name="doc-'+k+'">'+opts(docStatus,t.docsStatus,'unknown')+'</select></label>').join('')+'</fieldset><div class="ip-actions"><button type="submit">'+esc(t.button)+'</button><button type="button" class="secondary ip-example">'+esc(t.example)+'</button></div><p class="ip-error" role="alert" hidden>'+esc(t.error)+'</p></form><section class="ip-result" aria-live="polite" hidden><h3>'+esc(t.preview)+'</h3><pre></pre></section><div class="ip-actions ip-export" hidden><button type="button" class="ip-html">'+esc(t.download)+'</button><button type="button" class="secondary ip-txt">'+esc(t.txt)+'</button></div><p>'+esc(t.intro)+'</p>';
  if(previous)fill(previous);
  q('form').addEventListener('input',resetResult);
  q('form').addEventListener('change',resetResult);
  for(const k of costKeys)field(k+'-status').addEventListener('change',()=>toggleCost(k));
  q('.ip-example').addEventListener('click',()=>{fill(example);resetResult();});
  q('form').addEventListener('submit',e=>{e.preventDefault();resetResult();try{
   latest=buildPlan(draft(),lang);q('.ip-result pre').textContent=renderPlanText(latest);q('.ip-result').hidden=false;q('.ip-export').hidden=false;
  }catch{q('.ip-error').hidden=false;}});
  function save(content,type,ext){if(!latest)return;const url=URL.createObjectURL(new Blob([content],{type})),a=document.createElement('a');a.href=url;a.download='AutoDanini-Importplan-'+lang.toUpperCase()+'.'+ext;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  q('.ip-html').addEventListener('click',()=>{if(latest)save(renderPlanHtml(latest),'text/html;charset=utf-8','html')});
  q('.ip-txt').addEventListener('click',()=>{if(latest)save(renderPlanText(latest),'text/plain;charset=utf-8','txt')});
 }
 render();
 document.addEventListener('danini:language-changed',()=>{const next=document.documentElement.lang==='de'?'de':'sr';if(next!==lang){const prev=draft();lang=next;latest=null;render(prev);}});
 if(location.hash==='#import-plan')root.scrollIntoView();
}
if(typeof document!=='undefined'){
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
}
