// Process economics based solely on customer-provided inputs. No AI or network.
const number=(value,max,integer=false)=> {
 if(value===null)return null;
 if(typeof value!=='number'||!Number.isFinite(value)||value<0||value>max||(integer&&!Number.isInteger(value)))throw new TypeError('Invalid input');
 return value;
};
const string=(v,max,required=false)=>{
 if(typeof v!=='string'||v.length>max||(required&&!v.trim()))throw new TypeError('Invalid text');
 return v.trim();
};
const all=(...v)=>v.every(n=>n!==null);
export function auditProcesses(processes){
 if(!Array.isArray(processes)||!processes.length||processes.length>5)throw new TypeError('One to five processes required');
 const rows=processes.map(p=>{
  const name=string(p.name,100,true),owner=string(p.owner??'',100);
  if(!['estimate','measured','unknown'].includes(p.evidence))throw new TypeError('Invalid evidence');
  const count=number(p.count,100000,true),before=number(p.before,1440),after=number(p.after,1440),rate=number(p.rate,10000),monthly=number(p.monthly,1000000),setup=number(p.setup,1000000);
  const hours=all(count,before,after)?count*(before-after)/60:null;
  const gross=all(hours,rate)?hours*rate:null;
  const net=all(gross,monthly)?gross-monthly:null;
  const payback=all(net,setup)&&net>0?setup/net:null;
  const status=hours===null||net===null||setup===null?'unknown':net<=0||hours<=0?'review':'model';
  return {name,owner,count,before,after,rate,monthly,setup,evidence:p.evidence,hours,gross,net,payback,status};
 });
 const sum=key=>rows.every(x=>x[key]!==null)?rows.reduce((s,x)=>s+x[key],0):null;
 return {rows,total:{hours:sum('hours'),net:sum('net'),setup:sum('setup'),unknown:rows.filter(r=>r.status==='unknown').length}};
}
const labels={
 de:{title:'Prozess- und Wirtschaftlichkeitsanalyse',name:'Prozess',owner:'Verantwortliche Rolle',count:'Vorgänge/Monat',before:'Heute: Minuten/Vorgang',after:'Ziel: Minuten/Vorgang',rate:'Interner Stundensatz (EUR)',monthly:'Laufende Zusatzkosten/Monat (EUR)',setup:'Einmaliger Aufwand (EUR)',hours:'Zeitgewinn (Std./Monat)',gross:'Rechnerischer Zeitwert (EUR/Monat)',net:'Rechnerischer Vorteil nach Zusatzkosten (EUR/Monat)',payback:'Modell-Amortisation (Monate)',evidence:'Datengrundlage',status:'Nächster Schritt',estimate:'Eigene Schätzung',measured:'Eigene Messwerte / Annahme prüfen',unknown:'Nicht erfasst',model:'Pilot durchführen und Werte messen',review:'Ablauf oder Kosten zuerst überarbeiten',total:'Summe (nur bei vollständigen Angaben)',limit:'Schätzung auf Basis Ihrer Angaben; keine Garantie einer Kostensenkung oder Umsatzsteigerung. Zeitwert ist keine tatsächliche Einsparung. Vor Investition fünf echte Vorgänge messen, Zielzeit prüfen und Zusatzkosten bestätigen.',next:'Pilot: zuständige Rolle festlegen, fünf Vorgänge vor und nach der Änderung messen; Ergebnis und Fehler prüfen; Entscheidung erst nach Vergleich.'},
 sr:{title:'Analiza poslovnih procesa i isplativosti',name:'Proces',owner:'Odgovorna uloga',count:'Predmeta mesečno',before:'Sada: minuta po predmetu',after:'Cilj: minuta po predmetu',rate:'Interni trošak sata (EUR)',monthly:'Dodatni mesečni trošak (EUR)',setup:'Jednokratno ulaganje (EUR)',hours:'Razlika u vremenu (sati mesečno)',gross:'Računska vrednost vremena (EUR mesečno)',net:'Računska korist nakon dodatnih troškova (EUR mesečno)',payback:'Procena povrata ulaganja (meseci)',evidence:'Osnova podataka',status:'Naredni korak',estimate:'Sopstvena procena',measured:'Sopstvena merenja / proveriti pretpostavku',unknown:'Nije evidentirano',model:'Izvršiti pilot i izmeriti rezultate',review:'Prvo preispitati proces ili troškove',total:'Zbir (samo uz potpune podatke)',limit:'Procena na osnovu vaših podataka; nema garancije uštede ili povećanja prihoda. Vrednost vremena nije stvarna novčana ušteda. Pre ulaganja izmerite pet stvarnih predmeta, proverite ciljno vreme i potvrdite dodatne troškove.',next:'Pilot: odredite odgovornu ulogu, izmerite pet predmeta pre i posle promene, proverite rezultat i greške; odlučite tek posle poređenja.'}
};
const getLabels=locale=>{if(!['de','sr'].includes(locale))throw new TypeError('Invalid locale');return labels[locale]};
const fmt=(n,locale)=>n===null?'—':typeof n==='number'?new Intl.NumberFormat(locale==='de'?'de-DE':'sr-Latn-RS',{maximumFractionDigits:2}).format(n):n;
const keys=['name','owner','count','before','after','rate','monthly','setup','hours','gross','net','payback','evidence','status'];
const value=(row,key,locale)=>['evidence','status'].includes(key)?getLabels(locale)[row[key]]:fmt(row[key],locale);
export function auditReport(result,locale){
 const l=getLabels(locale);
 return ['DANINI Business Audit',l.title,l.limit,'',...result.rows.flatMap((row,i)=>[(i+1)+'. '+row.name,...keys.slice(1).map(key=>l[key]+': '+value(row,key,locale)),'']),l.total+': '+l.hours+' '+fmt(result.total.hours,locale)+' · '+l.net+' '+fmt(result.total.net,locale)+' · '+l.setup+' '+fmt(result.total.setup,locale),'',l.next].join('\n');
}
export function auditCsv(result,locale){
 const l=getLabels(locale);
 const safe=v=>'"'+String(v??'').replace(/^[\s\uFEFF]*[=+@-]/,m=>"'"+m).replaceAll('"','""')+'"';
 return [keys.map(key=>safe(l[key])).join(';'),...result.rows.map(row=>keys.map(key=>safe(value(row,key,locale))).join(';'))].join('\r\n')+'\r\n';
}
