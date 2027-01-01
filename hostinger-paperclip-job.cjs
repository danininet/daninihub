'use strict';
// Private one-shot wakeup for existing Paperclip/OpenClaw agents. No agent creation,
// model calls, public route, task creation, completion or configuration changes.
const {createHash}=require('node:crypto');
const {readFileSync,lstatSync}=require('node:fs');
const {isAbsolute}=require('node:path');
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const id=v=>typeof v==='string'&&UUID.test(v);
const fail=code=>Object.assign(new Error(code),{safeCode:code});
function validateRoster(r){
 if(r?.schema!=='danini.agent-recovery.v1'||!id(r.companyId)||!Array.isArray(r.agents)||r.agents.length!==35)throw fail('invalid_roster');
 const byId=new Map(),names=new Set();
 for(const a of r.agents){
  if(!id(a.id)||typeof a.name!=='string'||!a.name||byId.has(a.id)||names.has(a.name)||(a.reportsTo!==null&&!id(a.reportsTo)))throw fail('invalid_roster');
  byId.set(a.id,a);names.add(a.name);
 }
 if(r.agents.filter(a=>a.reportsTo===null).length!==1)throw fail('invalid_hierarchy');
 for(const a of r.agents){
  const visited=new Set();let p=a;
  while(p){if(visited.has(p.id))throw fail('invalid_hierarchy');visited.add(p.id);
   if(p.reportsTo===null)break;p=byId.get(p.reportsTo);if(!p)throw fail('invalid_hierarchy');
  }
 }
 return r;
}
function readRoster(path){
 if(!isAbsolute(path||''))throw fail('private_roster_required');
 const stat=lstatSync(path);
 if(!stat.isFile()||stat.isSymbolicLink()||(stat.mode&0o077)!==0||stat.size>131072)throw fail('private_roster_permissions');
 return validateRoster(JSON.parse(readFileSync(path,'utf8')));
}
function apiClient(env,fetcher){
 let origin;
 try{origin=new URL(env.PAPERCLIP_API_URL);}catch{throw fail('paperclip_url_required');}
 if((origin.protocol!=='https:'&&!(origin.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(origin.hostname)))||origin.username||origin.password||origin.search||origin.hash||!['/',''].includes(origin.pathname))throw fail('paperclip_url_invalid');
 const token=env.PAPERCLIP_API_KEY;
 if(typeof token!=='string'||token.length<16||/\s/.test(token))throw fail('paperclip_key_required');
 return async(path,body=null)=>{
  let res;
  try{res=await fetcher(new URL(path,origin),{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(12000)});}catch{throw fail('paperclip_unreachable');}
  if(!res.ok)throw fail('paperclip_http_'+res.status);
  if(body&&res.status!==202)throw fail('paperclip_wakeup_not_accepted');
  try{return await res.json();}catch{throw fail('paperclip_invalid_response');}
 };
}
const list=(v,key)=>{const a=Array.isArray(v)?v:v?.[key];if(!Array.isArray(a))throw fail('paperclip_invalid_response');return a;};
function verifyLiveRoster(original,live){
 if(live.length!==35)throw fail('live_roster_mismatch');
 const ids=new Map(live.map(a=>[a.id,a]));
 if(ids.size!==35)throw fail('live_roster_mismatch');
 for(const a of original.agents){
  const x=ids.get(a.id);
  if(!x||x.companyId!==original.companyId||x.name!==a.name||(x.reportsTo??null)!==a.reportsTo||x.adapterType!=='openclaw_gateway')throw fail('live_roster_mismatch');
 }
 return ids;
}
async function dispatch({api,roster}){
 const base='/api/companies/'+roster.companyId;
 const live=verifyLiveRoster(roster,list(await api(base+'/agents'),'agents'));
 // A queued/running original agent must finish before another wakeup.
 const runs=list(await api(base+'/heartbeat-runs?summary=true&limit=1000'),'runs');
 if(runs.some(r=>r.redacted))throw fail('run_telemetry_not_authorized');
 if([...live.values()].some(a=>a.status==='running')||runs.some(r=>['queued','running','pending','starting'].includes(r.status)))return {status:'busy',verifiedAgents:35,wakeups:0};
 if(runs.some(r=>!['succeeded','success','completed','failed','error','cancelled','canceled','timed_out','timeout','skipped'].includes(r.status)))throw fail('unknown_run_status');
 const issues=list(await api(base+'/issues?status=todo,in_progress'),'issues');
 // Real tasks only, assigned to original agents, no automatic issue creation.
 const eligible=issues.filter(t=>id(t.id)&&id(t.assigneeAgentId)&&live.has(t.assigneeAgentId)&&live.get(t.assigneeAgentId).status==='idle'&&['todo','in_progress'].includes(t.status)&&t.companyId===roster.companyId&&t.dependencyReady!==false&&!(t.unresolvedBlockerCount>0)&&!t.activeRun&&t.displayStatus!=='monitoring');
 const rank={critical:0,high:1,medium:2,low:3};
 // The issue list is priority-ordered by Paperclip; in-progress agents go first.
 eligible.sort((a,b)=>(a.status==='in_progress'?0:1)-(b.status==='in_progress'?0:1)||(rank[a.priority]??4)-(rank[b.priority]??4));
 const task=eligible[0];
 if(!task)return {status:'no_eligible_assigned_task',verifiedAgents:35,wakeups:0,paused:[...live.values()].filter(a=>a.status==='paused').length};
 // Fixed key prevents repeated wakeup of the same assignment revision; no synthetic run ID.
 if(typeof task.updatedAt!=='string'||!Number.isFinite(Date.parse(task.updatedAt)))throw fail('task_revision_required');
 const key=createHash('sha256').update([roster.companyId,task.assigneeAgentId,task.id,task.updatedAt].join(':')).digest('hex');
 const result=await api('/api/agents/'+task.assigneeAgentId+'/wakeup',{source:'automation',triggerDetail:'system',reason:'DANINI assigned business task',payload:{issueId:task.id},idempotencyKey:key,forceFreshSession:false});
 if(result?.status==='skipped')return {status:'wakeup_skipped',verifiedAgents:35,wakeups:0,agentId:task.assigneeAgentId,issueId:task.id};
 const runId=result?.executionRunId??result?.id;
 const agentId=result?.executionAgentId??result?.agentId;
 if(!id(runId)||agentId!==task.assigneeAgentId)throw fail('wakeup_receipt_unverified');
 // Admission is distinct from business completion. The Paperclip run is authoritative.
 return {status:'wake_accepted',verifiedAgents:35,wakeups:1,agentId,issueId:task.id,runId};
}
function readiness(env) {
 const missing=[];
 for(const key of ['PAPERCLIP_API_URL','PAPERCLIP_API_KEY','DANINI_AGENT_ROSTER_FILE'])
  if(!env[key]?.trim())missing.push(key);
 for(const key of ['HOSTINGER_AI_FINANCIAL_GUARD','DANINI_PAPERCLIP_ADAPTER_BUDGET_VERIFIED'])
  if(env[key]!=='true')missing.push(key);
 let rosterValid=false;
 try {readRoster(env.DANINI_AGENT_ROSTER_FILE);rosterValid=true;}catch{}
 return {missing,rosterValid,enabled:env.DANINI_PAPERCLIP_CRON_ENABLED==='true'};
}
async function runPaperclipJob({env=process.env,fetcher=globalThis.fetch,loadRoster=readRoster,connect=options=>require('mysql2/promise').createPool(options)}={}){
 if(env.DANINI_PAPERCLIP_CRON_ENABLED!=='true')return {status:'disabled',wakeups:0};
 // Existing external adapter budgets/provider and authorization must be checked at the
 // runtime before enabling. This job cannot enforce a different server's model settings.
 if(env.HOSTINGER_AI_FINANCIAL_GUARD!=='true'||env.DANINI_PAPERCLIP_ADAPTER_BUDGET_VERIFIED!=='true')return {status:'adapter_budget_not_verified',wakeups:0};
 let pool,conn,locked=false;
 try{
  const roster=validateRoster(loadRoster(env.DANINI_AGENT_ROSTER_FILE)),api=apiClient(env,fetcher);
  const {connectionOptions}=require('./importos-store.js').createImportOSStore({env});
  if(!connectionOptions)throw fail('database_required');
  pool=await connect({...connectionOptions,connectTimeout:5000,connectionLimit:1,waitForConnections:false});
  conn=await pool.getConnection();
  const [[row]]=await conn.execute("SELECT GET_LOCK(CONCAT('danini:paperclip:',LEFT(SHA2(DATABASE(),256),40)),0) AS acquired");
  if(row?.acquired!==1&&row?.acquired!=='1')return {status:'busy',wakeups:0};
  locked=true;return await dispatch({api,roster});
 }catch(e){return {status:'blocked',error:e.safeCode||'runtime_unavailable',wakeups:null};}
 finally{if(conn){try{if(locked)await conn.execute("SELECT RELEASE_LOCK(CONCAT('danini:paperclip:',LEFT(SHA2(DATABASE(),256),40)))");conn.release();}catch{conn.destroy();}}if(pool)await pool.end().catch(()=>{});}
}
if(require.main===module){
 require('./hostinger-runtime-env.cjs').loadRuntimeEnv(__dirname);
 if(process.argv.includes('--check-config')) {
  const report=readiness(process.env);
  console.log(JSON.stringify({event:'danini_paperclip_config',...report}));
  if(report.missing.length||!report.rosterValid)process.exitCode=1;
 } else runPaperclipJob().then(r=>{console.log(JSON.stringify({event:'danini_paperclip_cron',...r}));if(['blocked','adapter_budget_not_verified'].includes(r.status))process.exitCode=1;});
}
module.exports={readRoster,readiness,validateRoster,verifyLiveRoster,apiClient,dispatch,runPaperclipJob};
