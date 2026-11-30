'use strict';

// The staging workflow executes on Hostinger. Its only durable state is the
// isolated MySQL case and outbox; MySQL advisory locks serialize draft writes.
const ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const CASE='SELECT status,decision_id,delivery_status FROM cases WHERE id=?';
const COMPLETE=new Set(['approved','rejected','review_expired']);

function createQaLock(pool){
 return async (id,work)=>{
  const connection=await pool.getConnection();
  const key='danini:b2b:qa:'+id;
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
     if(row.status==='approved'&&row.delivery_status!=='qa_suppressed')await loadCore().releaseReport(context,id);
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
     await core.prepareDraft(context,id);
    }
   });
   return binding;
  }
 };
}
module.exports={createQaLock,createQaWorkflow};
