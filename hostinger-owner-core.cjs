'use strict';
// Existing durable deterministic Core, reachable only through the verified owner.
// The owner delegates a fixed permitted function to a preserved role ID; this
// records a Core execution, NOT an invocation of the corresponding Paperclip agent.
const {createHash}=require('node:crypto');
const {createImportOSStore}=require('./importos-store.js');
const ROOT='https://daninihub.com',ROUTE='/portal/core/execute';
const roles=Object.freeze({
 'sales.demand.qualify':Object.freeze({role:'2b14bc19-65e0-415b-bf0a-f49e51bea90d',permission:'core:demand:qualify'}),
 'business.tender.assess':Object.freeze({role:'de0c2d59-56bb-4fc5-bce1-3775037cea6e',permission:'core:tender:assess'}),
 'autodanini.case.prepare':Object.freeze({role:'ef982ee2-43db-47cc-8deb-c46a196b3652',permission:'core:autodanini:prepare'}),
 'operations.staging.configuration':Object.freeze({role:'181a29b6-2bc2-48e0-97c3-4f9f6005f41f',permission:'core:staging:read'})
});
const ident=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,95}$/.test(v);
function validEnvelope(v){
 return v&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).length===4&&
 ['task_id','correlation_id','task_type','input'].every(k=>Object.hasOwn(v,k))&&
 ident(v.task_id)&&ident(v.correlation_id)&&Object.hasOwn(roles,v.task_type);
}
function createOwnerCoreDispatch({env=process.env,authorize=(req,e)=>require('./hostinger-gmail-core.cjs').authorizeOwner(req,e),connect=async options=>require('mysql2/promise').createPool(options),stagingConfigured=()=>false,runnerFactory=async (pool,options)=>(await import('./core/danini-core-tasks.mjs')).createDurableCoreTaskRunner(pool,options)}={}){
 let runtime;
 async function runner(){
  if(!runtime)runtime=(async()=>{
   const {connectionOptions}=createImportOSStore({env});
   if(!connectionOptions)throw Error('database_required');
   const pool=await connect({...connectionOptions,connectionLimit:2,queueLimit:8,connectTimeout:5000});
   try{return await runnerFactory(pool,{stagingEnabled:env.DANINI_STAGING_HEALTH==='true',stagingConfigured:stagingConfigured()===true});}catch(e){await pool.end?.().catch(()=>{});throw e;}
  })().catch(e=>{runtime=undefined;throw e;});
  return runtime;
 }
 return async(req,res)=>{
  res.set({'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer'});
  if(req.method!=='POST'||req.originalUrl!==ROUTE||req.hostname!=='daninihub.com'||env.HOSTINGER_PUBLIC_DOMAIN_ENABLED!=='true'||env.HOSTINGER_OWNER_FINANCE_ENABLED!=='true')return res.status(404).json({error:'not_found'});
  const jwt=req.get('cf-access-jwt-assertion'),origin=req.get('origin');
  if(typeof jwt!=='string'||!jwt||jwt.length>16000||origin!==ROOT)return res.status(401).json({error:'unauthorized'});
  let owner;
  try{owner=await authorize(new Request(ROOT+ROUTE,{method:'POST',headers:{'cf-access-jwt-assertion':jwt,origin}}),{...env,SITE_ORIGIN:ROOT});}
  catch(e){return res.status(e?.status===401||e?.status===403?401:503).json({error:e?.status===401||e?.status===403?'unauthorized':'core_authorization_unavailable'});}
  if(typeof owner!=='string'||!owner||owner.toLowerCase()!==env.DIRECTOR_EMAIL?.toLowerCase())return res.status(401).json({error:'unauthorized'});
  const task=req.body;if(!validEnvelope(task))return res.status(400).json({error:'invalid_task'});
  const role=roles[task.task_type];
  const principal={subject:'owner:'+createHash('sha256').update(owner.toLowerCase()).digest('hex').slice(0,48),role:role.role,permissions:[role.permission]};
  try{
   const execute=await runner(),outcome=await execute(task,principal);
   if(!outcome||!['success','duplicate','busy','cooldown','retry_exhausted','error','blocked','denied','rejected','review'].includes(outcome.status))return res.status(503).json({error:'core_result_unavailable'});
   const status=outcome.status==='error'?503:['busy','cooldown','retry_exhausted'].includes(outcome.status)?409:['denied','rejected'].includes(outcome.status)?400:200;
   return res.status(status).json({execution:'hostinger_core',delegatedRoleId:role.role,...outcome});
  }catch{return res.status(503).json({error:'core_runtime_unavailable'});}
 };
}
// The page is private and uses the same verified owner and execute endpoint.
function createOwnerCorePage({env=process.env,authorize=(req,e)=>require('./hostinger-gmail-core.cjs').authorizeOwner(req,e)}={}){
 return async(req,res)=>{
  res.set({'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer'});
  if(req.method!=='GET'||req.originalUrl!=='/portal/core'||req.hostname!=='daninihub.com'||env.HOSTINGER_PUBLIC_DOMAIN_ENABLED!=='true'||env.HOSTINGER_OWNER_FINANCE_ENABLED!=='true')return res.status(404).send('Nije dostupno.');
  const jwt=req.get('cf-access-jwt-assertion');
  if(typeof jwt!=='string'||!jwt||jwt.length>16000)return res.status(401).send('Prijava vlasnika je obavezna.');
  try{const owner=await authorize(new Request(ROOT+'/portal/core',{headers:{'cf-access-jwt-assertion':jwt}}),{...env,SITE_ORIGIN:ROOT});if(typeof owner!=='string'||!owner||owner.toLowerCase()!==env.DIRECTOR_EMAIL?.toLowerCase())return res.status(401).send('Prijava vlasnika je obavezna.');}
  catch(e){return res.status(e?.status===401||e?.status===403?401:503).send('Pristup nije potvrđen.');}
  const nonce=require('node:crypto').randomBytes(18).toString('base64');
  res.set({'Content-Security-Policy':"default-src 'none'; script-src 'nonce-"+nonce+"'; style-src 'nonce-"+nonce+"'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"});
  return res.status(200).type('html').send(ownerCoreHtml(nonce));
 };
}
function ownerCoreHtml(nonce){
 return '<!doctype html><html lang="sr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>DANINI – radni prostor vlasnika</title><style nonce="'+nonce+'">*{box-sizing:border-box}body{background:#edf4f6;color:#153647;font:16px/1.5 system-ui;margin:0}header{background:#12394b;color:white;padding:20px max(20px,5vw);display:flex;justify-content:space-between;align-items:center;gap:15px;flex-wrap:wrap}header a{color:white}main{max-width:950px;padding:20px;margin:auto}section{background:white;border:1px solid #c7d6df;border-radius:14px;padding:22px;margin:16px 0}h1{font-size:clamp(1.6rem,4vw,2.3rem)}h2{font-size:1.3rem}label{display:block;margin:12px 0 6px;font-weight:700}select,input,textarea,button{font:inherit;max-width:100%;border-radius:7px}select,input,textarea{display:block;width:100%;padding:10px;border:1px solid #648694;background:white;color:#153647}textarea{min-height:120px}button{padding:12px 18px;min-height:48px;background:#075e65;color:#fff;font-weight:700;border:1px solid #075e65;cursor:pointer;margin-top:14px}button:disabled{opacity:.6}button:focus-visible,select:focus-visible,input:focus-visible,textarea:focus-visible{outline:3px solid #b07c1e;outline-offset:3px}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#f1f5f9;padding:16px;border-radius:8px}small{display:block;color:#40596a}a{color:#075e65}[hidden]{display:none!important}</style><header><strong>DANINI · VLASNIČKI RADNI PROSTOR</strong><a href="/cdn-cgi/access/logout">Odjavi se</a></header><main><h1>Zadaj posao postojećoj poslovnoj ulozi</h1><p>Četiri proverene Core funkcije. Rezultat i stvarni Run ID dobijate po izvršenju. Ovo nisu Paperclip izvršenja, nema pristupa proizvoljnim komandama ili automatizovanog slanja poruka.</p><section><form id="work"><label for="kind">Posao i odgovorna uloga</label><select id="kind"><option value="business.tender.assess">Business – priprema tendera</option><option value="autodanini.case.prepare">AutoDanini – priprema dosijea</option><option value="sales.demand.qualify">Prodaja – kvalifikacija dokumentovane potražnje</option><option value="operations.staging.configuration">CTO – stanje konfiguracije</option></select><div id="fields"></div><button type="submit" id="submit">Izvrši zadatak</button></form><p id="status" role="status" aria-live="polite"></p><pre id="result" hidden></pre><button type="button" id="save" hidden>Sačuvaj rezultat (JSON)</button></section><section><h2>Finansije i evidencija</h2><p><a href="/portal/finance">Postojeća evidencija izvršenja i budžeta</a></p><p>Za složenije poslovne zadatke koristi postojeće delegiranje kroz Đuru i privatni Core. Novi opšti AI zadaci nisu dostupni kroz ovaj formular.</p></section></main><script nonce="'+nonce+'">'+ownerCoreClient.toString().replace(/^function ownerCoreClient\(\)\s*\{/,'').replace(/\}\s*$/,'')+'</script></html>';
}
function ownerCoreClient(){
 const $=id=>document.getElementById(id),kind=$('kind'),fields=$('fields'),status=$('status'),result=$('result'),save=$('save'),submit=$('submit');let last=null,busy=false,attempt=null;
 const labels=['Registracija i delatnost','Reference','Radnici i kapaciteti','Osiguranje i dokumentacija','Ponuda na nemačkom'];
 const answers=[['unknown','Nije provereno'],['yes','Da'],['partial','Delimično'],['no','Ne']];
 const categories=[['cars','Automobili'],['trucks','Kamioni i kombiji'],['trailers','Prikolice'],['tankers','Cisterne i specijalna vozila'],['construction','Građevinske mašine'],['agriculture','Poljoprivredne mašine'],['industrial','Industrijske mašine'],['parts','Delovi'],['tyres','Gume i felne']];
 const services=[['online','Pregled oglasa'],['seller','Priprema pitanja prodavcu'],['inspection','Priprema nezavisnog pregleda']];
 function field(id,label,opts){const l=document.createElement('label');l.htmlFor=id;l.textContent=label;const t=document.createElement(opts?'select':'textarea');t.id=id;t.required=true;if(opts)for(const [v,k] of opts){const o=document.createElement('option');o.value=v;o.textContent=k;t.append(o);}else t.maxLength=65536;fields.append(l,t);return t;}
 function note(text){const p=document.createElement('small');p.textContent=text;fields.append(p);}
 function render(){fields.replaceChildren();last=null;attempt=null;result.hidden=save.hidden=true;status.textContent='';
  if(kind.value==='business.tender.assess'){labels.forEach((l,i)=>field('answer'+i,l,answers));note('Samoprocena; nije potvrda prava učešća.');}
  else if(kind.value==='autodanini.case.prepare'){let cat=field('category','Kategorija',categories);field('service','Potrebna usluga',services);field('locale','Jezik',[['sr','Srpski'],['de','Nemački']]);const listing=field('listing','Oglas ili opis potrebe (najviše 500 znakova)');listing.maxLength=500;const part=field('part','Dodatni podaci za deo/gumu: JSON');part.maxLength=3000;part.placeholder='{"equipment":"","specification":"","quantity":1,"condition":"any","destination":""}';function sync(){const p=['parts','tyres'].includes(cat.value);part.hidden=!p;part.required=p;part.previousElementSibling.hidden=!p;listing.required=!p;}cat.addEventListener('change',sync);sync();note('Ne unosi kontakt, poverljive podatke ili dokumentaciju. Ne vrši spoljnu proveru niti šalje poruku.');}
  else if(kind.value==='sales.demand.qualify'){const t=field('signals','Dokumentovani signali (JSON lista)');t.placeholder='[{"source":"community","reference":"javna-referenca","asOf":"YYYY-MM-DD","published":"YYYY-MM-DD","deadline":null,"kind":"hypothesis","need":"unknown","intent":"unconfirmed","fit":"possible","channel":"unknown"}]';note('Samo već provereni javni signali bez ličnih podataka. Bodovanje ne traži kupce na internetu.');}
  else note('Provera postojeće staging konfiguracije bez promene produkcije.');
 }
 kind.addEventListener('change',render);$('work').addEventListener('input',()=>{attempt=null;last=null;result.hidden=save.hidden=true;});
 $('work').addEventListener('submit',async ev=>{ev.preventDefault();if(busy)return;let input;try{
  if(kind.value==='business.tender.assess')input={answers:labels.map((_,i)=>$('answer'+i).value)};
  else if(kind.value==='autodanini.case.prepare')input={schema:'autodanini.case.v1',locale:$('locale').value,service:$('service').value,sector:$('category').value,listing:$('listing').value,...(['parts','tyres'].includes($('category').value)?{parts:JSON.parse($('part').value)}:{})};
  else if(kind.value==='sales.demand.qualify')input={signals:JSON.parse($('signals').value)};else input={};
 }catch{status.textContent='Proveri format JSON podataka.';return;}
 busy=true;submit.disabled=kind.disabled=true;const controls=[...fields.querySelectorAll('select,textarea,input')];controls.forEach(x=>x.disabled=true);last=null;save.hidden=result.hidden=true;status.textContent='Zadatak se izvršava…';
 try{const id=attempt??('owner-'+crypto.randomUUID());attempt=id;const r=await fetch('/portal/core/execute',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',redirect:'error',body:JSON.stringify({task_id:id,correlation_id:id,task_type:kind.value,input})});const v=await r.json();if(!r.ok){status.textContent='Zadatak nije završen: '+String(v.error||v.status||r.status);return;}last=v;result.textContent=JSON.stringify(v,null,2);result.hidden=save.hidden=false;status.textContent=v.status==='success'?'Rezultat sačuvan u evidenciji.':v.status==='duplicate'?'Ovaj zahtev je već evidentiran. Prikazan je prethodni Run ID, bez ponavljanja.':'Status: '+v.status;}
 catch{status.textContent='Odgovor nije potvrđen. Ponovi isti zahtev bez izmene unosa ili se prijavi ponovo.';}
 finally{busy=false;submit.disabled=kind.disabled=false;controls.forEach(x=>x.disabled=false);}
 });
 save.addEventListener('click',()=>{if(!last)return;const u=URL.createObjectURL(new Blob([JSON.stringify(last,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='DANINI-Core-rezultat.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);});
 render();
}

module.exports={createOwnerCoreDispatch,createOwnerCorePage};
