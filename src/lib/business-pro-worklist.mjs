import {offerDraft} from './offer-draft.mjs';
export const WORKLIST_STATES=['clarify','price','review','invalid'];
const fields=['service','quantity','unit','extra','destination','requestedDate'];
const basics=['service','quantity','destination','requestedDate'];
const dictionary={
 de:{
 title:'DANINI Business Pro · RFQ-Arbeitsliste',note:'Nur bereits gespeicherte Vorgänge. Der Status bezeichnet den empfohlenen nächsten Arbeitsschritt; er bestätigt weder Versand noch Zahlung, Auftrag, Liefertermin oder Annahme. Der Betrag ist ein ungeprüfter Nettoentwurf. Exportdateien enthalten Ihre Eingaben: vertraulich aufbewahren.',
 fields:{service:'Artikel / Leistung',quantity:'Menge / Stunden',unit:'Einzelpreis',extra:'Zusatzkosten',destination:'Lieferort',requestedDate:'Wunschtermin'},
 columns:['Vorgang / ID','Zuletzt gespeichert','Artikel / Leistung','Menge','Lieferort','Wunschtermin','Nettoentwurf (EUR)','Nächster Schritt','Offene Angaben'],
 states:{clarify:'Fehlende Angaben klären',price:'Preis kalkulieren',review:'Entwurf und Konditionen prüfen',invalid:'Eingaben korrigieren'},
 none:'—',empty:'Keine passenden gespeicherten Vorgänge.',count:'Vorgänge',search:'Suche in gespeicherten Vorgängen',filter:'Nächster Schritt',all:'Alle',open:'Vorgang öffnen',csv:'Gefilterte Liste als CSV',html:'Gefilterte Liste zum Drucken speichern',
 },
 sr:{
 title:'DANINI Business Pro · Radna lista upita',note:'Samo već sačuvani predmeti. Status označava preporučeni naredni korak; ne potvrđuje slanje, naplatu, narudžbinu, rok isporuke ni prihvatanje ponude. Iznos je neproveren nacrt bez PDV-a. Izvezene datoteke sadrže vaše unose: čuvajte ih poverljivo.',
 fields:{service:'Artikal / usluga',quantity:'Količina / sati',unit:'Jedinična cena',extra:'Dodatni troškovi',destination:'Mesto isporuke',requestedDate:'Željeni rok'},
 columns:['Predmet / ID','Poslednje čuvanje','Artikal / usluga','Količina','Mesto isporuke','Željeni rok','Nacrt bez PDV-a (EUR)','Naredni korak','Nedostajući podaci'],
 states:{clarify:'Razjasniti nedostajuće podatke',price:'Obračunati cenu',review:'Proveriti nacrt i uslove',invalid:'Ispraviti unose'},
 none:'—',empty:'Nema odgovarajućih sačuvanih predmeta.',count:'Predmeta',search:'Pretraži sačuvane predmete',filter:'Naredni korak',all:'Svi',open:'Otvori predmet',csv:'Izvezi filtriranu listu u CSV',html:'Sačuvaj filtriranu listu za štampu'
 }
};
export const labelsFor=locale=>dictionary[locale==='de'?'de':'sr'];
const fold=s=>String(s??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/ß/g,'ss').replace(/đ/gi,'d').toLowerCase();
const escape=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const validDecimal=s=>/^\d{1,7}(?:[.,]\d{1,2})?$/.test(s);
export function buildWorklist(records,locale='sr'){
 const seen=new Set(),out=[];
 for(const raw of Array.isArray(records)?records:[]){
  if(!raw||typeof raw.id!=='string'||!raw.id||seen.has(raw.id)||!Number.isFinite(raw.updatedAt)||!raw.fields||!fields.every(k=>typeof raw.fields[k]==='string'))continue;
  seen.add(raw.id);
  const f=Object.fromEntries(fields.map(k=>[k,raw.fields[k].trim()]));
  const draft=offerDraft(f.service,f.quantity,f.unit,f.extra,{destination:f.destination,requestedDate:f.requestedDate});
  const missing=basics.filter(k=>!f[k]);
  let invalid=(!draft);
  if(f.quantity&&(!validDecimal(f.quantity)||Number(f.quantity.replace(',','.'))<=0))invalid=true;
  if(f.unit&&!validDecimal(f.unit))invalid=true;
  if(f.extra&&!validDecimal(f.extra))invalid=true;
  if(f.unit&&!f.extra)invalid=true;
  const state=invalid?'invalid':missing.length?'clarify':!f.unit?'price':'review';
  const required=[...missing,...(!f.unit?['unit']:[]),...(f.unit&&!f.extra?['extra']:[])];
  out.push({id:raw.id,updatedAt:raw.updatedAt,fields:f,state,missing:state==='clarify'?missing:state==='price'?['unit']:state==='invalid'?required:[],total:draft?.kind==='offer'?draft.total:null});
 }
 return out.sort((a,b)=>WORKLIST_STATES.indexOf(a.state)-WORKLIST_STATES.indexOf(b.state)||b.updatedAt-a.updatedAt||a.id.localeCompare(b.id));
}
export function filterWorklist(rows,{query='',state=''}={}){
 const q=fold(query).trim();
 return rows.filter(x=>(!state||state===x.state)&&(!q||fold([x.id,...Object.values(x.fields)].join(' ')).includes(q)));
}
export function worklistCells(x,locale){
 const t=labelsFor(locale),stamp=new Intl.DateTimeFormat(locale==='de'?'de-DE':'sr-Latn-RS',{dateStyle:'short',timeStyle:'short',timeZone:'UTC'}).format(x.updatedAt)+' UTC';
 return [x.id,stamp,x.fields.service,x.fields.quantity,x.fields.destination,x.fields.requestedDate,x.total??'',t.states[x.state],x.missing.map(k=>t.fields[k]).join('; ')].map(v=>v||t.none);
}
const safeCell=v=>{let s=String(v??'');if(/^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
export function renderWorklistCsv(rows,locale){
 const t=labelsFor(locale);
 return '\uFEFF'+[[t.title],[t.note],t.columns,...rows.map(x=>worklistCells(x,locale))].map(r=>r.map(safeCell).join(';')).join('\r\n')+'\r\n';
}
export function renderWorklistHtml(rows,locale){
 const t=labelsFor(locale),table='<thead><tr>'+t.columns.map(x=>'<th scope="col">'+escape(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(x=>'<tr>'+worklistCells(x,locale).map(x=>'<td>'+escape(x)+'</td>').join('')+'</tr>').join('')+'</tbody>';
 return '<!doctype html><html lang="'+(locale==='de'?'de':'sr')+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><title>'+escape(t.title)+'</title><style>body{font:15px/1.5 system-ui,sans-serif;color:#142b43;background:#fff;margin:3vw}h1{color:#174b51;font-size:1.75rem}table{width:100%;border-collapse:collapse;font-size:.85rem}td,th{text-align:left;overflow-wrap:anywhere;border:1px solid #9db8c6;padding:8px;vertical-align:top}th{background:#e8f0f3}p{max-width:90ch}.scroll{overflow:auto}@page{size:A4 landscape;margin:12mm}@media print{body{margin:0}table{font-size:9pt}.scroll{overflow:visible}tr{break-inside:avoid}}</style></head><body><h1>'+escape(t.title)+'</h1><p>'+escape(t.note)+'</p><p>'+escape(t.count)+': '+rows.length+'</p><div class="scroll"><table>'+table+'</table></div></body></html>';
}

export async function freshOfficeWorklist(read, expectedKey) { if(typeof expectedKey!=='string'||!/^[a-f0-9]{64}$/.test(expectedKey))throw Object.assign(Error('workspace_changed'),{status:401}); const result=await read(); if(result?.capabilities?.businessPro!==true||result.workspaceKey!==expectedKey||!Array.isArray(result.cases))throw Object.assign(Error('workspace_changed'),{status:401}); return result.cases; }
