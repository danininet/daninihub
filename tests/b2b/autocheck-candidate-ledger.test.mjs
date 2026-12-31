import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createSandboxOrderStore} from '../../core/autocheck-sandbox-orders.mjs';
import {prepareAutoCheckMock,makeAutoCheckFixtureQuestions} from '../../core/autocheck-sandbox.mjs';
const actor={authenticated:true,userId:'11111111-2222-4333-8444-555555555555'},id='22222222-2222-4333-8444-555555555555';
const config={mode:'sandbox',enabled:true,production:false,account:'acct_fixture',priceId:'price_fixture',signingSecret:'whsec_fixture',aiCandidateApproved:true};
function fixture(state='pending',language='sr'){
 const input={language,listing:'PRIVATE LISTING',sourceUrl:'https://www.mobile.de/',priceCents:900000,travelCents:10000,budgetCents:1000000,answers:{documents:null,seller:'PRIVATE PERSON',condition:'unknown',costs:null}};
 const report=prepareAutoCheckMock(actor,input,makeAutoCheckFixtureQuestions(input)).report;
 const row={id,owner_user_id:actor.userId,account_id:config.account,price_id:config.priceId,sku:'AUTO-CHECK',amount_cents:2900,currency:'eur',state,language,checkout_started_at:null,delivery_count:1,report_json:JSON.stringify(report)};
 let candidate;let tail=Promise.resolve();let calls=0;
 const pool={async getConnection(){let release;const prior=tail;tail=new Promise(r=>release=r);await prior;return {async beginTransaction(){},async commit(){},async rollback(){},release,async execute(sql,args){
  if(sql.startsWith('SELECT * FROM academy_autocheck_sandbox_orders'))return [[args[0]===id&&(!args[1]||args[1]===actor.userId)?row:null].filter(Boolean)];
  if(sql.startsWith('SELECT * FROM academy_autocheck_sandbox_candidates'))return [[candidate].filter(Boolean)];
  if(sql.startsWith('INSERT INTO academy_autocheck_sandbox_candidates')){assert.equal(candidate,undefined);candidate={state:'reserved',result_json:null};return [{affectedRows:1}];}
  if(sql.startsWith('UPDATE academy_autocheck_sandbox_candidates')){candidate={state:args[0],result_json:args[1]};return [{affectedRows:1}];}
  assert.fail('Unexpected SQL '+sql);
 }}}};
 const output={mode:'AI_CANDIDATE',language,questions:[{field:'documents',text:language==='de'?'Welche Unterlagen liegen vor?':'Koja dokumenta postoje?'}],model:'test/model:free',usage:{cost:0,promptTokens:10,completionTokens:5}};
 const store=()=>createSandboxOrderStore(pool,config,{candidateProvider:{async suggest(facts){calls++;assert.deepEqual(facts,{language,fields:{documents:'unknown',seller:'customer_claim',condition:'unknown',costs:'unknown'},budgetOver:false});return output;}}});
 return {row,pool,store,output,calls:()=>calls,candidate:()=>candidate};
}
test('requires paid authenticated owner before reserving; provider once, persisted candidate',async()=>{const f=fixture();let s=f.store();await assert.rejects(async()=>s.generateCandidate(actor,id),{code:'entitlement_required'});assert.equal(f.calls(),0);f.row.state='paid';await Promise.all([s.generateCandidate(actor,id),s.generateCandidate(actor,id)]);assert.equal(f.calls(),1);s=f.store();assert.deepEqual(await s.readCandidate(actor,id),f.output);await assert.rejects(s.readCandidate({...actor,userId:id},id),{code:'not_found'});f.row.state='revoked';await assert.rejects(s.readCandidate(actor,id),{code:'entitlement_required'});});
test('refund committed while model is running prevents storing result',async()=>{const f=fixture('paid');const s=createSandboxOrderStore(f.pool,config,{candidateProvider:{async suggest(){f.row.state='revoked';return f.output;}}});await assert.rejects(async()=>s.generateCandidate(actor,id),{code:'entitlement_required'});assert.equal(f.candidate().result_json,null);});

test('paid candidate review is explicit opt-in, private and separate from MOCK delivery; refund denies both result and PDF',async()=>{
 const f=fixture('paid');const s=f.store();await s.generateCandidate(actor,id);
 await assert.rejects(async()=>s.candidateReview(actor,id),{code:'ai_not_configured'});
 const rs=createSandboxOrderStore(f.pool,{...config,aiCandidateDeliveryApproved:true});
 const r=await rs.candidateReview(actor,id);assert.equal(r.mode,'AI_CANDIDATE');assert.equal(r.provenance.source,'provider_reported_not_verified');assert.equal(r.provenance.sandbox,true);assert.equal(r.report.mode,'MOCK');assert.deepEqual(r.candidate,f.output);
 const {readFileSync}=await import('node:fs');const {daniniBrandLogo}=await import('../../src/lib/danini-brand-logo.ts');const {execFileSync}=await import('node:child_process');
 const assets={regular:readFileSync('private/autocheck-assets/DejaVuSans.ttf'),bold:readFileSync('private/autocheck-assets/DejaVuSans-Bold.ttf'),logo:Buffer.from(daniniBrandLogo.split(',')[1],'base64')};
 const p=await rs.downloadCandidate(actor,id,assets);assert.match(p.disposition,/SR-AI-CANDIDATE-TEST\.pdf/);assert.match(p.cacheControl,/private.*no-store/);
 const txt=execFileSync('pdftotext',['-layout','-','-'],{input:p.body,encoding:'utf8'});assert.match(txt,/AI_CANDIDATE/);assert.match(txt,/test\/model:free/);assert.match(txt,/Koja dokumenta postoje/);assert.match(txt,/NIJE POTVRĐEN/);
 await assert.rejects(rs.downloadCandidate({...actor,userId:id},id,assets),{code:'not_found'});
 f.row.state='revoked';await assert.rejects(rs.candidateReview(actor,id),{code:'entitlement_required'});await assert.rejects(rs.downloadCandidate(actor,id,assets),{code:'entitlement_required'});
});
test('candidate review after paid but no completed candidate is not silently replaced by MOCK',async()=>{const f=fixture('paid');const s=createSandboxOrderStore(f.pool,{...config,aiCandidateDeliveryApproved:true});await assert.rejects(async()=>s.candidateReview(actor,id),{code:'candidate_unavailable'});});
test('German candidate via existing authenticated staged route returns private JSON/PDF, rejects absent review opt-in and foreign identity',async()=>{
 const {createHmac}=await import('node:crypto');const {readFileSync}=await import('node:fs');const {execFileSync}=await import('node:child_process');const {daniniBrandLogo}=await import('../../src/lib/danini-brand-logo.ts');
 const {autoCheckSandboxRoute,STAGING_ORIGIN}=await import('../../src/academy/autocheck-sandbox-route.mjs');
 const f=fixture('paid','de');await f.store().generateCandidate(actor,id);const reviewConfig={...config,aiCandidateDeliveryApproved:true,fixtureOnly:true,taxApproved:true,taxMode:'none'};
 const store=createSandboxOrderStore(f.pool,reviewConfig);const client=new Proxy({},{get(){assert.fail('provider invoked by private read')}});
 const secret='qa-secret-'.repeat(8),cookie='a'.repeat(64),other='b'.repeat(64),hash=createHmac('sha256',secret).update('session:'+cookie).digest('hex');
 const env={ACADEMY_AUTH_ENABLED:'true',ACADEMY_AUTH_SECRET:secret,SITE_ORIGIN:STAGING_ORIGIN,DANINI_TURNSTILE_SITEKEY:'fixture',DANINI_TURNSTILE_SECRET:'fixture',BREVO_API_KEY:'fixture',DANINI_BREVO_SENDER:'fixture',ACADEMY_INVITE_ONLY:'true',MAIL_TEST_RECIPIENT:'fixture@example.invalid',DANINI_DB:{prepare(){return {bind(h){return {first:async()=>({user_id:h===hash?actor.userId:id})}}}}}};
 const assets={regular:readFileSync('private/autocheck-assets/DejaVuSans.ttf'),bold:readFileSync('private/autocheck-assets/DejaVuSans-Bold.ttf'),logo:Buffer.from(daniniBrandLogo.split(',')[1],'base64')};
 const req=(action,t=cookie,c=reviewConfig,origin=STAGING_ORIGIN)=>autoCheckSandboxRoute(new Request(origin+'/api/academy/autocheck/orders/'+id+'/'+action,{headers:{cookie:'danini_academy_session='+t}}),env,{store,client,config:c,assets});
 let r=await req('candidate');assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'private, no-store');assert.equal((await r.json()).result.candidate.language,'de');
 r=await req('candidate-pdf');assert.equal(r.status,200);assert.match(r.headers.get('content-disposition'),/DE-AI-CANDIDATE-TEST\.pdf/);const txt=execFileSync('pdftotext',['-layout','-','-'],{input:Buffer.from(await r.arrayBuffer()),encoding:'utf8'});assert.match(txt,/Welche Unterlagen liegen vor/);assert.match(txt,/NICHT BESTÄTIGT/);assert.match(txt,/AI_CANDIDATE/);
 assert.equal((await req('candidate',other)).status,404);assert.equal((await req('candidate-pdf',cookie,{...reviewConfig,aiCandidateDeliveryApproved:false})).status,404);assert.equal((await req('candidate',cookie,reviewConfig,'https://daninihub.com')).status,404);
 f.row.state='revoked';assert.equal((await req('candidate')).status,403);assert.equal((await req('candidate-pdf')).status,403);
});
test('paid owner can request provider candidate through explicitly enabled private stage route; unpaid/foreign/gate denied',async()=>{
 const {createHmac}=await import('node:crypto');
 const {autoCheckSandboxRoute,STAGING_ORIGIN}=await import('../../src/academy/autocheck-sandbox-route.mjs');
 const f=fixture('pending','de'), secret='qa-secret-'.repeat(8),cookie='a'.repeat(64),other='b'.repeat(64),hash=createHmac('sha256',secret).update('session:'+cookie).digest('hex');
 const env={ACADEMY_AUTH_ENABLED:'true',ACADEMY_AUTH_SECRET:secret,SITE_ORIGIN:STAGING_ORIGIN,DANINI_TURNSTILE_SITEKEY:'fixture',DANINI_TURNSTILE_SECRET:'fixture',BREVO_API_KEY:'fixture',DANINI_BREVO_SENDER:'fixture',ACADEMY_INVITE_ONLY:'true',MAIL_TEST_RECIPIENT:'fixture@example.invalid',DANINI_DB:{prepare(){return {bind(h){return {first:async()=>({user_id:h===hash?actor.userId:id})}}}}}};
 const conf={...config,aiCandidateDeliveryApproved:true,aiCandidateGenerationApproved:true,fixtureOnly:true,taxApproved:true,taxMode:'none'};
 const req=(c=conf,t=cookie,body={})=>autoCheckSandboxRoute(new Request(STAGING_ORIGIN+'/api/academy/autocheck/orders/'+id+'/generate-candidate',{method:'POST',headers:{origin:STAGING_ORIGIN,'content-type':'application/json',cookie:'danini_academy_session='+t},body:JSON.stringify(body)}),env,{store:f.store(),client:{},config:c});
 assert.equal((await req({...conf,aiCandidateGenerationApproved:false})).status,404);
 assert.equal((await req()).status,403);assert.equal(f.calls(),0);
 f.row.state='paid';assert.equal((await req(conf,other)).status,404);assert.equal(f.calls(),0);
 assert.equal((await req(conf,cookie,{ownerId:id})).status,400);
 const first=await req();assert.equal(first.status,200);assert.equal((await first.json()).state,'complete');
 assert.equal((await req()).status,200);assert.equal(f.calls(),1);
});

test('provider candidate ledger independently rejects oversized token count and malformed free model',async()=>{
 for(const change of [{model:'malformed:free'},{usage:{cost:0,promptTokens:4097,completionTokens:5}},{usage:{cost:0,promptTokens:0,completionTokens:5}},{usage:{cost:0,promptTokens:10,completionTokens:0}}]){
  const f=fixture('paid');const s=createSandboxOrderStore(f.pool,config,{candidateProvider:{async suggest(){return {...f.output,...change};}}});
  await assert.rejects(s.generateCandidate(actor,id),{code:'invalid_model_result'});assert.equal(f.candidate().state,'failed');assert.equal(f.candidate().result_json,null);
 }
});
