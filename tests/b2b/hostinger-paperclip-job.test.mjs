import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {test}=require('node:test'),assert=require('node:assert/strict');
const {validateRoster,verifyLiveRoster,dispatch,apiClient,runPaperclipJob}=require('../../hostinger-paperclip-job.cjs');
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const companyId=uuid(99),agents=Array.from({length:35},(_,i)=>({id:uuid(i+1),name:'Fixture role '+i,reportsTo:i===0?null:uuid(1)}));
const roster={schema:'danini.agent-recovery.v1',companyId,agents};
const live=agents.map(a=>({...a,companyId,adapterType:'openclaw_gateway',status:'idle'}));
const task={id:uuid(98),assigneeAgentId:uuid(1),companyId,status:'todo',priority:'high',updatedAt:'2027-01-01T00:00:00Z'};
function fixture({agentRows=live,runs=[],issues=[task],response={id:uuid(97),agentId:uuid(1)}}={}){
 const calls=[];const api=async(path,body)=>{calls.push({path,body});if(path.endsWith('/agents'))return agentRows;if(path.includes('/heartbeat-runs?'))return runs;if(path.includes('/issues?'))return issues;if(path.endsWith('/wakeup'))return response;throw Error('unexpected');};
 return {calls,api};
}
test('all 35 original identity records and tree required',()=>{assert.equal(validateRoster(roster),roster);assert.throws(()=>validateRoster({...roster,agents:agents.slice(1)}));assert.throws(()=>validateRoster({...roster,agents:agents.map((a,i)=>i===1?{...a,reportsTo:a.id}:a)}));assert.throws(()=>verifyLiveRoster(roster,live.map((a,i)=>i===0?{...a,adapterType:'codex_local'}:a)));});
test('one actual API wake, correct original agent and task, genuine receipt only',async()=>{let f=fixture();let r=await dispatch({api:f.api,roster});assert.equal(r.status,'wake_accepted');assert.equal(r.runId,uuid(97));assert.equal(f.calls.filter(c=>c.body).length,1);assert.equal(f.calls.at(-1).body.payload.issueId,task.id);assert.equal(f.calls.at(-1).body.idempotencyKey.length,64);});
test('existing running agent or queued run stops any wake',async()=>{for(const f of [fixture({runs:[{status:'queued'}]}),fixture({agentRows:live.map((a,i)=>i===0?{...a,status:'running'}:a)})]){assert.equal((await dispatch({api:f.api,roster})).status,'busy');assert.equal(f.calls.filter(c=>c.body).length,0)}});
test('no work, foreign task, paused, skipped are not successful execution',async()=>{for(const f of [fixture({issues:[]}),fixture({issues:[{...task,companyId:uuid(96)}]}),fixture({agentRows:live.map((a,i)=>i===0?{...a,status:'paused'}:a)})])assert.equal((await dispatch({api:f.api,roster})).wakeups,0);let f=fixture({response:{status:'skipped'}});assert.equal((await dispatch({api:f.api,roster})).status,'wakeup_skipped');});
test('unknown or foreign run receipt fails closed',async()=>{let f=fixture({response:{status:'queued'}});await assert.rejects(dispatch({api:f.api,roster}),/wakeup_receipt_unverified/);f=fixture({response:{id:uuid(97),agentId:uuid(2)}});await assert.rejects(dispatch({api:f.api,roster}),/wakeup_receipt_unverified/);});
test('unverified budget or disabled never accesses API',async()=>{const bomb=()=>{throw Error('network forbidden')};assert.equal((await runPaperclipJob({env:{},fetcher:bomb})).status,'disabled');assert.equal((await runPaperclipJob({env:{DANINI_PAPERCLIP_CRON_ENABLED:'true'},fetcher:bomb})).status,'adapter_budget_not_verified');});
test('authentication never sent over external insecure HTTP and redirects rejected',async()=>{assert.throws(()=>apiClient({PAPERCLIP_API_URL:'http://example.test',PAPERCLIP_API_KEY:'fixture-token-not-real'},()=>{}));const api=apiClient({PAPERCLIP_API_URL:'https://example.test',PAPERCLIP_API_KEY:'fixture-token-not-real'},async(u,o)=>{assert.equal(o.redirect,'error');return {ok:false,status:429}});await assert.rejects(api('/api/agents'),/paperclip_http_429/);});
