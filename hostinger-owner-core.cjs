'use strict';
// Existing durable deterministic Core, reachable only through the verified owner.
// The owner delegates a fixed permitted function to a preserved role ID; this
// records a Core execution, NOT an invocation of the corresponding Paperclip agent.
const {createHash}=require('node:crypto');
const {createImportOSStore}=require('./importos-store.js');
const ROOT='https://daninihub.com',ROUTE='/portal/core/execute';
const roles=Object.freeze({
 'sales.demand.qualify':Object.freeze({role:'2b14bc19-65e0-415b-bf0a-f49e51bea90d',permission:'core:demand:qualify'}),
 'business.tender.assess':Object.freeze({role:'de0c2d59-56bb-4fc5-bce1-3775037cea6e',permission:'core:tender:assess'}),
 'autodanini.case.prepare':Object.freeze({role:'ef982ee2-43db-47cc-8deb-c46a196b3652',permission:'core:autodanini:prepare'}),
 'operations.staging.configuration':Object.freeze({role:'181a29b6-2bc2-48e0-97c3-4f9f6005f41f',permission:'core:staging:read'})
});
const ident=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,95}$/.test(v);
function validEnvelope(v){
 return v&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).length===4&&
 ['task_id','correlation_id','task_type','input'].every(k=>Object.hasOwn(v,k))&&
 ident(v.task_id)&&ident(v.correlation_id)&&Object.hasOwn(roles,v.task_type);
}
function createOwnerCoreDispatch({env=process.env,authorize=(req,e)=>require('./hostinger-gmail-core.cjs').authorizeOwner(req,e),connect=async options=>require('mysql2/promise').createPool(options),stagingConfigured=()=>false,runnerFactory=async (pool,options)=>(await import('./core/danini-core-tasks.mjs')).createDurableCoreTaskRunner(pool,options)}={}){
 let runtime;
 async function runner(){
  if(!runtime)runtime=(async()=>{
   const {connectionOptions}=createImportOSStore({env});
   if(!connectionOptions)throw Error('database_required');
   const pool=await connect({...connectionOptions,connectionLimit:2,queueLimit:8,connectTimeout:5000});
   try{return await runnerFactory(pool,{stagingEnabled:env.DANINI_STAGING_HEALTH==='true',stagingConfigured:stagingConfigured()===true});}catch(e){await pool.end?.().catch(()=>{});throw e;}
  })().catch(e=>{runtime=undefined;throw e;});
  return runtime;
 }
 return async(req,res)=>{
  res.set({'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer'});
  if(req.method!=='POST'||req.originalUrl!==ROUTE||req.hostname!=='daninihub.com'||env.HOSTINGER_PUBLIC_DOMAIN_ENABLED!=='true'||env.HOSTINGER_OWNER_FINANCE_ENABLED!=='true')return res.status(404).json({error:'not_found'});
  const jwt=req.get('cf-access-jwt-assertion'),origin=req.get('origin');
  if(typeof jwt!=='string'||!jwt||jwt.length>16000||origin!==ROOT)return res.status(401).json({error:'unauthorized'});
  let owner;
  try{owner=await authorize(new Request(ROOT+ROUTE,{method:'POST',headers:{'cf-access-jwt-assertion':jwt,origin}}),{...env,SITE_ORIGIN:ROOT});}
  catch(e){return res.status(e?.status===401||e?.status===403?401:503).json({error:e?.status===401||e?.status===403?'unauthorized':'core_authorization_unavailable'});}
  if(typeof owner!=='string'||!owner||owner.toLowerCase()!==env.DIRECTOR_EMAIL?.toLowerCase())return res.status(401).json({error:'unauthorized'});
  const task=req.body;if(!validEnvelope(task))return res.status(400).json({error:'invalid_task'});
  const role=roles[task.task_type];
  const principal={subject:'owner:'+createHash('sha256').update(owner.toLowerCase()).digest('hex').slice(0,48),role:role.role,permissions:[role.permission]};
  try{
   const execute=await runner(),outcome=await execute(task,principal);
   if(!outcome||!['success','duplicate','busy','cooldown','retry_exhausted','error','blocked','denied','rejected','review'].includes(outcome.status))return res.status(503).json({error:'core_result_unavailable'});
   const status=outcome.status==='error'?503:['busy','cooldown','retry_exhausted'].includes(outcome.status)?409:['denied','rejected'].includes(outcome.status)?400:200;
   return res.status(status).json({execution:'hostinger_core',delegatedRoleId:role.role,...outcome});
  }catch{return res.status(503).json({error:'core_runtime_unavailable'});}
 };
}
module.exports={createOwnerCoreDispatch,coreRoleGrants:roles};
