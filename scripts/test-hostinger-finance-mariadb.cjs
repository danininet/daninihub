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
async function main(){
 if(process.env.CI!=='true'||process.env.DANINI_FINANCE_CI!=='true'||!/^\d{1,5}$/.test(process.env.DANINI_FINANCE_CI_PORT||''))throw Error('isolated_ci_required');
 const pool=mysql.createPool({host:'127.0.0.1',port:Number(process.env.DANINI_FINANCE_CI_PORT),user:'danini_ci',password:'isolated-ci-only',database:'danini_finance_ci',connectionLimit:8,connectTimeout:5000});
 try{
  const [identity]=await pool.query('SELECT DATABASE() AS db');
  assert.equal(identity[0].db,'danini_finance_ci');
  const {createSandboxSchemaInitializer}=require('../hostinger-academy.cjs');
  const schema=createSandboxSchemaInitializer(pool);
  await Promise.all([schema.ledger(),schema.ledger()]);
  assert.equal(await sandboxLedger(pool,{enabled:true}).balance({authenticated:true,userId:randomUUID()}),0);
  const [orderTables]=await pool.query("SHOW TABLES LIKE 'danini_sandbox_credit_orders'");
  assert.equal(orderTables.length,0,'Balance-only initialization must not create order tables');
  await schema.checkout();await initializeAIQuota(pool);await initializeBudgetAlerts(pool);
  console.log('PASS fresh MariaDB balance-only mode without checkout initialization');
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
  // Exercise the new RFQ checkout adapter using real transactions and a fake provider.
  const {createRfqSandboxCommerce}=require('../hostinger-rfq-sandbox-commerce.cjs');
  const buyer={authenticated:true,userId:randomUUID()},other={authenticated:true,userId:randomUUID()};
  const rfqEnv={...env,HOSTINGER_RFQ_COMMERCE_TEST_ENABLED:'true',HOSTINGER_RFQ_SANDBOX_AMOUNT_CENTS:'100'};
  let rfqRemote,providerCalls=0;
  const rfq=createRfqSandboxCommerce({pool,env:rfqEnv,transport:async(path,options)=>{
   providerCalls++;
   if(path==='/v2/checkout/orders'&&options?.method==='POST'){
    assert.equal(options.body.purchase_units[0].amount.value,'1.00');
    rfqRemote={id:'CI-RFQ-ORDER',intent:'CAPTURE',status:'PAYER_ACTION_REQUIRED',purchase_units:structuredClone(options.body.purchase_units),links:[{rel:'approve',href:'https://www.sandbox.paypal.com/checkoutnow?token=CI-RFQ-ORDER'}]};
   }else if(path==='/v2/checkout/orders/CI-RFQ-ORDER/capture'&&options?.method==='POST'){
    rfqRemote.status='COMPLETED';
    rfqRemote.purchase_units[0].payments={captures:[{id:'CI-RFQ-CAPTURE',status:'COMPLETED',amount:{currency_code:'EUR',value:'1.00'}}]};
   }else assert.equal(path,'/v2/checkout/orders/CI-RFQ-ORDER');
   return structuredClone(rfqRemote);
  }});
  const checkout=await rfq.createOrder(buyer);
  assert.equal(await rfq.balance(buyer),0);
  const before=providerCalls;
  await assert.rejects(rfq.capture(other,checkout.reference),/order_not_found/);
  assert.equal(providerCalls,before);
  await assert.rejects(rfq.capture(buyer,checkout.reference),/order_not_approved/);
  assert.equal(await rfq.balance(buyer),0);
  rfqRemote.status='APPROVED';
  assert.equal((await rfq.capture(buyer,checkout.reference)).applied,true);
  const repeats=await Promise.all(Array.from({length:4},()=>rfq.capture(buyer,checkout.reference)));
  assert.ok(repeats.every(x=>x.verified&&!x.applied));
  assert.equal(await rfq.balance(buyer),10);
  assert.equal(await rfq.balance(other),0);
  await l.reserve(buyer,'ci-rfq-debit',1);
  assert.equal(await rfq.balance(buyer),9);
  rfqRemote.purchase_units[0].payments.captures[0].status='REFUNDED';
  assert.equal((await rfq.reconcileRefund(buyer,checkout.reference)).applied,true);
  assert.equal((await rfq.reconcileRefund(buyer,checkout.reference)).applied,false);
  assert.equal(await rfq.balance(buyer),0);
  await assert.rejects(l.reserve(buyer,'ci-rfq-after-refund',1),/review_required/);
  console.log('PASS RFQ adapter real MariaDB checkout lifecycle, isolation, replay, debit and refund; mocked PayPal');

 }finally{await pool.end();}
}
main().catch(e=>{console.error(e.stack||e.message);process.exitCode=1;});
