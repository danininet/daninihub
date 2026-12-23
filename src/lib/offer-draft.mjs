export function offerDraft(service, quantity, unit, extra, {destination = '', requestedDate = ''} = {}) {
 const s=String(service).trim();
 const place=String(destination).trim(), date=String(requestedDate).trim();
 const decimal=(v,maxDecimals)=>{const t=String(v).trim();if(!new RegExp('^\\d{1,7}(?:[.,]\\d{1,'+maxDecimals+'})?$').test(t))return NaN;return Number(t.replace(',','.'));};
 const q=decimal(quantity,2), p=decimal(unit,2), e=decimal(extra,2);
 if(s.length>500||place.length>120||date.length>80)return null;
 if(!String(unit ?? '').trim()){
  if(String(quantity).trim()&&(!Number.isFinite(q)||q<=0))return null;
  if(!s&&!Number.isFinite(q)&&!place&&!date)return null;
  const questions=[];
  if(!s)questions.push('die genaue Artikelnummer bzw. den Zeichnungsstand');
  if(!Number.isFinite(q))questions.push('die gewünschte Menge');
  if(!place)questions.push('den Lieferort');
  if(!date)questions.push('den gewünschten Liefertermin');
  return {kind:'clarification',total:null,text:[
   'Guten Tag,',
   'vielen Dank für Ihre Anfrage.'+(Number.isFinite(q)?' Angefragte Menge: '+q.toLocaleString('de-DE')+'.':'')+(date?' Gewünschter Liefertermin: '+date+'.':''),
   s?'Angefragte Leistung: '+s+'.':'',
   place?'Genannter Zielort: '+place+'.':'',
   questions.length?'Könnten Sie uns bitte Folgendes mitteilen: '+questions.join('; ')+'.':'',
   'Wir prüfen, ob der Termin möglich ist, und melden uns bei Ihnen.',
   'Mit freundlichen Grüßen',
  ].filter(Boolean).join('\n\n')};
 }
 if(!s||!Number.isFinite(q)||q<=0||!Number.isFinite(p)||!Number.isFinite(e))return null;
 const cents=Math.round(Math.round(q*100)*Math.round(p*100)/100)+Math.round(e*100);
 const money=n=>new Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR'}).format(n/100);
 const total=money(cents);
 return {kind:'offer',total,text:['ANGEBOTSENTWURF – zur Prüfung','Sehr geehrte Damen und Herren,','Leistung: '+s,'Menge: '+q.toLocaleString('de-DE'),'Einzelpreis netto: '+money(Math.round(p*100)),'Zusatzkosten netto: '+money(Math.round(e*100)),'Gesamtbetrag netto: '+total,place?'Lieferort (angefragt): '+place:'',date?'Gewünschter Liefertermin (nicht bestätigt): '+date:'','Liefertermin, Zahlungsbedingungen und steuerliche Behandlung sind noch abzustimmen.','Mit freundlichen Grüßen'].filter(Boolean).join('\n\n')};
}
