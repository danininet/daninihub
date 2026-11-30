'use strict';

// Private one-shot check for the existing Hostinger Node environment.
// The browser gate stays off. Only isolated QA tables receive synthetic data.
const assert=require('node:assert/strict');
const {createHash,createHmac,randomUUID}=require('node:crypto');
const {createQaContext,createQaServices}=require('../hostinger-b2b-runtime.cjs');

async function main(){
 assert.notEqual(process.env.HOSTINGER_B2B_STAGING_NO_SEND_VERIFIED,'true','verification gate must be off');
 const services=createQaServices(process.env);
 if(!services)throw Error('mysql_not_configured');
 try{
  const core=require('../hostinger-b2b-core.cjs');
  const context=createQaContext(process.env,services,()=>core);
  if(!context)throw Error('qa_context_not_configured');
  const origin=context.SITE_ORIGIN;
  const url=new URL(origin);
  const marker='hostinger-b2b-qa-'+randomUUID();
  let turnstileChecks=0;
  globalThis.fetch=async target=>{
   assert.equal(target,'https://challenges.cloudflare.com/turnstile/v0/siteverify');
   turnstileChecks++;
   return Response.json({success:true,hostname:url.hostname,action:'b2b-intake'});
  };
  const call=(path,options)=>core.handleRequest(new Request(origin+path,options),context);
  const payload=JSON.stringify({
   name:'DANINI QA',company:'DANINI QA',email:context.MAIL_TEST_RECIPIENT,
   country:'DE',vertical:'business',language:'de',
   message:'Synthetische QA-Anfrage zur Organisation von Kundenanfragen und Angebotsentwürfen.',
   consent:true,turnstileToken:'hostinger-private-qa-only'
  });
  const send=()=>call('/api/intake',{method:'POST',body:payload,headers:{
   origin,'content-type':'application/json','idempotency-key':marker
  }});
  const first=await send();
  assert.equal(first.status,202);
  const {caseId,accessToken}=await first.json();
  const repeat=await send();
  assert.equal(repeat.status,202);
  assert.equal((await repeat.json()).caseId,caseId);

  function director(path,body){
   const method=body?'POST':'GET';
   const time=String(Math.floor(Date.now()/1000));
   const nonce=randomUUID();
   const digest=createHash('sha256').update(body||'').digest('hex');
   const signature=createHmac('sha256',context.DIRECTOR_HMAC_SECRET).update([method,path,time,nonce,digest].join('\n')).digest('hex');
   return call(path,{method,body,headers:{origin,'content-type':'application/json',
    'x-danini-timestamp':time,'x-danini-nonce':nonce,'x-danini-signature':signature}});
  }
  const detailPath='/portal/case/'+caseId;
  const review=await director(detailPath);
  assert.equal(review.status,200);
  const waiting=await review.json();
  assert.equal(waiting.case.status,'awaiting_approval');
  assert.equal(waiting.draft.generatedBy,'rules');
  const approved=await director('/portal/approve/'+caseId,JSON.stringify({decision:'approve',draftHash:waiting.case.draft_hash}));
  assert.equal(approved.status,200);
  assert.deepEqual(await approved.json(),{recorded:true,eventDelivered:true});
  const checked=await call('/api/case/'+caseId,{headers:{authorization:'Bearer '+accessToken}});
  assert.equal(checked.status,200);
  assert.equal((await checked.json()).status,'approved');
  const final=await director(detailPath);
  assert.equal(final.status,200);
  const detail=await final.json();
  assert.equal(detail.case.delivery_status,'qa_suppressed');
  assert.equal(detail.messages.length,3);
  assert.ok(detail.messages.every(message=>message.state==='qa_suppressed'));
  assert.equal(turnstileChecks,2);
  console.log(JSON.stringify({event:'hostinger_b2b_qa',status:'success',caseId,duplicateSameCase:true,
   sqlScope:'danini_b2b_qa_',draft:'rules',delivery:'qa_suppressed',suppressed:3,externalSends:0,
   turnstile:'mocked',publicVerificationGate:false}));
 }finally{
  await services.close();
 }
}
if(require.main===module)main().catch(error=>{
 console.error(JSON.stringify({event:'hostinger_b2b_qa',status:'error',code:error.code||'qa_check_failed'}));
 process.exitCode=1;
});
