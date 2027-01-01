'use strict';
const {validateRoster,verifyLiveRoster}=require('./hostinger-paperclip-job.cjs');

// Server-side only. The original role grants stay in the owner dispatcher.
// Never infer authority from a job payload, a title, or a reporting edge.
function createRoleDirectory(roster, live) {
  const verified=verifyLiveRoster(validateRoster(roster),live);
  const roles=new Map(roster.agents.map(a=>[a.id,Object.freeze({
    id:a.id,manager:a.reportsTo,status:verified.get(a.id).status
  })]));
  function chain(id) {
    const result=[];
    for(let role=roles.get(id);role;role=roles.get(role.manager)) result.push(role.id);
    return Object.freeze(result);
  }
  function resolve(assignment,principal) {
    const role=roles.get(assignment?.assigneeAgentId);
    if(!role || role.id!==principal?.role || role.status!=='idle' ||
       assignment.companyId!==company || !['todo','in_progress'].includes(assignment.status) ||
       assignment.dependencyReady===false || assignment.unresolvedBlockerCount>0 ||
       assignment.activeRun || assignment.displayStatus==='monitoring') return null;
    return role;
  }
  const company=roster.companyId;
  return Object.freeze({size:roles.size,chain,resolve});
}
module.exports={createRoleDirectory};

async function check(env) {
 const {apiClient,readRoster}=require('./hostinger-paperclip-job.cjs');
 const roster=readRoster(env.DANINI_AGENT_ROSTER_FILE);
 const api=apiClient(env,globalThis.fetch);
 const rows=await api('/api/companies/'+roster.companyId+'/agents');
 const live=Array.isArray(rows)?rows:rows?.agents;
 if(!Array.isArray(live))throw Error();
 const directory=createRoleDirectory(roster,live);
 return {verified:directory.size,idle:live.filter(a=>a.status==='idle').length,
   paused:live.filter(a=>a.status==='paused').length};
}
if(require.main===module) {
 check(process.env).then(report=>console.log(JSON.stringify(report))).catch(err=>{
  console.error(JSON.stringify({verified:false,error:err.safeCode||'check_failed'}));
  process.exitCode=1;
 });
}
