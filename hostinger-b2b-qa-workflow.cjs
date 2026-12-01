'use strict';

// The staging workflow executes on Hostinger. Its only durable state is the
// isolated MySQL case and outbox; MySQL advisory locks serialize draft writes.
const ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const CASE='SELECT status,decision_id,delivery_status FROM cases WHERE id=?';
const PENDING="SELECT id,status,decision_id FROM cases WHERE expires_at>? AND (status='received' OR (status='approved' AND delivery_status='not_sent')) ORDER BY created_at,id LIMIT 25";
const EXPIRE="UPDATE cases SET status='review_expired' WHERE status IN ('awaiting_approval','revision_requested') AND review_deadline<=? ORDER BY review_deadline LIMIT 100";
const PRODUCTION_SQL=new Set([
 EXPIRE,
 PENDING,
 "INSERT OR IGNORE INTO mail_outbox(id,case_id,state,created_at) VALUES (?,?,'authorization_hold',?)"
]);
const COMPLETE=new Set(['approved','rejected','review_expired']);

function createQaLock(pool,production=false){
 return async (id,work)=>{
  const connection=await pool.getConnection();
  const key=(production?'danini:b2b:prod:':'danini:b2b:qa:')+id;
  let acquired=false;
  let reusable=false;
  try{
   const [rows]=await connection.execute('SELECT GET_LOCK(?,0) AS acquired',[key]);
   acquired=Number(rows[0]?.acquired)===1;
   if(!acquired)throw Error('b2b_qa_lock_unavailable');
   return await work();
  }finally{
   if(acquired){
    try{
     const [rows]=await connection.execute('SELECT RELEASE_LOCK(?) AS released',[key]);
     reusable=Number(rows[0]?.released)===1;
    }catch{}
   }
   if(reusable)connection.release();else connection.destroy();
  }
 };
}

function createQaWorkflow(context,withLock,loadCore){
 const read=id=>context.DANINI_DB.prepare(CASE).bind(id).first();
 function instance(id){
  if(typeof id!=='string'||!ID.test(id))throw Error('b2b_workflow_id_not_allowed');
  return {
   id,
   async status(){
    const row=await read(id);
    if(!row||['received','storing','storage_failed'].includes(row.status))return {status:'unknown'};
    return {status:COMPLETE.has(row.status)?'complete':'waiting'};
   },
   async sendEvent(event){
    const decisionId=event?.payload?.decisionId;
    if(event?.type!=='director-decision'||typeof decisionId!=='string'||!ID.test(decisionId))throw Error('b2b_workflow_event_not_allowed');
    await withLock(id,async()=>{
     const row=await read(id);
     if(row?.decision_id!==decisionId||!COMPLETE.has(row.status))throw Error('b2b_decision_unconfirmed');
     if(row.status==='approved'&&row.delivery_status==='not_sent')await (context.B2B_ATOMIC||direct)(()=>loadCore().releaseReport(context,id));
    });
   }
  };
 }
 return {
  async get(id){return instance(id);},
  async create({id,params}){
   const binding=instance(id);
   if(params?.caseId!==id)throw Error('b2b_workflow_payload_not_allowed');
   await withLock(id,async()=>{
    const row=await read(id);
    if(!row||['storing','storage_failed'].includes(row.status))throw Error('b2b_case_unavailable');
    if(row.status==='received'){
     const core=loadCore();
     await core.recordReceipt(context,id);
     await (context.B2B_ATOMIC||direct)(()=>core.prepareDraft(context,id));
    }
   });
   return binding;
  }
 };
}
const direct=work=>work();

async function recoverProduction(context){
 if(context.SITE_ORIGIN!=='https://daninihub.com'||context.B2B_DELIVERY_HOLD!=='true')throw Error('b2b_recovery_scope');
 const now=Math.floor(Date.now()/1000);
 const expiry=await context.DANINI_DB.prepare(EXPIRE).bind(now).run();
 const {results}=await context.DANINI_DB.prepare(PENDING).bind(now).all();
 let failed=0;
 for(const row of results){
  try{
   if(row.status==='received')await context.INTAKE_WORKFLOW.create({id:row.id,params:{caseId:row.id}});
   else await (await context.INTAKE_WORKFLOW.get(row.id)).sendEvent({type:'director-decision',payload:{decisionId:row.decision_id}});
  }catch{failed++;}
 }
 return {expired:expiry.meta.changes,checked:results.length,failed};
}
module.exports={createQaLock,createQaWorkflow,recoverProduction,PRODUCTION_SQL};
