import { createHash, createHmac, randomUUID } from 'node:crypto';

const ORIGIN='https://daninihub.com';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL=/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
const required=['requestId','kind','language','name','email','contract','cancellationType','reason','endDate'];
const invalid=()=>Object.assign(new Error('invalid_input'),{status:400});
const text=(v,min,max)=>{if(typeof v!=='string')throw invalid();v=v.trim();if(v.length<min||v.length>max||/[\u0000-\u001f\u007f]/.test(v))throw invalid();return v;};
export function validateRightsRequest(body){
 if(!body||Object.getPrototypeOf(body)!==Object.prototype||Object.keys(body).length!==required.length||!required.every(k=>Object.hasOwn(body,k)))throw invalid();
 const {requestId,kind,language,cancellationType}=body;
 if(!UUID.test(requestId||'')||!['withdrawal','cancellation'].includes(kind)||!['de','sr'].includes(language))throw invalid();
 const name=text(body.name,1,120), email=text(body.email,3,254).toLowerCase(), contract=text(body.contract,1,200),reason=text(body.reason,0,500),endDate=text(body.endDate,0,10);
 if(!EMAIL.test(email)||kind==='withdrawal'&&(cancellationType!==''||reason!==''||endDate!=='')||kind==='cancellation'&&!['ordinary','extraordinary'].includes(cancellationType)||kind==='cancellation'&&cancellationType==='ordinary'&&reason!=='')throw invalid();
 if(endDate&&(!/^\d{4}-\d{2}-\d{2}$/.test(endDate)||Number.isNaN(Date.parse(endDate+'T00:00:00Z'))||new Date(endDate+'T00:00:00Z').toISOString().slice(0,10)!==endDate))throw invalid();
 return {requestId:requestId.toLowerCase(),kind,language,name,email,contract,cancellationType,reason,endDate};
}
export function rightsReceipt(data,receiptId,receivedAt){
 const de=data.language==='de', cancel=data.kind==='cancellation', stamp=new Date(receivedAt).toISOString();
 const title=de?(cancel?'Eingangsbestätigung Ihrer Kündigung':'Eingangsbestätigung Ihres Widerrufs'):(cancel?'Potvrda prijema otkaza':'Potvrda prijema odustanka');
 const label=(a,b)=>de?a:b;
 return [title,`${label('Referenz','Referenca')}: ${receiptId}`,`${label('Eingang (UTC)','Prijem (UTC)')}: ${stamp}`,`${label('Name','Ime')}: ${data.name}`,`${label('E-Mail','E-pošta')}: ${data.email}`,`${label('Vertrag','Ugovor')}: ${data.contract}`,`${label('Erklärung','Izjava')}: ${cancel?label('Ich kündige den bezeichneten Vertrag.','Otkazujem navedeni ugovor.'):label('Ich widerrufe den bezeichneten Vertrag.','Odustajem od navedenog ugovora.')}`, ...(cancel?[`${label('Art','Vrsta')}: ${data.cancellationType==='ordinary'?label('ordentlich','redovni'):label('außerordentlich','vanredni')}`,`${label('Gewünschter Zeitpunkt','Željeni datum')}: ${data.endDate||label('frühestmöglich','najraniji mogući')}`,...(data.reason?[`${label('Grund','Razlog')}: ${data.reason}`]:[])]:[]),label('Ihre Erklärung ist eingegangen. Dies bestätigt den Eingang, nicht die rechtliche Prüfung oder eine bereits ausgeführte Erstattung. Bei Fragen: info@daninihub.com.','Vaša izjava je primljena. Ovo potvrđuje prijem, ne pravnu procenu ili već izvršeni povraćaj. Za pitanja: info@daninihub.com.')].join('\n');
}
export const rightsSchema=`CREATE TABLE IF NOT EXISTS danini_public_contract_rights (
 request_id CHAR(36) PRIMARY KEY, receipt_id CHAR(36) UNIQUE NOT NULL, fingerprint CHAR(64) NOT NULL,
 request_json TEXT NOT NULL, receipt_text TEXT NOT NULL, received_at BIGINT NOT NULL,
 customer_mail VARCHAR(12) NOT NULL DEFAULT 'pending', owner_mail VARCHAR(12) NOT NULL DEFAULT 'pending',
 customer_claimed_at BIGINT, owner_claimed_at BIGINT, review_state VARCHAR(20) NOT NULL DEFAULT 'received',
 INDEX rights_review (review_state,received_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`;
const fingerprint=d=>createHash('sha256').update(JSON.stringify(d)).digest('hex');
const hash=(secret,v)=>createHmac('sha256',secret).update(v).digest('hex');
export function rightsStore(pool,secret,now=Date.now){
 if(typeof secret!=='string'||secret.length<48)throw Error('rights_secret_missing');
 async function tx(fn){const c=await pool.getConnection();try{await c.beginTransaction();const result=await fn(c);await c.commit();return result;}catch(e){await c.rollback();throw e;}finally{c.release();}}
 async function bump(c,bucket,limit,t){await c.execute('INSERT INTO academy_rate_buckets(bucket,count,expires_at) VALUES (?,1,?) ON DUPLICATE KEY UPDATE count=IF(expires_at<?,1,count+1),expires_at=IF(expires_at<?,VALUES(expires_at),expires_at)',[bucket,t+86400,t,t]);const [rows]=await c.execute('SELECT count FROM academy_rate_buckets WHERE bucket=? FOR UPDATE',[bucket]);if(Number(rows[0]?.count)>limit)throw Object.assign(Error('rate_limit'),{status:429});}
 const stateTable='danini_public_contract_rights';
 return {
  async reserve(d,ip){return tx(async c=>{const fp=fingerprint(d), p=now(), id=randomUUID(), receipt=rightsReceipt(d,id,p);const [r]=await c.execute('INSERT IGNORE INTO '+stateTable+'(request_id,receipt_id,fingerprint,request_json,receipt_text,received_at) VALUES (?,?,?,?,?,?)',[d.requestId,id,fp,JSON.stringify(d),receipt,p]);const [rows]=await c.execute('SELECT * FROM '+stateTable+' WHERE request_id=? FOR UPDATE',[d.requestId]);const row=rows[0];if(!row||row.fingerprint!==fp)throw Object.assign(Error('request_conflict'),{status:409});if(r.affectedRows===1){const t=Math.floor(p/1000);await bump(c,'contract-rights-email:'+hash(secret,d.email),10,t);await bump(c,'contract-rights-ip:'+hash(secret,ip||'unknown'),60,t);}return row;});},
  async claim(id,audience){if(!['customer','owner'].includes(audience))throw Error('invalid_audience');const col=audience+'_mail',ts=audience+'_claimed_at',t=now();const [r]=await pool.execute('UPDATE '+stateTable+' SET '+col+'=?, '+ts+'=? WHERE request_id=? AND ('+col+'=? OR ('+col+'=? AND '+ts+'<?))',['sending',t,id,'pending','sending',t-120000]);return r.affectedRows===1;},
  async finish(id,audience,success){if(!['customer','owner'].includes(audience))throw Error('invalid_audience');const col=audience+'_mail';await pool.execute('UPDATE '+stateTable+' SET '+col+'=? WHERE request_id=? AND '+col+'=?',[success?'sent':'pending',id,'sending']);},
  async read(id){const [rows]=await pool.execute('SELECT * FROM '+stateTable+' WHERE request_id=?',[id]);return rows[0];},
  async pending(limit=10){if(!Number.isSafeInteger(limit)||limit<1||limit>20)throw Error('invalid_limit');const stale=now()-120000;const [rows]=await pool.execute('SELECT * FROM '+stateTable+" WHERE customer_mail='pending' OR owner_mail='pending' OR (customer_mail='sending' AND customer_claimed_at<?) OR (owner_mail='sending' AND owner_claimed_at<?) ORDER BY GREATEST(COALESCE(customer_claimed_at,0),COALESCE(owner_claimed_at,0)),received_at LIMIT "+limit,[stale,stale]);return rows;}
 };
}
async function deliverRights({store,send,row,data}){let sent=0,failed=0;for(const audience of ['customer','owner']){if(!await store.claim(data.requestId,audience))continue;let ok=false;try{await send({audience,email:data.email,language:data.language,receipt:row.receipt_text,receiptId:row.receipt_id});ok=true;}catch{}await store.finish(data.requestId,audience,ok);if(ok)sent++;else failed++;}return {sent,failed};}
export async function retryRightsReceipts({store,send,limit=10}){
 const rows=await store.pending(limit);let sent=0,failed=0;
 for(const row of rows){try{const data=validateRightsRequest(JSON.parse(row.request_json));if(data.requestId!==row.request_id||fingerprint(data)!==row.fingerprint)throw Error('invalid_record');const out=await deliverRights({store,send,row,data});sent+=out.sent;failed+=out.failed;}catch{failed++;}}
 return {examined:rows.length,sent,failed};
}
export async function submitRights({body,ip,store,send}){
 const data=validateRightsRequest(body), row=await store.reserve(data,ip); // Commit before sending any mail.
 await deliverRights({store,send,row,data});
 const current=await store.read(data.requestId);return {received:true,receiptId:row.receipt_id,receivedAt:new Date(Number(row.received_at)).toISOString(),receipt:row.receipt_text,emailConfirmation:current?.customer_mail==='sent'?'sent':'pending'};
}
export function makeRightsMailer(env,fetcher=fetch){
 const sender=env.DANINI_BREVO_SENDER, owner=env.DANINI_NOTIFY_TO||'info@daninihub.com';
 if(!env.BREVO_API_KEY||!EMAIL.test(sender||'')||!EMAIL.test(owner))throw Error('rights_mail_not_configured');
 return async({audience,email,language,receipt,receiptId})=>{const res=await fetcher('https://api.brevo.com/v3/smtp/email',{method:'POST',headers:{'api-key':env.BREVO_API_KEY,'content-type':'application/json'},body:JSON.stringify({sender:{name:'DANINI',email:sender},to:[{email:audience==='customer'?email:owner}],subject:(language==='de'?'DANINI – Erklärung ':'DANINI – izjava ')+receiptId,textContent:receipt}),signal:AbortSignal.timeout(10000)});if(!res.ok)throw Error('mail_not_confirmed');};
}
export function rightsConfigured(env){return env.HOSTINGER_COMMERCE_RIGHTS_ENABLED==='true'&&typeof env.HOSTINGER_ACADEMY_PUBLIC_SECRET==='string'&&env.HOSTINGER_ACADEMY_PUBLIC_SECRET.length>=48&&!!env.BREVO_API_KEY&&EMAIL.test(env.DANINI_BREVO_SENDER||'')&&EMAIL.test(env.DANINI_NOTIFY_TO||'info@daninihub.com');}
export async function contractRightsRoute(request,env,{store,send,ip}={}){
 const url=new URL(request.url);if(url.origin!==ORIGIN||!rightsConfigured(env)||!store||!send)return new Response(null,{status:404});
 const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
 if(url.pathname==='/api/academy/contract-rights/config'&&request.method==='GET')return json({enabled:true});
 if(url.pathname!=='/api/academy/contract-rights/request'||request.method!=='POST')return json({error:'method_not_allowed'},405);
 if(request.headers.get('origin')!==ORIGIN)return json({error:'invalid_origin'},403);
 if(!/^application\/json(?:;|$)/i.test(request.headers.get('content-type')||''))return json({error:'json_required'},415);
 try{const raw=await request.text();if(Buffer.byteLength(raw)>4096)return json({error:'too_large'},413);let body;try{body=JSON.parse(raw);}catch{return json({error:'invalid_input'},400);}return json(await submitRights({body,ip,store,send}),202);}catch(e){const status=[400,409,429].includes(e.status)?e.status:503;return json({error:status===503?'temporarily_unavailable':e.message},status);}
}
