'use strict';
// Existing one-shot cron and deterministic Core share a DB connection lock.
// A durable per-operation row records attempts; no new scheduler or queue.
const {createHash,randomUUID}=require('node:crypto');
const COOLDOWN=300,MAX_ATTEMPTS=3,LEASE_SECONDS=1800;
const LOCK="CONCAT('danini:job:',LEFT(SHA2(CONCAT(DATABASE(),':',?),256),48))";
const CREATE=`CREATE TABLE IF NOT EXISTS danini_native_job_runs (
 job_name VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 idempotency_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 attempt SMALLINT UNSIGNED NOT NULL, run_id CHAR(36) NOT NULL,
 started_at BIGINT UNSIGNED NOT NULL, lease_until BIGINT UNSIGNED NOT NULL,
 finished_at BIGINT UNSIGNED NULL, status VARCHAR(16) NOT NULL, error_code VARCHAR(64) NULL,
 PRIMARY KEY(job_name,idempotency_key), INDEX native_job_latest(job_name,started_at)
) ENGINE=InnoDB`;
const tools=new Set(['sales.demand.qualify','business.tender.assess','autodanini.case.prepare','operations.staging.configuration']);
const digest=s=>createHash('sha256').update(s).digest('hex');
const allowedJob=job=>job==='budget-observer'||tools.has(job);
async function runNativeJob(pool,job,work,{key=null}={}){
 if(!allowedJob(job)||typeof work!=='function'||(job==='budget-observer'?key!==null:!/^[a-f0-9]{64}$/.test(key||'')))throw Error('native_job_not_allowed');
 const run_id=randomUUID();let conn;
 try{conn=await pool.getConnection();}catch{return {status:'error',error:'native_job_unavailable',run_id,executionUncertain:false};}
 let acquired=false,reusable=false,started=false;const lockKey=job==='budget-observer'?job:job+':'+key;
 try{
  const [[lock]]=await conn.execute('SELECT GET_LOCK('+LOCK+',0) AS acquired',[lockKey]);
  if(lock?.acquired===0||lock?.acquired==='0'){reusable=true;return {status:'busy'};}
  if(lock?.acquired!==1&&lock?.acquired!=='1')throw Error('native_job_lock_unavailable'); acquired=true;
  await conn.execute(CREATE);
  const [[clock]]=await conn.execute('SELECT UNIX_TIMESTAMP() AS now_epoch');const now=Number(clock?.now_epoch);
  if(!Number.isSafeInteger(now)||now<=0)throw Error('native_job_clock');
  const [[previous]]=await conn.execute(key?'SELECT * FROM danini_native_job_runs WHERE job_name=? AND idempotency_key=?':'SELECT * FROM danini_native_job_runs WHERE job_name=? ORDER BY started_at DESC LIMIT 1',key?[job,key]:[job]);
  if(previous&&(!['success','error','running','blocked','denied','rejected','review'].includes(previous.status)||!Number.isSafeInteger(Number(previous.attempt))||Number(previous.attempt)<1||Number(previous.attempt)>MAX_ATTEMPTS))throw Error('native_job_state');
  const age=previous?now-Number(previous.started_at):COOLDOWN;
  if(!Number.isSafeInteger(age)||age<0)throw Error('native_job_clock');
  const terminal=previous&&!['running','error'].includes(previous.status);
  if(key&&terminal)return {status:'duplicate',idempotency_key:key,previousStatus:previous.status,previousRunId:previous.run_id,previousAttempt:Number(previous.attempt)};
  if(previous&&age<COOLDOWN)return {status:'cooldown'};
  // New work begins only after the previous bounded retry series finishes.
  const continuing=previous&&!terminal&&Number(previous.attempt)<MAX_ATTEMPTS;
  if(previous&&!terminal&&!continuing&&(key||age<3600))return {status:'retry_exhausted'};
  const idempotency_key=key||(continuing?previous.idempotency_key:digest(job+':'+Math.floor(now/COOLDOWN)));
  if(!/^[a-f0-9]{64}$/.test(idempotency_key))throw Error('native_job_state');
  const attempt=continuing?Number(previous.attempt)+1:1;
  await conn.execute("INSERT INTO danini_native_job_runs (job_name,idempotency_key,attempt,run_id,started_at,lease_until,finished_at,status,error_code) VALUES (?,?,?,?,?,?,NULL,'running',NULL) ON DUPLICATE KEY UPDATE attempt=VALUES(attempt),run_id=VALUES(run_id),started_at=VALUES(started_at),lease_until=VALUES(lease_until),finished_at=NULL,status='running',error_code=NULL",[job,idempotency_key,attempt,run_id,now,now+LEASE_SECONDS]);started=true;
  // The advisory lock on this same connection is authoritative even past the
  // recorded lease_until. On process loss MySQL releases it automatically;
  // a successor may safely recover only side-effect-free or idempotent work.
  const scoped={execute:conn.execute.bind(conn),beginTransaction:conn.beginTransaction.bind(conn),commit:conn.commit.bind(conn),rollback:conn.rollback.bind(conn),release(){}};
  const db={execute:scoped.execute,getConnection:async()=>scoped};
  const context={run_id,idempotency_key,attempt,recovered:previous?.status==='running'};let result;
  try{result=await work(db,new Date(now*1000),context);}catch{
   try{await conn.rollback();}catch{}
   const [done]=await conn.execute("UPDATE danini_native_job_runs SET status='error',finished_at=UNIX_TIMESTAMP(),error_code='native_job_work_unavailable' WHERE job_name=? AND idempotency_key=? AND run_id=? AND status='running'",[job,idempotency_key,run_id]);
   if(done.affectedRows!==1)throw Error('native_job_completion_unconfirmed');
   return {status:'error',error:'native_job_work_unavailable',...context};
  }
  const outcome=job==='budget-observer'?'success':({completed:'success',blocked:'blocked',denied:'denied',rejected:'rejected',review:'review'})[result?.status];
  if(!outcome)throw Error('native_job_invalid_outcome');
  const [done]=await conn.execute("UPDATE danini_native_job_runs SET status=?,finished_at=UNIX_TIMESTAMP(),error_code=NULL WHERE job_name=? AND idempotency_key=? AND run_id=? AND status='running'",[outcome,job,idempotency_key,run_id]);
  if(done.affectedRows!==1)throw Error('native_job_completion_unconfirmed');
  return {status:outcome,...context,result};
 }catch{return {status:'error',error:'native_job_unavailable',run_id,executionUncertain:started};}
 finally{if(acquired){try{const [[row]]=await conn.execute('SELECT RELEASE_LOCK('+LOCK+') AS released',[lockKey]);reusable=row?.released===1||row?.released==='1';}catch{}}if(reusable)conn.release();else conn.destroy();}
}
// Owner-only readback of the existing durable ledger. No mutations, no customer
// input, idempotency keys, actor data or result text; unknown rows do not prove a run.
async function readNativeJobEvidence(pool){
 const names=['budget-observer',...tools],statuses=['success','error','running','blocked','denied','rejected','review'];
 const unavailable=()=>({available:false,jobs:names.map(job=>({job,status:'unavailable'})),registeredCoreFunctions:tools.size});
 if(!pool||typeof pool.execute!=='function')return unavailable();
 try{
  const jobs=[];
  for(const job of names){
   const [rows]=await pool.execute("SELECT run_id,attempt,started_at,finished_at,status FROM danini_native_job_runs WHERE job_name=? ORDER BY started_at DESC,run_id DESC LIMIT 1",[job]);
   if(!Array.isArray(rows)||rows.length>1)throw Error('invalid_evidence');
   if(rows.length===0){jobs.push({job,status:'not_recorded'});continue;}
   const r=rows[0],attempt=Number(r.attempt),startedAt=Number(r.started_at),finishedAt=r.finished_at==null?null:Number(r.finished_at);
   if(typeof r.run_id!=='string'||!/^[a-f0-9-]{36}$/i.test(r.run_id)||!statuses.includes(r.status)||!Number.isSafeInteger(attempt)||attempt<1||attempt>MAX_ATTEMPTS||!Number.isSafeInteger(startedAt)||startedAt<=0||(finishedAt!==null&&(!Number.isSafeInteger(finishedAt)||finishedAt<startedAt))||(r.status==='running'?finishedAt!==null:finishedAt===null))throw Error('invalid_evidence');
   jobs.push({job,runId:r.run_id,attempt,startedAt,finishedAt,status:r.status});
  }
  return {available:true,jobs,registeredCoreFunctions:tools.size};
 }catch{return unavailable();}
}
module.exports={runNativeJob,readNativeJobEvidence,COOLDOWN,MAX_ATTEMPTS,LEASE_SECONDS};
