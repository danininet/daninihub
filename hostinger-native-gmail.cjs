'use strict';
// Native Hostinger adapter; reuse the reviewed Gmail core without Cloudflare bindings.
const {createHash,createHmac,timingSafeEqual}=require('node:crypto');
const {createImportOSStore}=require('./importos-store.js');
function adapter(pool){
 return {prepare(sql){return {bind(...args){
  const query=sql.replace(/^INSERT OR IGNORE INTO /,'INSERT IGNORE INTO ');
  return {async first(){const [rows]=await pool.execute(query,args);return rows[0]||null;},
   async all(){const [rows]=await pool.execute(query,args);return {results:rows};},
   async run(){const [result]=await pool.execute(query,args);return {meta:{changes:result.affectedRows}};}};
 }}}};
}
async function initializeGmailTables(pool){
await pool.execute("CREATE TABLE IF NOT EXISTS gmail_intake_queue (id VARCHAR(64) PRIMARY KEY, received_at BIGINT NOT NULL, expires_at BIGINT NOT NULL, language VARCHAR(16) NOT NULL, vertical VARCHAR(64) NOT NULL, intent VARCHAR(64) NOT NULL, risk VARCHAR(64) NOT NULL, draft TEXT NOT NULL, status VARCHAR(32) NOT NULL DEFAULT 'awaiting_review', INDEX gmail_expiry(expires_at))");
await pool.execute("CREATE TABLE IF NOT EXISTS auth_nonces (nonce VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY, expires_at BIGINT NOT NULL, INDEX nonce_expiry(expires_at))");
}
// One database-scoped lock for manual and scheduled polls. Use the same
// connection for the lock and all writes; a lost connection cannot be reused.
const GMAIL_LOCK="CONCAT('danini:gmail:',LEFT(SHA2(DATABASE(),256),48))";
async function withGmailPollLock(pool,work){
 const connection=await pool.getConnection();
 let acquired=false, reusable=false;
 try{
  const [rows]=await connection.execute('SELECT GET_LOCK('+GMAIL_LOCK+',0) AS acquired');
  if(Number(rows[0]?.acquired)!==1){
   if(Number(rows[0]?.acquired)===0&&rows[0]?.acquired!==null){reusable=true;return {busy:true};}
   throw Error('gmail_lock_unavailable');
  }
  acquired=true;
  const value=await work(connection);
  return {busy:false,value};
 }finally{
  if(acquired){
   try{const [rows]=await connection.execute('SELECT RELEASE_LOCK('+GMAIL_LOCK+') AS released');reusable=Number(rows[0]?.released)===1;}catch{}
  }
  if(reusable)connection.release();else connection.destroy();
 }
}
function createNativeGmail({env=process.env,storeFactory=createImportOSStore,loadCore=()=>require('./hostinger-gmail-core.cjs')}={}){
 let pending;
 async function database(){
  if(!pending)pending=(async()=>{
   const store=storeFactory({env});
   if(!store.databaseConfigured)throw Error('database_required');
   await store.init();
   if(store.mode!=='mysql'||!store.pool)throw Error('database_required');
   try{
    await initializeGmailTables(store.pool);
    return store.pool;
   }catch(e){await store.pool.end().catch(()=>{});throw e;}
  })().catch(e=>{pending=undefined;throw e;});
  return pending;
 }
 return async function handler(req,res){
  res.set({'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer'});
  const isPoll=req.method==='POST'&&req.originalUrl==='/portal/gmail-intake/poll';
  const isQueue=req.method==='GET'&&req.originalUrl==='/portal/gmail-intake';
  if(!isPoll&&!isQueue)return res.sendStatus(404);
  const jwt=req.get('cf-access-jwt-assertion');
  const body=isPoll?JSON.stringify(req.body):'';
  const owner=typeof jwt==='string'&&jwt.length>0;
  if(owner){
   if(env.HOSTINGER_PUBLIC_DOMAIN_ENABLED!=='true'||env.HOSTINGER_OWNER_GMAIL_ENABLED!=='true'||req.hostname!=='daninihub.com')return res.status(401).json({error:'unauthorized'});
   if(jwt.length>16000||isPoll&&req.get('origin')!=='https://daninihub.com')return res.status(401).json({error:'unauthorized'});
  }else{
   if(!env.DIRECTOR_HMAC_SECRET||env.DIRECTOR_HMAC_SECRET.length<32)return res.status(503).json({error:'director_not_configured'});
   const time=req.get('x-danini-timestamp'),nonce=req.get('x-danini-nonce'),sig=req.get('x-danini-signature');
   if(typeof body!=='string'||!/^\d{10}$/.test(time||'')||Math.abs(Date.now()/1000-Number(time))>300||!/^[a-zA-Z0-9_-]{20,80}$/.test(nonce||'')||!/^[a-f0-9]{64}$/.test(sig||''))return res.status(401).json({error:'unauthorized'});
   const signed=[req.method,req.originalUrl,time,nonce,createHash('sha256').update(body).digest('hex')].join('\n');
   const expected=createHmac('sha256',env.DIRECTOR_HMAC_SECRET).update(signed).digest();
   if(!timingSafeEqual(expected,Buffer.from(sig,'hex')))return res.status(401).json({error:'unauthorized'});
  }
  try{
   const headers=new Headers();
   for(const k of owner?['cf-access-jwt-assertion','origin','content-type']:['x-danini-signature','x-danini-timestamp','x-danini-nonce','content-type'])if(req.get(k))headers.set(k,req.get(k));
   const request=new Request((owner?'https://daninihub.com':'https://native.invalid')+req.originalUrl,{method:req.method,headers,...(isPoll?{body}:{})});
   const ownerEnv={...env,SITE_ORIGIN:'https://daninihub.com'};
   let verifiedCore;
   if(owner){
    verifiedCore=loadCore();
    await verifiedCore.authorizeOwner(request,ownerEnv);
   }
   const pool=await database();
   const core=verifiedCore||loadCore();
   const runtime={...(owner?ownerEnv:env),DANINI_DB:adapter(pool),AI_ENABLED:'false'};
   let response;
   if(isPoll){
    const locked=await withGmailPollLock(pool,connection=>core.gmailPoll(request,{...runtime,DANINI_DB:adapter(connection)}));
    if(locked.busy)return res.status(409).json({error:'gmail_poll_busy'});
    response=locked.value;
   }else response=await core.gmailQueue(request,runtime);
   // Purge expired records only following successful authenticated requests.
   if(response.ok){const now=Math.floor(Date.now()/1000);await pool.execute('DELETE FROM gmail_intake_queue WHERE expires_at<=?',[now]);await pool.execute('DELETE FROM auth_nonces WHERE expires_at<=?',[now]);}
   return res.status(response.status).type('application/json').send(await response.text());
  }catch(e){
   const status=Number.isInteger(e.status)&&e.status>=400&&e.status<600?e.status:503;
   const allowed=new Set(['unauthorized','replayed_request','director_not_configured','owner_login_not_configured','gmail_intake_not_configured','invalid_fields','json_required','empty_body','invalid_json','too_large','gmail_provider_unavailable','gmail_invalid_response','gmail_response_too_large','gmail_readonly_scope_required','gmail_account_mismatch','gmail_label_mismatch']);
   return res.status(status).json({error:allowed.has(e.message)?e.message:'gmail_runtime_unavailable'});
  }
 };
}
async function checkNativeGmailStaging(env = process.env) {
 const result = {event:'gmail_staging_check', database:'not_configured', gmail:'not_configured'};
 if (env.GMAIL_INTAKE_LABEL_NAME !== 'DANINI/Test') {
  result.gmail='test_label_required';
  return result;
 }
 const {connectionOptions} = createImportOSStore({env});
 if (connectionOptions) {
  let connection;
  try {
   connection = await require('mysql2/promise').createConnection({...connectionOptions,connectTimeout:5000});
   await connection.query({sql:'SELECT 1',timeout:5000});
   result.database='reachable';
  } catch {
   result.database='unavailable';
  } finally {
   if (connection) connection.destroy();
  }
 }
 if (!env.GMAIL_CLIENT_ID || !env.GMAIL_CLIENT_SECRET || !env.GMAIL_REFRESH_TOKEN ||
     !env.GMAIL_INTAKE_ACCOUNT || !/^Label_\d+$/.test(env.GMAIL_INTAKE_LABEL_ID || '')) return result;
 try {
  const {verifyGmailSession} = require('./hostinger-gmail-core.cjs');
  await verifyGmailSession(env, failure => { result.provider = failure; });
  result.gmail='verified';
 } catch (error) {
  const errors = ['gmail_provider_unavailable','gmail_readonly_scope_required','gmail_account_mismatch','gmail_label_mismatch'];
  result.gmail=errors.includes(error.message) ? error.message : 'unavailable';
 }
 return result;
}
module.exports={adapter,initializeGmailTables,withGmailPollLock,createNativeGmail,checkNativeGmailStaging};
