import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createSandboxOrderStore} from '../../core/autocheck-sandbox-orders.mjs';
import {prepareAutoCheckMock,makeAutoCheckFixtureQuestions} from '../../core/autocheck-sandbox.mjs';
const actor={authenticated:true,userId:'11111111-2222-4333-8444-555555555555'},id='22222222-2222-4333-8444-555555555555';
const config={mode:'sandbox',enabled:true,production:false,account:'acct_fixture',priceId:'price_fixture',signingSecret:'whsec_fixture',aiCandidateApproved:true};
function fixture(state='pending'){
 const input={language:'sr',listing:'PRIVATE LISTING',sourceUrl:'https://www.mobile.de/',priceCents:900000,travelCents:10000,budgetCents:1000000,answers:{documents:null,seller:'PRIVATE PERSON',condition:'unknown',costs:null}};
 const report=prepareAutoCheckMock(actor,input,makeAutoCheckFixtureQuestions(input)).report;
 const row={id,owner_user_id:actor.userId,account_id:config.account,price_id:config.priceId,sku:'AUTO-CHECK',amount_cents:2900,currency:'eur',state,language:'sr',checkout_started_at:null,delivery_count:1,report_json:JSON.stringify(report)};
 let candidate;let tail=Promise.resolve();let calls=0;
 const pool={async getConnection(){let release;const prior=tail;tail=new Promise(r=>release=r);await prior;return {async beginTransaction(){},async commit(){},async rollback(){},release,async execute(sql,args){
  if(sql.startsWith('SELECT * FROM academy_autocheck_sandbox_orders'))return [[args[0]===id&&(!args[1]||args[1]===actor.userId)?row:null].filter(Boolean)];
  if(sql.startsWith('SELECT * FROM academy_autocheck_sandbox_candidates'))return [[candidate].filter(Boolean)];
  if(sql.startsWith('INSERT INTO academy_autocheck_sandbox_candidates')){assert.equal(candidate,undefined);candidate={state:'reserved',result_json:null};return [{affectedRows:1}];}
  if(sql.startsWith('UPDATE academy_autocheck_sandbox_candidates')){candidate={state:args[0],result_json:args[1]};return [{affectedRows:1}];}
  assert.fail('Unexpected SQL '+sql);
 }}}};
 const output={mode:'AI_CANDIDATE',language:'sr',questions:[{field:'documents',text:'Koja dokumenta postoje?'}],model:'test/model:free',usage:{cost:0,promptTokens:10,completionTokens:5}};
 const store=()=>createSandboxOrderStore(pool,config,{candidateProvider:{async suggest(facts){calls++;assert.deepEqual(facts,{language:'sr',fields:{documents:'unknown',seller:'customer_claim',condition:'unknown',costs:'unknown'},budgetOver:false});return output;}}});
 return {row,pool,store,output,calls:()=>calls,candidate:()=>candidate};
}
test('requires paid authenticated owner before reserving; provider once, persisted candidate',async()=>{const f=fixture();let s=f.store();await assert.rejects(async()=>s.generateCandidate(actor,id),{code:'entitlement_required'});assert.equal(f.calls(),0);f.row.state='paid';await Promise.all([s.generateCandidate(actor,id),s.generateCandidate(actor,id)]);assert.equal(f.calls(),1);s=f.store();assert.deepEqual(await s.readCandidate(actor,id),f.output);await assert.rejects(s.readCandidate({...actor,userId:id},id),{code:'not_found'});f.row.state='revoked';await assert.rejects(s.readCandidate(actor,id),{code:'entitlement_required'});});
test('refund committed while model is running prevents storing result',async()=>{const f=fixture('paid');const s=createSandboxOrderStore(f.pool,config,{candidateProvider:{async suggest(){f.row.state='revoked';return f.output;}}});await assert.rejects(async()=>s.generateCandidate(actor,id),{code:'entitlement_required'});assert.equal(f.candidate().result_json,null);});
