'use strict';
// Private one-shot execution inside existing Hostinger runtime. The actual
// Paperclip heartbeat owns the task; this bridge never wakes, assigns, creates,
// or impersonates an agent and never changes the Paperclip review state.
const {createImportOSStore}=require('./importos-store.js');
const {coreRoleGrants}=require('./hostinger-owner-core.cjs');
const COMPANY='acdc82a2-fdb2-417a-8e63-2232867514f8';
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const plain=v=>v&&Object.getPrototypeOf(v)===Object.prototype;
const invalid=(error,status='blocked')=>({status,error});
function apiOrigin(env){
 // Deployment-controlled origin, not task data. Never follow redirects with
 // a run token, and only allow HTTP on the existing private loopback host.
 try{
  const expected=new URL(env.DANINI_PAPERCLIP_ORIGIN);
  const actual=new URL(env.PAPERCLIP_API_URL);
  if(expected.username||expected.password||expected.search||expected.hash||expected.pathname!=='/'||
     actual.username||actual.password||actual.search||actual.hash||
     !['/','/api','/api/'].includes(actual.pathname)||actual.origin!==expected.origin||
     !(expected.protocol==='https:'||(expected.protocol==='http:'&&['127.0.0.1','[::1]'].includes(expected.hostname))))return null;
  return expected.origin;
 }catch{return null;}
}
async function executePaperclipCore(input,{env=process.env,fetcher=fetch,connect=opts=>require('mysql2/promise').createPool(opts),runnerFactory=async(pool,options)=>(await import('./core/danini-core-tasks.mjs')).createDurableCoreTaskRunner(pool,options)}={}){
 if(env.HOSTINGER_PUBLIC_DOMAIN_ENABLED!=='true'||env.HOSTINGER_PAPERCLIP_CORE_ENABLED!=='true')return invalid('bridge_disabled');
 if(!plain(input)||Object.keys(input).length!==2||!Object.hasOwn(input,'task_type')||!Object.hasOwn(input,'input')||
    typeof input.task_type!=='string'||!Object.hasOwn(coreRoleGrants,input.task_type))return invalid('invalid_task','rejected');
 const origin=apiOrigin(env),agentId=env.PAPERCLIP_AGENT_ID,runId=env.PAPERCLIP_RUN_ID,issueId=env.PAPERCLIP_TASK_ID,token=env.PAPERCLIP_API_KEY;
 if(!origin||env.PAPERCLIP_COMPANY_ID!==COMPANY||![agentId,runId,issueId].every(uuid)||
    typeof token!=='string'||!token||token.length>16000)return invalid('authenticated_heartbeat_required','denied');
 const grant=coreRoleGrants[input.task_type];
 if(grant.role!==agentId)return invalid('role_not_authorized','denied');
 const get=async path=>{
  const r=await fetcher(origin+path,{method:'GET',redirect:'error',headers:{Authorization:'Bearer '+token,'X-Paperclip-Run-Id':runId,Accept:'application/json'},signal:AbortSignal.timeout(7000)});
  if(!r.ok)throw Error('paperclip_read_failed');
  const body=await r.text();
  if(body.length>262144)throw Error('paperclip_response_too_large');
  return JSON.parse(body);
 };
 let agent,issue;
 try{
  agent=await get('/api/agents/me');
  issue=await get('/api/issues/'+issueId);
 }catch{return invalid('paperclip_auth_or_assignment_unavailable');}
 if(agent?.id!==agentId||agent?.companyId!==COMPANY||['paused','terminated','error'].includes(agent?.status)||
    issue?.id!==issueId||issue?.companyId!==COMPANY||issue?.assigneeAgentId!==agentId||
    issue?.status!=='in_progress'||issue?.checkoutRunId!==runId)return invalid('heartbeat_ownership_not_verified','denied');
 // Do not infer staging availability from an env flag. The live web runtime
 // already owns that check; leave the operation there until it can be reused.
 if(input.task_type==='operations.staging.configuration')return invalid('staging_runtime_readback_required');
 const {connectionOptions}=createImportOSStore({env});
 if(!connectionOptions)return invalid('database_required');
 let pool;
 try{
  pool=await connect({...connectionOptions,connectionLimit:1,waitForConnections:false,connectTimeout:5000});
  const execute=await runnerFactory(pool,{});
  const outcome=await execute({task_id:issueId,correlation_id:runId,task_type:input.task_type,input:input.input},
    {subject:'paperclip:'+agentId,role:agentId,permissions:[grant.permission]});
  // Result belongs to the current authenticated heartbeat; leave task status
  // and independent review to the existing Paperclip workflow. No model call.
  return {execution:'paperclip_core',agentId,issueId,paperclipRunId:runId,...outcome};
 }catch{return invalid('core_runtime_unavailable');}
 finally{if(pool)await pool.end().catch(()=>{});}
}
async function readTask(){
 const chunks=[];let size=0;
 for await(const chunk of process.stdin){size+=chunk.length;if(size>65536)throw Error('input_too_large');chunks.push(chunk);}
 return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
if(require.main===module){
 (async()=>{
  try{
   require('./hostinger-runtime-env.cjs').loadRuntimeEnv(__dirname);
   const result=await executePaperclipCore(await readTask());
   // This stdout is for the same private heartbeat, not a public route or a
   // general-purpose log. The agent must submit the evidence to review.
   process.stdout.write(JSON.stringify(result)+'\n');
   if(result.status!=='success'&&result.status!=='duplicate')process.exitCode=1;
  }catch{process.stdout.write(JSON.stringify(invalid('bridge_input_or_environment_unavailable'))+'\n');process.exitCode=1;}
 })();
}
module.exports={executePaperclipCore};
