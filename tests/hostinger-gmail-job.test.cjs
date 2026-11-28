'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {jobScope,runGmailJob}=require('../hostinger-gmail-job.cjs');
const {withGmailPollLock}=require('../hostinger-native-gmail.cjs');
const env={HOSTINGER_GMAIL_JOB_ENABLED:'true',HOSTINGER_GMAIL_JOB_MODE:'test',GMAIL_INTAKE_ENABLED:'true',GMAIL_CLIENT_ID:'fake',GMAIL_CLIENT_SECRET:'fake',GMAIL_REFRESH_TOKEN:'fake',GMAIL_INTAKE_ACCOUNT:'qa@example.invalid',GMAIL_INTAKE_LABEL_ID:'Label_42',GMAIL_INTAKE_LABEL_NAME:'DANINI/Test',DB_HOST:'localhost',DB_USER:'qa',DB_NAME:'qa',AI_ENABLED:'true'};
const result={imported:1,duplicates:2,skipped:0,inspected:1,morePending:false,externalSends:0};
function fixture({acquired=1,last=null,released=1}={}){
 const calls=[];const conn={
 execute:async(sql,args)=>{
 calls.push({sql,args});
 if(sql.includes('GET_LOCK'))return [[{acquired}]];
 if(sql.includes('RELEASE_LOCK'))return [[{released}]];
 if(sql.startsWith('SELECT UNIX_TIMESTAMP'))return [[{now_epoch:1000,last_started_at:last}]];
 return [{affectedRows:1}];
 },release(){calls.push({sql:'release'})},destroy(){calls.push({sql:'destroy'})}};
 return {conn,calls,pool:{getConnection:async()=>conn,end:async()=>{calls.push({sql:'end'})}}};
}
test('job is opt-in and production requires exact label and public owner gates',async()=>{
 assert.equal(jobScope({}),'disabled');
 const p={...env,HOSTINGER_GMAIL_JOB_MODE:'production',GMAIL_INTAKE_LABEL_NAME:'DANINI/Status/Novo'};
 assert.equal(jobScope(p),'not_configured');
 assert.equal(jobScope({...p,HOSTINGER_PUBLIC_DOMAIN_ENABLED:'true',HOSTINGER_OWNER_GMAIL_ENABLED:'true'}),'production');
 assert.equal(jobScope({...env,GMAIL_INTAKE_LABEL_NAME:'DANINI/Status/Novo'}),'not_configured');
 const fail=()=>assert.fail('must not connect or load core');
 for(const e of [{},{...env,GMAIL_INTAKE_ENABLED:'false'},p]){
  const r=await runGmailJob({env:e,connect:fail,loadCore:fail});
  assert.ok(['disabled','not_configured'].includes(r.status));
 }
});
test('busy and uncertain locks never execute work; uncertain lock destroys connection',async()=>{
 for(const [acquired,expected] of [[0,'release'],[null,'destroy']]){
  const f=fixture({acquired});
  if(acquired===0)assert.deepEqual(await withGmailPollLock(f.pool,()=>assert.fail()),{busy:true});
  else await assert.rejects(withGmailPollLock(f.pool,()=>assert.fail()),/gmail_lock_unavailable/);
  assert.equal(f.calls.at(-1).sql,expected);
 }
});
test('successful job records counters, disables AI and shares locked connection',async()=>{
 const f=fixture();let coreCalls=0;
 const r=await runGmailJob({env,connect:async()=>f.pool,loadCore:()=>({pollGmailIntake:async e=>{
  coreCalls++;assert.equal(e.AI_ENABLED,'false');
  await e.DANINI_DB.prepare('INSERT OR IGNORE INTO gmail_intake_queue(id) VALUES (?)').bind('qa').run();
  return result;
 }})});
 assert.deepEqual(r,{status:'success',scope:'test',...result});assert.equal(coreCalls,1);
 assert.ok(f.calls.some(c=>c.sql.startsWith('INSERT IGNORE INTO gmail_intake_queue')));
 assert.ok(f.calls.some(c=>c.sql.includes("status='success'")&&JSON.parse(c.args[0]).externalSends===0));
 assert.ok(f.calls.some(c=>c.sql.includes('RELEASE_LOCK')));
 assert.equal(f.calls.at(-1).sql,'end');
});
test('persistent cooldown and busy skip Gmail access',async()=>{
 for(const [opts,status] of [[{last:701},'cooldown'],[{acquired:0},'busy']]){
  const f=fixture(opts);const r=await runGmailJob({env,connect:()=>f.pool,loadCore:()=>assert.fail('no provider call')});
  assert.equal(r.status,status);
 }
});
test('provider failures are sanitized and recorded; lock and pool released',async()=>{
 const f=fixture();
 const r=await runGmailJob({env,connect:()=>f.pool,loadCore:()=>({pollGmailIntake:async()=>{throw Error('private-token-and-message')}})});
 assert.deepEqual(r,{status:'error',scope:'test',error:'gmail_job_unavailable',externalSends:0});
 assert.ok(f.calls.some(c=>c.sql.includes("status='error'")));
 assert.ok(!JSON.stringify(f.calls).includes('private-token-and-message'));
 assert.equal(f.calls.at(-1).sql,'end');
});
test('unexpected outbound-send count never records success',async()=>{
 const f=fixture();
 const r=await runGmailJob({env,connect:()=>f.pool,loadCore:()=>({pollGmailIntake:async()=>({...result,externalSends:1})})});
 assert.equal(r.status,'error');assert.ok(!f.calls.some(c=>c.sql.includes("status='success'")));
});
