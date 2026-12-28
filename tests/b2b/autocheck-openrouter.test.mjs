import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as core from '../../core/autocheck-sandbox.mjs';
import provider from '../../hostinger-ai-provider.cjs';

const actor={authenticated:true,userId:'11111111-1111-4111-8111-111111111111'};
const input=(language,answers,priceCents=900000)=>({language,listing:'Fiktiver Golf 2018 / test',sourceUrl:'https://www.mobile.de/',priceCents,travelCents:20000,budgetCents:1000000,answers});
const facts={language:'sr',fields:{documents:'unknown',seller:'customer_claim',condition:'customer_claim',costs:'unknown'},budgetOver:false};
const reply={model:'google/gemma-4-31b-it:free',usage:{cost:0,prompt_tokens:123,completion_tokens:50},choices:[{finish_reason:'stop',message:{content:JSON.stringify({language:'sr',questions:[{field:'documents',text:'Koja dokumenta postoje?'},{field:'costs',text:'Koji troškovi još nisu potvrđeni?'}]})}}]};
const token='fixture_not_real_key';
test('fixture questions follow different missing fields and budget, not generic docs every time',()=>{
 const a=input('sr',{documents:null,seller:'Vlasnik',condition:'nema oštećenja',costs:'poznato'});
 const b=input('de',{documents:'Brief vorhanden',seller:null,condition:'nicht bekannt',costs:null},1100000);
 const x=core.prepareAutoCheckMock(actor,a,core.makeAutoCheckFixtureQuestions(a));
 const y=core.prepareAutoCheckMock(actor,b,core.makeAutoCheckFixtureQuestions(b));
 assert.equal(x.report.questions[0].field,'documents');
 assert.equal(y.report.questions[0].field,'costs');
 assert.equal(y.report.documentation.find(v=>v.field==='condition').status,'unknown');
 assert.equal(x.report.documentation.find(v=>v.field==='condition').status,'customer_claim');
 assert.notDeepEqual(x.report.questions.map(q=>q.field),y.report.questions.map(q=>q.field));
 assert.equal(x.report.mode,'MOCK');assert.ok(y.report.costs.budgetRemainderCents<0);
});
test('AI facts are strictly bounded, omit listing, URL, raw answers, identity and amounts',()=>{
 const sensitive=input('sr',{documents:null,seller:'PRIVATE PERSON',condition:'nema oštećenja',costs:null});
 assert.deepEqual(core.autoCheckQuestionFacts(sensitive),facts);
});
test('OpenRouter only free, bounded, privacy constrained: reserves before a single request; keeps output non-deliverable',async()=>{
 const order=[];
 const ai=provider.createOpenRouterAutoCheck({token,approved:true,reserve:async()=>{order.push('reserve');return true;},fetcher:async(url,opt)=>{
  order.push('fetch');assert.equal(url,'https://openrouter.ai/api/v1/chat/completions');assert.equal(opt.redirect,'error');
  const body=JSON.parse(opt.body);assert.equal(body.model,'openrouter/free');assert.deepEqual(body.provider.max_price,{prompt:0,completion:0});assert.equal(body.provider.data_collection,'deny');assert.equal(body.provider.zdr,true);assert.equal(body.provider.allow_fallbacks,false);assert.equal(body.max_tokens,350);assert.equal(body.stream,false);
  assert.deepEqual(JSON.parse(body.messages[1].content),facts);
  assert.equal(body.plugins,undefined);return Response.json(reply);
 }});
 const result=await ai.suggest(facts);assert.deepEqual(order,['reserve','fetch']);assert.equal(result.mode,'AI_CANDIDATE');assert.equal(result.model,reply.model);assert.equal(result.usage.cost,0);assert.equal(result.questions.length,2);
 assert.throws(()=>core.prepareAutoCheckMock(actor,input('sr',{documents:null,seller:'x',condition:'x',costs:null}),result));
});
test('missing approval, malformed facts, invalid locale, raw payload and exhausted quota stop before network',async()=>{
 const fetcher=()=>assert.fail('network forbidden');
 assert.throws(()=>provider.createOpenRouterAutoCheck({token,approved:false,reserve:async()=>true,fetcher}));
 const ai=provider.createOpenRouterAutoCheck({token,approved:true,reserve:async()=>false,fetcher});
 for(const bad of [{...facts,listing:'private'}, {...facts,language:'en'}, {...facts,fields:{...facts.fields,condition:'unknown or private'}}])await assert.rejects(ai.suggest(bad));
 await assert.rejects(ai.suggest(facts),/budget/);
});
test('paid/unknown cost, malicious model, wrong language, duplicate or unapproved questions, truncation are rejected; no retry',async()=>{
 for(const bad of [
 {...reply,usage:{...reply.usage,cost:0.01}},{...reply,usage:{prompt_tokens:123}},{...reply,model:'paid/model'},{...reply,model:'malformed:free'},{...reply,usage:{...reply.usage,prompt_tokens:4097}},{...reply,usage:{...reply.usage,prompt_tokens:0}},{...reply,usage:{...reply.usage,completion_tokens:0}},
 {...reply,choices:[{finish_reason:'length',message:reply.choices[0].message}]},
 ...[{language:'de',questions:[{field:'documents',text:'Frage?'}]},
 {language:'sr',questions:[{field:'documents',text:'Prvo?'},{field:'documents',text:'Drugo?'}]},
 {language:'sr',questions:[{field:'identity',text:'PII?'}]}].map(d=>({...reply,choices:[{finish_reason:'stop',message:{content:JSON.stringify(d)}}]}))
 ]){let called=0;const ai=provider.createOpenRouterAutoCheck({token,approved:true,reserve:async()=>true,fetcher:async()=>{called++;return Response.json(bad);}});await assert.rejects(ai.suggest(facts));assert.equal(called,1);}
});
test('OpenRouter quota refuses missing approval and requires verified account-scoped identity',async()=>{
 const pool={getConnection:async()=>assert.fail('DB forbidden')};
 assert.throws(()=>provider.createOpenRouterAutoCheckQuota(pool,{approved:false,identity:'account:'+'a'.repeat(48),limit:8}));
 assert.throws(()=>provider.createOpenRouterAutoCheckQuota(pool,{approved:true,identity:'visitor:'+'a'.repeat(32),limit:8}));
 assert.throws(()=>provider.createOpenRouterAutoCheckQuota(pool,{approved:true,identity:'account:'+'a'.repeat(48),limit:9}));
});
test('OpenRouter quota uses existing shared free request bucket and rolls back denied request',async()=>{
 let used=0,rollbacks=0,commits=0;
 const pool={getConnection:async()=>({async beginTransaction(){},async rollback(){rollbacks++},async commit(){commits++},release(){},async execute(sql,args){
 if(sql.startsWith('INSERT IGNORE'))return [{affectedRows:1}];
 assert.match(sql,/used=used\+1/);
 if(args[0].startsWith('individual:'))return [{affectedRows:1}];
 assert.match(args[0],/^free:requests:day:/);if(used>=args[1])return [{affectedRows:0}];used++;return [{affectedRows:1}];
 }})};
 const reserve=provider.createOpenRouterAutoCheckQuota(pool,{approved:true,identity:'account:'+'a'.repeat(48),limit:1});
 assert.equal(await reserve(),true);assert.equal(await reserve(),false);assert.equal(commits,1);assert.equal(rollbacks,1);
});
test('authenticated staging create persists distinct fixture questions without invoking any model or Stripe',async()=>{
 const {createHmac}=await import('node:crypto');
 const {autoCheckSandboxRoute,STAGING_ORIGIN}=await import('../../src/academy/autocheck-sandbox-route.mjs');
 const secret='qa-secret-'.repeat(8),cookie='a'.repeat(64),hash=createHmac('sha256',secret).update('session:'+cookie).digest('hex');
 const env={ACADEMY_AUTH_ENABLED:'true',ACADEMY_AUTH_SECRET:secret,SITE_ORIGIN:STAGING_ORIGIN,DANINI_TURNSTILE_SITEKEY:'fixture',DANINI_TURNSTILE_SECRET:'fixture',BREVO_API_KEY:'fixture',DANINI_BREVO_SENDER:'fixture',ACADEMY_INVITE_ONLY:'true',MAIL_TEST_RECIPIENT:'fixture@example.invalid',DANINI_DB:{prepare(sql){assert.match(sql,/SELECT user_id FROM academy_sessions/);return {bind(h){return {first:async()=>h===hash?{user_id:actor.userId}:null}}}}}};
 const config={mode:'sandbox',production:false,enabled:true,fixtureOnly:true,taxApproved:true,taxMode:'none'};
 const records=[],store={async create(a,p){assert.equal(a.userId,actor.userId);records.push(p);return {id:p.id,status:'pending'}}};
 const client=new Proxy({},{get(){assert.fail('provider invoked during fixture creation')}});
 for(const [language,answers,price] of [['sr',{documents:null,seller:'Vlasnik',condition:'nema oštećenja',costs:'poznato'},900000],['de',{documents:'Brief vorhanden',seller:null,condition:'nicht bekannt',costs:null},1100000]]){
  const r=await autoCheckSandboxRoute(new Request(STAGING_ORIGIN+'/api/academy/autocheck/orders',{method:'POST',headers:{origin:STAGING_ORIGIN,cookie:'danini_academy_session='+cookie,'content-type':'application/json'},body:JSON.stringify({draftId:'11111111-2222-4333-8444-555555555555',input:input(language,answers,price)})}),env,{store,client,config});
  assert.equal(r.status,201);assert.equal((await r.json()).order.report,undefined);
 }
 assert.equal(records.length,2);assert.equal(records[0].report.questions[0].field,'documents');assert.equal(records[1].report.questions[0].field,'costs');assert.equal(records[0].report.mode,'MOCK');assert.equal(records[1].report.mode,'MOCK');
});

test('all nine existing buying categories produce distinct purchase preparation, known costs and actionable next steps',()=>{
 const ids=['cars','trucks','trailers','tankers','construction','agriculture','industrial','parts','tyres'];
 for(const lang of ['sr','de']){
  const questions=new Set();
  for(const sector of ids){
   const parts=['parts','tyres'].includes(sector)?{equipment:'MAN TGX',specification:'OEM 100 / 315-70 R22.5',quantity:2,condition:'any',destination:'SR'}:null;
   const data={...input(lang,{documents:null,seller:'unverified',condition:null,costs:null}),sector,parts};
   const draft=core.prepareAutoCheckMock(actor,data,core.makeAutoCheckFixtureQuestions(data));
   assert.equal(draft.report.category.id,sector);
   assert.equal(draft.report.purchasePlan.state,'evidence_hold');
   assert.equal(draft.report.purchasePlan.openCount,3);
   assert.equal(draft.report.purchasePlan.knownSubtotalCents,920000);
   assert.equal(draft.report.purchasePlan.tasks.length,4);
   assert.equal(draft.report.purchasePlan.categoryQuestion,draft.report.sellerQuestions[0]);
   assert.equal(draft.report.mode,'MOCK');
   assert.equal(draft.report.parts?.specification,parts?.specification);
   questions.add(draft.report.sellerQuestions[0]);
  }
  assert.equal(questions.size,9);
 }
});
test('budget and verification state are honest, parts input validated; AI gets only category enum not raw data',async()=>{
 const data={...input('sr',{documents:'claim',seller:'claim',condition:'claim',costs:'claim'},1100000),sector:'parts',parts:{equipment:'PRIVATE VEHICLE',specification:'PRIVATE PART',quantity:2,condition:'new',destination:'SR'}};
 const draft=core.prepareAutoCheckMock(actor,data,core.makeAutoCheckFixtureQuestions(data));assert.equal(draft.report.purchasePlan.state,'budget_hold');
 const actual=core.autoCheckQuestionFacts(data);assert.equal(actual.sector,'parts');assert.ok(!JSON.stringify(actual).includes('PRIVATE'));
 await provider.createOpenRouterAutoCheck({token,approved:true,reserve:async()=>true,fetcher:async(url,opt)=>{assert.deepEqual(JSON.parse(JSON.parse(opt.body).messages[1].content),actual);return Response.json(reply)}}).suggest(actual);
 for(const bad of [{...data,parts:null},{...data,parts:{...data.parts,quantity:0}},{...data,sector:'unknown'}])assert.throws(()=>core.prepareAutoCheckMock(actor,bad,core.makeAutoCheckFixtureQuestions(bad)));
});
