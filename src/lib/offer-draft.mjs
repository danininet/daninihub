export function offerDraft(service, quantity, unit, extra) {
 const s=String(service).trim();
 const decimal=(v,maxDecimals)=>{const t=String(v).trim();if(!new RegExp('^\\d{1,7}(?:[.,]\\d{1,'+maxDecimals+'})?$').test(t))return NaN;return Number(t.replace(',','.'));};
 const q=decimal(quantity,2), p=decimal(unit,2), e=decimal(extra,2);
 if(!s||s.length>500||!Number.isFinite(q)||q<=0||!Number.isFinite(p)||!Number.isFinite(e))return null;
 const cents=Math.round(Math.round(q*100)*Math.round(p*100)/100)+Math.round(e*100);
 const money=n=>new Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR'}).format(n/100);
 const total=money(cents);
 return {total,text:['ANGEBOTSENTWURF – zur Prüfung','Sehr geehrte Damen und Herren,','Leistung: '+s,'Menge: '+q.toLocaleString('de-DE'),'Einzelpreis netto: '+money(Math.round(p*100)),'Zusatzkosten netto: '+money(Math.round(e*100)),'Gesamtbetrag netto: '+total,'Liefertermin, Zahlungsbedingungen und steuerliche Behandlung sind noch abzustimmen.','Mit freundlichen Grüßen'].join('\n\n')};
}
