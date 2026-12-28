'use strict';
// Deliberately restricted to a disposable local CI service. No live credentials,
// provider calls, external mail or production schema changes.
const assert=require('node:assert/strict');
const mysql=require('mysql2/promise');
const {randomUUID}=require('node:crypto');
const {initializeSandboxLedger,sandboxLedger,createSandboxCreditAI}=require('../hostinger-sandbox-credit-ledger.cjs');
const {initializeSandboxCreditOrders,sandboxCreditOrders}=require('../hostinger-sandbox-credit-orders.cjs');
const {initializeAIQuota,TEXT}=require('../hostinger-ai-provider.cjs');
const {initializeBudgetAlerts}=require('../hostinger-budget-alerts.cjs');
const {observeBudget}=require('../hostinger-budget-observer.cjs');
const {dispatchBudgetAlerts}=require('../hostinger-budget-mail.cjs');
const {readFinance}=require('../hostinger-owner-finance.cjs');
const {runNativeJob}=require('../hostinger-native-job.cjs');
async function main(){
 if(process.env.CI!=='true'||process.env.DANINI_FINANCE_CI!=='true'||!/^\d{1,5}$/.test(process.env.DANINI_FINANCE_CI_PORT||''))throw Error('isolated_ci_required');
 const pool=mysql.createPool({host:'127.0.0.1',port:Number(process.env.DANINI_FINANCE_CI_PORT),user:'danini_ci',password:'isolated-ci-only',database:'danini_finance_ci',connectionLimit:8,connectTimeout:5000});
 try{
  const [identity]=await pool.query('SELECT DATABASE() AS db');
  assert.equal(identity[0].db,'danini_finance_ci');
  await initializeSandboxLedger(pool);await initializeSandboxCreditOrders(pool);await initializeAIQuota(pool);await initializeBudgetAlerts(pool);
  const a={authenticated:true,userId:randomUUID()},b={authenticated:true,userId:randomUUID()};
  const l=sandboxLedger(pool,{enabled:true});
  await l.grantFixture(a,'fixture-concurrency',5);
  const spent=await Promise.allSettled(Array.from({length:8},(_,i)=>l.reserve(a,'parallel-'+i,1)));
  console.log('Concurrent debit results:',JSON.stringify(spent.map(x=>x.status==='fulfilled'?'applied':{code:x.reason.code??null,message:x.reason.message})));
  assert.equal(spent.filter(x=>x.status==='fulfilled').length,5);
  assert.equal(spent.filter(x=>x.status==='rejected'&&x.reason.message==='insufficient_credits').length,3);
  assert.equal(await l.balance(a),0);
  console.log('PASS real MariaDB concurrent credit debit');
  const env={PAYPAL_ENV:'sandbox',HOSTINGER_CREDIT_PAYMENT_TEST_ENABLED:'true',HOSTINGER_SANDBOX_MERCHANT_ID:'CI-MERCHANT'};
  const order={reference_id:'CI-CREDIT-ORDER',user_id:b.userId,product_id:'fixture-only',paypal_order_id:'CI-PAYPAL-ORDER',amount_cents:100,units:5};
  const remote={id:order.paypal_order_id,intent:'CAPTURE',status:'COMPLETED',purchase_units:[{custom_id:order.reference_id,payee:{merchant_id:'CI-MERCHANT'},payments:{captures:[{id:'CI-CAPTURE',status:'COMPLETED',amount:{currency_code:'EUR',value:'1.00'}}]}}]};
  const api=sandboxCreditOrders(pool,env,{retrieve:async()=>structuredClone(remote)});
  await api.registerOrder(b,order);
  const grants=await Promise.all(Array.from({length:4},()=>api.reconcile(b,order.reference_id)));
  assert.equal(grants.filter(x=>x.applied).length,1);assert.equal(await l.balance(b),5);
  console.log('PASS real MariaDB verified fixture capture replay protection');
  const policy={daily:100,monthly:200,costs:{[TEXT]:40}};let calls=0;
  const options={pool,enabled:true,actor:b,reference:'ci-ai',units:1,financial:policy,token:'fixture',fetcher:async()=>{calls++;return Response.json({success:true,result:{response:'fixture'}})}};
  const input={messages:[{role:'system',content:'fixture'},{role:'user',content:'fixture'}],max_tokens:50};
  const duplicate=await Promise.allSettled(Array.from({length:4},()=>createSandboxCreditAI(options).run(TEXT,input)));
  assert.equal(duplicate.filter(x=>x.status==='fulfilled').length,1);assert.equal(calls,1);
  await createSandboxCreditAI({...options,reference:'ci-ai2'}).run(TEXT,input);
  await assert.rejects(createSandboxCreditAI({...options,reference:'ci-ai3'}).run(TEXT,input),/exhausted/);
  assert.equal(await l.balance(b),3);assert.equal(calls,2);
  console.log('PASS real MariaDB atomic budget and credit reservation with mocked AI');
  remote.purchase_units[0].payments.captures[0].status='REFUNDED';
  const refunds=await Promise.all(Array.from({length:4},()=>api.reconcileRefund(b,order.reference_id)));
  assert.equal(refunds.filter(x=>x.applied).length,1);assert.equal(await l.balance(b),0);
  await l.grantFixture(b,'later-fixture',2);
  await assert.rejects(l.reserve(b,'blocked',1),/review_required/);
  console.log('PASS real MariaDB full refund and spending hold');
  const config={HOSTINGER_AI_FINANCIAL_GUARD:'true',HOSTINGER_AI_DAILY_MICRO_EUR:'100',HOSTINGER_AI_MONTHLY_MICRO_EUR:'200',HOSTINGER_BUDGET_MAIL_ENABLED:'true',HOSTINGER_BUDGET_MAIL_APPROVED:'true',HOSTINGER_BUDGET_JOB_ENABLED:'true',HOSTINGER_BUDGET_JOB_MODE:'production',HOSTINGER_PUBLIC_DOMAIN_ENABLED:'true',HOSTINGER_BUDGET_MAIL_RECIPIENT:'owner@example.test',DIRECTOR_EMAIL:'owner@example.test',DANINI_BREVO_SENDER:'kontakt@daninihub.com',BREVO_API_KEY:'fixture'};
  await Promise.all([observeBudget(pool,config),observeBudget(pool,config)]);
  let mails=0;const fetcher=async()=>{mails++;return Response.json({messageId:'fixture'})};
  await Promise.all([dispatchBudgetAlerts(pool,config,{fetcher}),dispatchBudgetAlerts(pool,config,{fetcher})]);
  assert.equal(mails,1);
  const finance=await readFinance(pool,config);
  assert.equal(finance.daily.reservedMicroEur,80);assert.equal(finance.daily.state,'warning_80');assert.equal(finance.sandbox.refunded,1);assert.equal(finance.sandbox.held,1);assert.equal(finance.alerts.items[0].state,'accepted');
  console.log('PASS real MariaDB deduplicated alert and finance readback; mocked Brevo');
  // Reuse the same isolated MariaDB service, not another runtime or scheduler.
  const noMail={...config,HOSTINGER_BUDGET_MAIL_ENABLED:'false',HOSTINGER_BUDGET_MAIL_APPROVED:'false'};
  let begin,release;const entered=new Promise(r=>begin=r),finish=new Promise(r=>release=r);
  const firstNative=runNativeJob(pool,'budget-observer',async(db,now)=>{begin();await finish;await observeBudget(db,noMail,now);return dispatchBudgetAlerts(db,noMail,{now,fetcher:()=>assert.fail('external send forbidden')});});
  await entered;
  try{const overlapping=await runNativeJob(pool,'budget-observer',()=>assert.fail('duplicate job executed'));assert.equal(overlapping.status,'busy');}finally{release();}
  const nativeDone=await firstNative;assert.equal(nativeDone.status,'success');assert.equal(nativeDone.result.attempted,0);
  assert.equal((await runNativeJob(pool,'budget-observer',()=>assert.fail('cooldown job executed'))).status,'cooldown');
  // Simulate process loss with real MySQL connection termination and a durable running row.
  const crashed=await pool.getConnection();
  const lockSql="SELECT GET_LOCK(CONCAT('danini:job:',LEFT(SHA2(CONCAT(DATABASE(),':',?),256),48)),0) AS acquired";
  assert.equal(Number((await crashed.execute(lockSql,['budget-observer']))[0][0].acquired),1);
  await crashed.execute("UPDATE danini_native_job_runs SET status='running',started_at=UNIX_TIMESTAMP()-301,finished_at=NULL WHERE job_name=? AND idempotency_key=?",['budget-observer',nativeDone.idempotency_key]);
  crashed.destroy();
  let recovered;
  for(let tries=0;tries<20;tries++){recovered=await runNativeJob(pool,'budget-observer',async(db,now)=>{await observeBudget(db,noMail,now);return dispatchBudgetAlerts(db,noMail,{now,fetcher:()=>assert.fail('external send forbidden')});});if(recovered.status!=='busy')break;await new Promise(r=>setTimeout(r,25));}
  assert.equal(recovered.status,'success');assert.equal(recovered.recovered,true);assert.equal(recovered.attempt,2);assert.equal(recovered.idempotency_key,nativeDone.idempotency_key);
  const {createDurableCoreTaskRunner}=await import('../core/danini-core-tasks.mjs');
  const durable=createDurableCoreTaskRunner(pool);const dt={task_id:'ci-native-core-'+randomUUID(),correlation_id:'ci-native-correlation',task_type:'business.tender.assess',input:{answers:Array(5).fill('yes')}};const dp={subject:'ci-existing-principal',role:'ci-existing-role',permissions:['core:tender:assess']};
  const coreResults=await Promise.all(Array.from({length:5},()=>durable(dt,dp)));assert.equal(coreResults.filter(x=>x.status==='success').length,1);assert.equal(coreResults.find(x=>x.status==='success').result.usage.ai_calls,0);assert.equal((await durable(dt,dp)).status,'duplicate');
  assert.equal(durable(dt,{...dp,permissions:[]}).status,'denied');
  console.log('PASS real MariaDB native lease, concurrent exclusion, crash recovery, durable Core duplicate, zero external sends');

  const {pilot}=await import('./hostinger-native-test-pilot.mjs');
  const pilotId=randomUUID();const first=await pilot(pool,'danini_finance_ci',pilotId);assert.equal(first.successes,1);
  const repeat=await pilot(pool,'danini_finance_ci',pilotId);assert.equal(repeat.successes,0);assert.equal(repeat.readback,'duplicate');
  console.log('PASS private TEST pilot on MariaDB: persisted dedup after repeated CLI-equivalent invocation, zero AI/external sends');

  // Product-specific RFQ-10 fixture: actual persistent ledger, synthetic capture only.
  const c={authenticated:true,userId:randomUUID()};
  const orderId='CI-RFQ10-ORDER',ref='CI-RFQ10-REF';
  const rfqRemote={id:orderId,intent:'CAPTURE',status:'COMPLETED',purchase_units:[{custom_id:ref,payee:{merchant_id:'CI-MERCHANT'},payments:{captures:[{id:'CI-RFQ10-CAPTURE',status:'COMPLETED',amount:{currency_code:'EUR',value:'12.34'}}]}}]};
  const rfqApi=sandboxCreditOrders(pool,{...env,HOSTINGER_RFQ10_SANDBOX_AMOUNT_CENTS:'1234'},{retrieve:async()=>structuredClone(rfqRemote)});
  await rfqApi.registerRfqOrder(c,{reference_id:ref,paypal_order_id:orderId});
  const rfqGrants=await Promise.all(Array.from({length:4},()=>rfqApi.reconcile(c,ref)));
  assert.equal(rfqGrants.filter(x=>x.applied).length,1);assert.equal(await l.balance(c),10);
  const {runSandboxRfqProduct}=await import('../core/rfq-sandbox-product.mjs');
  const rfq={language:'sr',service:'CI CNC MP-042',quantity:'120',unit:'8.40',extra:'32',destination:'Dortmund',requestedDate:'22.01.2027'};
  const run=(actor,input=rfq)=>runSandboxRfqProduct({pool,actor,input,enabled:true});
  const results=await Promise.all(Array.from({length:4},()=>run(c)));
  assert.equal(results.filter(x=>!x.duplicate).length,1);assert.equal(await l.balance(c),9);
  assert.match(results[0].draft.text,/Dortmund/);assert.match(results[0].draft.total,/1\.040,00/);
  await assert.rejects(run(a),/insufficient_credits/);
  rfqRemote.purchase_units[0].payments.captures[0].status='REFUNDED';
  await rfqApi.reconcileRefund(c,ref);assert.equal(await l.balance(c),0);
  await assert.rejects(run(c),/review_required/);
  console.log('PASS real MariaDB RFQ-10 synthetic capture, exact 10 credits, parallel personalized draft, owner isolation, refund lock');

 }finally{await pool.end();}
}
main().catch(e=>{console.error(e.stack||e.message);process.exitCode=1;});
