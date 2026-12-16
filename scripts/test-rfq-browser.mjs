import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHmac,randomUUID,randomBytes} from 'node:crypto';
import {createRequire} from 'node:module';
import {once} from 'node:events';
const require=createRequire(import.meta.url);
const express=require('express'),mysql=require('mysql2/promise');
const {initializeAcademy}=require('../hostinger-academy-db.cjs');
const {mountHostingerAcademy}=require('../hostinger-academy.cjs');
if(process.env.GITHUB_ACTIONS!=='true'||process.env.RFQ_ISOLATED_DB!=='1')throw Error('CI isolated database only');
const base='http://127.0.0.1:4322',canonical='https://daninihub.com';
const secret='synthetic-rfq-browser-secret-'.repeat(3);
const pool=mysql.createPool({host:'127.0.0.1',port:3306,user:'rfq_test',password:'rfq_test_only',database:'rfq_test',connectionLimit:5});
const env={DB_HOST:'127.0.0.1',DB_PORT:'3306',DB_USER:'rfq_test',DB_PASSWORD:'rfq_test_only',DB_NAME:'rfq_test',HOSTINGER_PUBLIC_DOMAIN_ENABLED:'true',HOSTINGER_ACADEMY_PUBLIC_ENABLED:'true',HOSTINGER_RFQ_PUBLIC_ENABLED:'true',HOSTINGER_ACADEMY_PUBLIC_SECRET:secret,HOSTINGER_ACADEMY_PUBLIC_INVITES:'test@example.test',HOSTINGER_ACADEMY_OTP_APPROVED:'true',BREVO_API_KEY:'synthetic',DANINI_BREVO_SENDER:'test@example.test',DANINI_TURNSTILE_SITEKEY:'test',DANINI_TURNSTILE_SECRET:'test'};
const app=express();
// Local-only test harness: map localhost host/origin to the adapter's canonical
// hostname, without bypassing the actual cookie, authentication or SQL checks.
app.use((req,res,next)=>{
 if(req.headers.host!=='127.0.0.1:4322')return res.sendStatus(403);
 if(req.path.startsWith('/api/academy/')){
  if(!/^\/api\/academy\/rfq(?:\/[0-9a-f-]{36})?$/.test(req.path))return res.sendStatus(403);
  req.headers.host='daninihub.com';
  if(req.headers.origin===base)req.headers.origin=canonical;
 }
 next();
});
mountHostingerAcademy(app,express,env);
app.use(express.static('dist'));
const dir=await mkdtemp(join(tmpdir(),'rfq-pdf-'));
let browser,server;
const users=[];
try{
 await initializeAcademy(pool,true);
 async function user(){
  const id=randomUUID(),raw=randomBytes(32).toString('hex'),hash=createHmac('sha256',secret).update('session:'+raw).digest('hex'),now=Math.floor(Date.now()/1000);
  await pool.execute('INSERT INTO danini_public_academy_users(id,email_hash,created_at) VALUES (?,?,?)',[id,randomBytes(32).toString('hex'),now]);
  users.push(id);
  await pool.execute('INSERT INTO danini_public_academy_sessions(id,user_id,token_hash,expires_at,created_at) VALUES (?,?,?,?,?)',[randomUUID(),id,hash,now+3600,now]);
  return {id,raw};
 }
 async function count(id){
  const [rows]=await pool.execute('SELECT COUNT(*) AS n FROM danini_public_academy_rfq_cases WHERE owner_user_id=?',[id]);return Number(rows[0].n);
 }
 async function contextFor(who,width){
  const ctx=await browser.newContext({acceptDownloads:true,viewport:{width,height:820}});
  await ctx.addCookies([{name:'danini_academy_session',value:who.raw,domain:'127.0.0.1',path:'/api/academy/',httpOnly:true,sameSite:'Strict'}]);
  return ctx;
 }
 server=app.listen(4322,'127.0.0.1');await once(server,'listening');
 browser=await chromium.launch({args:['--no-sandbox']});
 const a=await user(),b=await user();
 for(const locale of ['de','sr']){
  for(const width of [390,1440]){
   const context=await contextFor(a,width);
   try{
    const page=await context.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('dialog',d=>d.accept());
    const publicRequests=[];
    const observe=r=>{if(r.url().includes('/api/academy/rfq'))publicRequests.push(r.url());};
    page.on('request',observe);
    await page.goto(base+'/'+locale+'/business/');
    await page.locator('[data-quantity]').fill('100');
    await page.locator('[data-service]').fill('Test');
    await page.locator('[data-download]').waitFor({state:'visible'});
    assert.equal(await page.locator('[data-download]').isEnabled(),true);
    assert.equal(await page.locator('[data-rfq-workspace]').isVisible(),false);
    assert.deepEqual(publicRequests,[]);
    page.off('request',observe);
    await page.goto(base+'/'+locale+'/business/?rfq=1');
    await page.locator('[data-rfq-controls]').waitFor({state:'visible'});
    await page.locator('[data-service]').fill('Čelična montaža');
    await page.locator('[data-quantity]').fill('100');
    await page.locator('[data-unit]').fill('2.50');
    await page.locator('[data-destination]').fill('Köln');
    await page.locator('[data-rfq-save]').click();
    await page.waitForFunction(()=>document.querySelector('[data-rfq-list]').value!=='');
    const id=await page.locator('[data-rfq-list]').inputValue();
    assert.equal(await count(a.id),1);
    const other=await contextFor(b,width);
    try{
     const p=await other.newPage();await p.goto(base+'/'+locale+'/business/?rfq=1');
     await p.locator('[data-rfq-controls]').waitFor({state:'visible'});
     assert.equal(await p.locator('[data-rfq-list] option').count(),1);
     const denied=await p.evaluate(async id=>{
      const r=await fetch('/api/academy/rfq/'+id,{method:'DELETE'});return r.status;
     },id);
     assert.equal(denied,404);assert.equal(await count(a.id),1);assert.equal(await count(b.id),0);
    }finally{await other.close();}
    await page.reload();
    await page.locator('[data-rfq-controls]').waitFor({state:'visible'});
    await page.locator('[data-rfq-list]').selectOption(id);
    assert.equal(await page.locator('[data-quantity]').inputValue(),'100');
    await page.locator('[data-quantity]').fill('125');
    await page.locator('[data-rfq-save]').click();
    await page.waitForFunction(()=>!document.querySelector('[data-rfq-save]').disabled);
    const [rows]=await pool.execute('SELECT content_json FROM danini_public_academy_rfq_cases WHERE id=? AND owner_user_id=?',[id,a.id]);assert.equal(JSON.parse(rows[0].content_json).quantity,'125');
    const [download]=await Promise.all([page.waitForEvent('download'),page.locator('[data-rfq-pdf]').click()]);
    const file=join(dir,locale+'-'+width+'.pdf');await download.saveAs(file);
    assert.equal((await readFile(file)).subarray(0,5).toString(),'%PDF-');
    const info=execFileSync('pdfinfo',[file],{encoding:'utf8'});assert.match(info,/Page size:\s+595 x 842 pts/);
    const text=execFileSync('pdftotext',['-layout',file,'-'],{encoding:'utf8'});assert.match(text,/Čelična montaža/);assert.match(text,/Köln/);assert.match(text,/312,50/);assert.match(text,locale==='de'?/Arbeitsentwurf/:/radni nacrt/i);
    await page.locator('[data-rfq-delete]').click();
    await page.waitForFunction(()=>document.querySelector('[data-rfq-list]').options.length===1);
    assert.equal(await count(a.id),0);assert.deepEqual(errors,[]);
    console.log('PASS RFQ browser + native Hostinger adapter + MariaDB + PDF',locale,width);
   }finally{await context.close();}
  }
 }
}finally{
 if(browser)await browser.close();
 if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
 for(const id of users)await pool.execute('DELETE FROM danini_public_academy_users WHERE id=?',[id]);
 await pool.end();await rm(dir,{recursive:true,force:true});
}
// The native adapter owns a private connection pool. This isolated CI
// process has completed its assertions and cleanup; terminate idle handles.
process.exit(0);
