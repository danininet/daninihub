// Isolated DANINI AUTO-CHECK result rendering. Reuse mock entitlement
// boundary; a production route must authenticate server-side and load the
// authoritative order from the existing store. Both renderers are sandbox only.
import PDFDocument from 'pdfkit';
import {readMockResult} from './autocheck-sandbox.mjs';
const ink='#0F172A',teal='#1B5E5A',muted='#475569',line='#E2E8F0';
function requireAssets(assets){if(![assets?.regular,assets?.bold,assets?.logo].every(v=>Buffer.isBuffer(v)&&v.length>100))throw Object.assign(Error('trusted_assets_required'),{code:'trusted_assets_required'});}
export async function privateMockPdf(actor,order,assets){
  return renderPrivatePdf(actor,order,assets,null);
}
// Caller is the paid-owner ledger with independently approved sandbox review.
export async function privateCandidatePdf(actor,order,assets,candidate){
  if(candidate?.mode!=='AI_CANDIDATE'||candidate.language!==order?.report?.language)throw Object.assign(Error('invalid_model_result'),{code:'invalid_model_result'});
  return renderPrivatePdf(actor,order,assets,candidate);
}
export async function privateCommercialPdf(actor,order,assets,candidate){
 if(actor?.authenticated!==true||actor.userId!==order?.ownerId||order?.status!=='paid'||order?.mode!=='LIVE_DOSSIER'||order.report?.schema!=='autodanini.autocheck.dossier.v1'||candidate?.mode!=='AI_CANDIDATE'||candidate.language!==order.report.language)throw Object.assign(Error('entitlement_required'),{code:'entitlement_required'});
 return renderPrivatePdf(actor,order,assets,candidate,true);
}
async function renderPrivatePdf(actor,order,assets,candidate,commercial=false){
  const {orderId,report:r}=commercial?{orderId:order.orderId,report:order.report}:readMockResult(actor,order); // rejects wrong owner, unpaid and revoked
  requireAssets(assets); // supplied by trusted server config, never from browser paths
  const de=r.language==='de',L=(sr,ger)=>de?ger:sr,mode=commercial?'DOSSIER':candidate?'AI_CANDIDATE':'MOCK';
  const money=n=>new Intl.NumberFormat(de?'de-DE':'sr-Latn-RS',{style:'currency',currency:'EUR'}).format(n/100);
  const doc=new PDFDocument({font:assets.regular,size:'A4',margins:{top:96,bottom:63,left:46,right:46},bufferPages:true,info:{Title:commercial?L('AUTO-CHECK – Lični dosije','AUTO-CHECK – Persönliches Kaufdossier'):L('AUTO-CHECK – Privatni probni dosije','AUTO-CHECK – Privates Testdossier'),Author:'DANINI'}});
  const chunks=[];const result=new Promise((resolve,reject)=>{doc.on('data',v=>chunks.push(v));doc.once('error',reject);doc.once('end',()=>resolve(Buffer.concat(chunks)));});
  doc.registerFont('Regular',assets.regular);doc.registerFont('Bold',assets.bold);
  function header(){
    doc.image(assets.logo,46,22,{fit:[145,44]});
    doc.font('Bold').fontSize(9).fillColor(teal).text('AUTO-CHECK • '+mode,350,36,{width:200,align:'right',lineBreak:false});
    doc.strokeColor(line).moveTo(46,77).lineTo(549,77).stroke();doc.x=46;doc.y=96;
  }
  doc.on('pageAdded',header);header();
  const width=503;
  function space(h){if(doc.y+h>doc.page.height-78)doc.addPage();}
  function title(s){space(34);doc.font('Bold').fontSize(15).fillColor(teal).text(s,{width});doc.moveDown(.35);}
  function body(s){doc.font('Regular').fontSize(10.5).fillColor(ink).text(String(s),{width,lineGap:3});doc.moveDown(.42);}
  function row(label,value){space(44);doc.font('Bold').fontSize(10).fillColor(muted).text(label,{width});body(value);}
  doc.font('Bold').fontSize(22).fillColor(ink).text(L('Priprema odluke pre kupovine','Kaufentscheidung vorbereiten'),{width});doc.moveDown(.4);
  doc.font('Bold').fontSize(10).fillColor(teal).text(commercial?L('LIČNI DOSIJE · PODACI KUPCA, NIJE NEZAVISNI PREGLED','PERSÖNLICHES KAUFDOSSIER · NUTZERANGABEN, KEINE UNABHÄNGIGE PRÜFUNG'):candidate?L('PRIVATNI SANDBOX TEST – REZULTAT MODELA NIJE POTVRĐEN','PRIVATER SANDBOX-TEST – MODELLERGEBNIS NICHT BESTÄTIGT'):L('PRIVATNI TEST – IZMIŠLJENI PODACI, BEZ NAPLATE','PRIVATER TEST – FIKTIVE DATEN, KEINE ZAHLUNG'),{width});doc.moveDown(.5);
  row(commercial?L('Referenca narudžbine','Bestellreferenz'):L('Referenca probnog predmeta','Referenz des Testvorgangs'),orderId);
  title(L('01 / Predmet i izvor','01 / Kaufgegenstand und Quelle'));
  if(r.category?.label)row(L('Kategorija','Kategorie'),r.category.label);
  body(r.listing);
  if(r.parts){row(L('Vozilo ili mašina','Fahrzeug oder Maschine'),r.parts.equipment);row(L('Oznaka ili specifikacija','Teilenummer oder Spezifikation'),r.parts.specification);row(L('Količina','Menge'),String(r.parts.quantity));if(r.parts.destination)row(L('Zemlja isporuke','Zielland'),r.parts.destination);body(L('Nije potvrda kompatibilnosti','Keine bestätigte Kompatibilität'));}
  body(L('Izvor je uneo korisnik; oglas nije nezavisno proveravan.','Quelle vom Nutzer eingegeben; Inserat nicht unabhängig geprüft.'));
  if(r.source?.url)body(r.source.url);
  if(r.purchasePlan){title(L('Vaša odluka – sledeći konkretan korak','Ihre Entscheidung – nächster konkreter Schritt'));body(r.purchasePlan.headline);body(r.purchasePlan.next);}
  title(L('02 / Dokazi i otvoreni podaci','02 / Nachweise und offene Angaben'));
  for(const item of r.documentation){const flag=item.status==='unknown'?L('OTVORENO','OFFEN'):L('IZJAVA KORISNIKA','NUTZERANGABE');row(item.label+'  |  '+flag,item.value??L('Nedostaje – zatraži dokaz.','Fehlt – Nachweis anfordern.'));}
  title(L('03 / Poznati iznosi (EUR)','03 / Bekannte Beträge (EUR)'));
  row(L('Cena iz oglasa','Inseratspreis'),money(r.costs.priceCents));row(L('Putovanje','Reise'),money(r.costs.travelCents));
  row(L('Poznati međuzbir – nije konačna cena','Bekannte Zwischensumme – kein Endpreis'),money(r.costs.knownSubtotalCents));
  row(L('Preostali budžet prema poznatom međuzbiru','Restbudget nach bekannter Zwischensumme'),money(r.costs.budgetRemainderCents));
  body(L('Carina, porezi, pregled, registracija i ostali troškovi nisu potvrđeni.','Zoll, Steuern, Prüfung, Zulassung und andere Kosten sind nicht bestätigt.'));
  if(doc.bufferedPageRange().count===1)doc.addPage();
  title(L('04 / Potpitanja za proveru','04 / Rückfragen zur Klärung'));
  if(candidate){
    body(commercial?L('AI pitanja su generisana na osnovu statusa dokaza i budžeta. Ona nisu nezavisna provera činjenica.','KI-Rückfragen wurden anhand des Nachweis- und Budgetstatus erstellt. Sie sind keine unabhängige Faktenprüfung.'):L('AI_CANDIDATE – sačuvan predlog za proveru, nije potvrđen stvarni poziv modela niti komercijalna isporuka.','AI_CANDIDATE – gespeicherter Vorschlag zur Prüfung; kein bestätigter Modellaufruf und keine kommerzielle Lieferung.'));
    row(L('Prijavljeni model (nije nezavisno proveren)','Gemeldetes Modell (nicht unabhängig geprüft)'),candidate.model);
    row(L('Prijavljeni tokeni i trošak (nepotvrđeno)','Gemeldete Token und Kosten (nicht bestätigt)'),candidate.usage.promptTokens+' / '+candidate.usage.completionTokens+' · '+candidate.usage.cost);
  }else body(L('Probni AI primer – nije rezultat stvarnog modelskog poziva.','KI-Testbeispiel – kein echter Modellaufruf.'));
  for(const q of (candidate?candidate.questions:r.questions))body('• '+q.text);
  title(L('05 / Nemačka pitanja prodavcu','05 / Deutsche Fragen an den Verkäufer'));
  for(const q of r.sellerQuestions)body('• '+q);
  title(L('06 / Radna kontrolna lista','06 / Persönliche Prüfliste'));
  const unknown=r.documentation.filter(d=>d.status==='unknown').length;
  body(L('Nedostaju unosi: '+unknown+' od '+r.documentation.length+'. Sve oblasti još treba proveriti; izjava nije dokaz.','Fehlende Angaben: '+unknown+' von '+r.documentation.length+'. Alle Bereiche noch prüfen; Angaben sind keine Nachweise.'));
  for(const item of r.documentation){
    space(29);
    const y=doc.y;
    doc.roundedRect(46,y-2,503,24,4).fill('#F8FAFC');
    doc.rect(55,y+4,10,10).strokeColor(teal).stroke();
    doc.font('Regular').fontSize(10).fillColor(ink).text(item.label+' – '+(item.status==='unknown'?L('zatraži dokaz','Nachweis anfordern'):L('proveri izjavu','Angabe überprüfen')),75,y+3,{width:460,lineBreak:false});
    doc.x=46;doc.y=y+30;
  }
  doc.moveDown(.3);
  title(L('07 / Sledeći korak','07 / Nächster Schritt'));
  if(r.purchasePlan){for(const task of r.purchasePlan.tasks??[])row((task.priority==='clarify'?L('RAZJASNITI: ','KLÄREN: '):'')+task.title,task.action);}
  body(L('Ne zaključuj kupovinu samo na osnovu ovog dosijea. Zatraži pisane dokaze i, po potrebi, nezavisan stručni pregled.','Nicht allein anhand dieses Dossiers kaufen. Schriftliche Nachweise und bei Bedarf eine unabhängige fachliche Prüfung einholen.'));
  body(r.notice);body(r.support);
  const pages=doc.bufferedPageRange();
  for(let i=pages.start;i<pages.start+pages.count;i++){
    doc.switchToPage(i);
    const bottom=doc.page.margins.bottom;doc.page.margins.bottom=0;
    doc.strokeColor(line).moveTo(46,doc.page.height-55).lineTo(549,doc.page.height-55).stroke();
    doc.font('Regular').fontSize(8).fillColor(muted).text('DANINI · AUTO-CHECK · '+mode+(commercial?'':' / TEST'),46,doc.page.height-45,{width:330,lineBreak:false});
    doc.text((i+1)+' / '+pages.count,480,doc.page.height-45,{width:69,align:'right',lineBreak:false});
    doc.page.margins.bottom=bottom;
  }
  doc.end();
  return {body:await result,contentType:'application/pdf',cacheControl:'private, no-store, max-age=0',disposition:'attachment; filename="DANINI-AUTO-CHECK-'+(de?'DE':'SR')+(commercial?'.pdf"':candidate?'-AI-CANDIDATE-TEST.pdf"':'-MOCK.pdf"')};
}
