'use strict';
// Private, one-shot Node job for Hostinger Cron or a controlled CLI invocation.
// No web endpoint, no background timer, no AI calls and no outbound email.
const {createImportOSStore}=require('./importos-store.js');
const {adapter,initializeGmailTables,withGmailPollLock}=require('./hostinger-native-gmail.cjs');

const MIN_INTERVAL=300;
const safeErrors=new Set(['gmail_intake_not_configured','gmail_provider_unavailable','gmail_invalid_response','gmail_response_too_large','gmail_readonly_scope_required','gmail_account_mismatch','gmail_label_mismatch','gmail_lock_unavailable','database_required']);
const errorCode=e=>safeErrors.has(e?.message)?e.message:'gmail_job_unavailable';
function jobScope(env){
 if(env.HOSTINGER_GMAIL_JOB_ENABLED!=='true')return 'disabled';
 if(env.GMAIL_INTAKE_ENABLED!=='true')return 'not_configured';
 if(!env.GMAIL_CLIENT_ID||!env.GMAIL_CLIENT_SECRET||!env.GMAIL_REFRESH_TOKEN||!env.GMAIL_INTAKE_ACCOUNT||!/^Label_\d+$/.test(env.GMAIL_INTAKE_LABEL_ID||''))return 'not_configured';
 if(env.HOSTINGER_GMAIL_JOB_MODE==='test'&&env.GMAIL_INTAKE_LABEL_NAME==='DANINI/Test')return 'test';
 if(env.HOSTINGER_GMAIL_JOB_MODE==='production'&&env.GMAIL_INTAKE_LABEL_NAME==='DANINI/Status/Novo'&&env.HOSTINGER_PUBLIC_DOMAIN_ENABLED==='true'&&env.HOSTINGER_OWNER_GMAIL_ENABLED==='true')return 'production';
 return 'not_configured';
}
function safeCounts(value){
 const counts={};
 for(const k of ['imported','duplicates','skipped','inspected']){
  if(!Number.isSafeInteger(value?.[k])||value[k]<0||value[k]>100)throw Error('invalid_poll_result');
  counts[k]=value[k];
 }
 if(typeof value.morePending!=='boolean'||value.externalSends!==0)throw Error('invalid_poll_result');
 return {...counts,morePending:value.morePending,externalSends:0};
}
async function runGmailJob({env=process.env,connect=options=>require('mysql2/promise').createPool(options),loadCore=()=>require('./hostinger-gmail-core.cjs')}={}){
 const scope=jobScope(env);
 if(scope==='disabled'||scope==='not_configured')return {status:scope,externalSends:0};
 const {connectionOptions}=createImportOSStore({env});
 if(!connectionOptions)return {status:'error',scope,error:'database_required',externalSends:0};
 let pool;
 try{
  pool=await connect({...connectionOptions,connectTimeout:5000,connectionLimit:1,waitForConnections:false});
  const result=await withGmailPollLock(pool,async connection=>{
   await initializeGmailTables(connection);
   await connection.execute("CREATE TABLE IF NOT EXISTS danini_gmail_job_state (scope VARCHAR(16) PRIMARY KEY, last_started_at BIGINT NOT NULL, last_finished_at BIGINT NULL, status VARCHAR(16) NOT NULL, counts_json TEXT NULL, error_code VARCHAR(64) NULL)");
   const [rows]=await connection.execute('SELECT UNIX_TIMESTAMP() AS now_epoch, (SELECT last_started_at FROM danini_gmail_job_state WHERE scope=?) AS last_started_at',[scope]);
   const now=Number(rows[0]?.now_epoch),last=rows[0]?.last_started_at;
   if(!Number.isSafeInteger(now)||now<=0||last!==null&&(!Number.isSafeInteger(Number(last))||Number(last)<0))throw Error('invalid_clock');
   if(last!==null&&now-Number(last)<MIN_INTERVAL)return {status:'cooldown',scope,externalSends:0};
   await connection.execute("INSERT INTO danini_gmail_job_state (scope,last_started_at,last_finished_at,status,counts_json,error_code) VALUES (?,?,NULL,'running',NULL,NULL) ON DUPLICATE KEY UPDATE last_started_at=VALUES(last_started_at),last_finished_at=NULL,status='running',counts_json=NULL,error_code=NULL",[scope,now]);
   try{
    const core=loadCore();
    const counts=safeCounts(await core.pollGmailIntake({...env,DANINI_DB:adapter(connection),AI_ENABLED:'false'}));
    await connection.execute('DELETE FROM gmail_intake_queue WHERE expires_at<=UNIX_TIMESTAMP()');
    await connection.execute('DELETE FROM auth_nonces WHERE expires_at<=UNIX_TIMESTAMP()');
    await connection.execute("UPDATE danini_gmail_job_state SET last_finished_at=UNIX_TIMESTAMP(),status='success',counts_json=?,error_code=NULL WHERE scope=?",[JSON.stringify(counts),scope]);
    return {status:'success',scope,...counts};
   }catch(e){
    const error=errorCode(e);
    await connection.execute("UPDATE danini_gmail_job_state SET last_finished_at=UNIX_TIMESTAMP(),status='error',error_code=? WHERE scope=?",[error,scope]);
    return {status:'error',scope,error,externalSends:0};
   }
  });
  return result.busy?{status:'busy',scope,externalSends:0}:result.value;
 }catch(e){return {status:'error',scope,error:errorCode(e),externalSends:0};}
 finally{if(pool)await pool.end().catch(()=>{});}
}
if(require.main===module){
 require('./hostinger-runtime-env.cjs').loadRuntimeEnv(__dirname);
 runGmailJob().then(result=>{
  console.log(JSON.stringify({event:'danini_gmail_job',...result}));
  if(result.status==='error'||result.status==='not_configured')process.exitCode=1;
 },()=>{
  console.log(JSON.stringify({event:'danini_gmail_job',status:'error',error:'gmail_job_unavailable',externalSends:0}));
  process.exitCode=1;
 });
}
module.exports={jobScope,runGmailJob,MIN_INTERVAL};
