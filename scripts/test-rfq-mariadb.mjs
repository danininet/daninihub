import assert from 'node:assert/strict';
import {createHmac,randomUUID,randomBytes} from 'node:crypto';
import {createRequire} from 'node:module';
import {academyRoute} from '../src/academy/routes.mjs';
const require=createRequire(import.meta.url);
const mysql=require('mysql2/promise');
const {initializeAcademy}=require('../hostinger-academy-db.cjs');
if(process.env.GITHUB_ACTIONS!=='true'||process.env.RFQ_ISOLATED_DB!=='1')throw Error('CI isolated database only');
const pool=mysql.createPool({host:'127.0.0.1',port:3306,user:'rfq_test',password:'rfq_test_only',database:'rfq_test',connectionLimit:5});
const secret='synthetic-rfq-test-secret-'.repeat(3), origin='https://rfq.example.test';
const input={language:'sr',service:'Čelična montaža',quantity:'100',unit:'2.50',extra:'0',destination:'Köln',requestedDate:'Freitag'};
try{
 const db=await initializeAcademy(pool,true);
 const env={ACADEMY_AUTH_ENABLED:'true',ACADEMY_INVITE_ONLY:'true',ACADEMY_RFQ_ENABLED:'true',ACADEMY_AUTH_SECRET:secret,MAIL_TEST_RECIPIENTS:'test@example.test',SITE_ORIGIN:origin,DANINI_DB:db,DANINI_TURNSTILE_SITEKEY:'test',DANINI_TURNSTILE_SECRET:'test',BREVO_API_KEY:'test',DANINI_BREVO_SENDER:'test@example.test'};
 async function user(expired=false){
  const id=randomUUID(),raw=randomBytes(32).toString('hex'),hash=createHmac('sha256',secret).update('session:'+raw).digest('hex'),now=Math.floor(Date.now()/1000);
  await pool.execute('INSERT INTO danini_public_academy_users(id,email_hash,created_at) VALUES (?,?,?)',[id,randomBytes(32).toString('hex'),now]);
  await pool.execute('INSERT INTO danini_public_academy_sessions(id,user_id,token_hash,expires_at,created_at) VALUES (?,?,?,?,?)',[randomUUID(),id,hash,now+(expired?-1:3600),now]);
  return {id,cookie:'danini_academy_session='+raw};
 }
 const a=await user(),b=await user(),expired=await user(true);
 async function req(who,path='',method='GET',body,override={}){
  return academyRoute(new Request(origin+'/api/academy/rfq'+path,{method,headers:{cookie:who?.cookie||'',origin,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})}),{...env,...override});
 }
 // Exercise simultaneous first inserts by different owners, then clean up.
 for(let round=0;round<12;round++){
  const ids=[randomUUID(),randomUUID()];
  const responses=await Promise.all([req(a,'/'+ids[0],'PUT',input),req(b,'/'+ids[1],'PUT',input)]);
  assert.deepEqual(responses.map(r=>r.status),[200,200]);
  assert.equal((await req(a,'/'+ids[0],'DELETE')).status,200);
  assert.equal((await req(b,'/'+ids[1],'DELETE')).status,200);
 }
 const id=randomUUID();
 assert.equal((await req(a,'','GET',undefined,{ACADEMY_RFQ_ENABLED:'false'})).status,404);
 assert.equal((await req(null)).status,401);
 assert.equal((await req(expired)).status,401);
 assert.equal((await req(a,'/'+id,'PUT',input)).status,200);
 assert.equal((await req(a,'/'+id,'PUT',{...input,quantity:'125'})).status,200);
 const list=await (await req(a)).json();assert.equal(list.cases.length,1);assert.equal(list.cases[0].fields.quantity,'125');
 assert.equal((await (await req(b)).json()).cases.length,0);
 assert.equal((await req(b,'/'+id,'PUT',input)).status,409);
 assert.equal((await req(b,'/'+id,'DELETE')).status,404);
 const statuses=await Promise.all(Array.from({length:10},()=>req(a,'/'+randomUUID(),'PUT',input)));
 assert.equal(statuses.filter(x=>x.status===200).length,9);
 assert.equal(statuses.filter(x=>x.status===409).length,1);
 assert.equal((await req(a,'/'+id,'DELETE')).status,200);
 assert.equal((await req(b,'/'+randomUUID(),'PUT',input)).status,200);
 const deleted=await academyRoute(new Request(origin+'/api/academy/account',{method:'DELETE',headers:{cookie:a.cookie,origin,'content-type':'application/json'},body:JSON.stringify({confirm:'DELETE'})}),env);
 assert.equal(deleted.status,200);
 const [rows]=await pool.execute('SELECT COUNT(*) AS n FROM danini_public_academy_rfq_cases WHERE owner_user_id=?',[a.id]);assert.equal(Number(rows[0].n),0);
 assert.equal((await req(a)).status,401);
 assert.equal((await (await req(b)).json()).cases.length,1);
 console.log('PASS real MariaDB: session, isolation, retry, concurrent quota, delete, account cascade, disabled gate');
}finally{await pool.end();}
