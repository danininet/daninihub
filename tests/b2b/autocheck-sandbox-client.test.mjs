import {test} from 'node:test';
import assert from 'node:assert/strict';
import {isAutoCheckStage,isCommerceTestPage,buildAutoCheckDraft,orderReference,checkoutDestination,orderState} from '../../src/lib/autocheck-sandbox-client.mjs';
const stage='https://gleaming-orangered-crow-58.hostingersite.com';
const id='b1111111-2222-4333-8444-555555555555';
const session='cs_test_fixture_checkoutABC123';
test('stage origin must exactly match, public never enters sandbox client',()=>{assert.equal(isAutoCheckStage(stage),true);for(const v of ['https://daninihub.com','https://autodanini.de',stage+'.evil.invalid','http://gleaming-orangered-crow-58.hostingersite.com'])assert.equal(isAutoCheckStage(v),false);});
test('draft sends only existing typed input contract and exact decimal cents',()=>{const d=buildAutoCheckDraft({listing:'Fiktivni Golf 2017',sourceUrl:'https://www.mobile.de/',price:'8900.09',travel:'200.10',budget:'10000',documents:' ',seller:'Neprovereno',condition:'',costs:''},'sr',id);assert.deepEqual(d,{draftId:id,input:{language:'sr',listing:'Fiktivni Golf 2017',sourceUrl:'https://www.mobile.de/',priceCents:890009,travelCents:20010,budgetCents:1000000,answers:{documents:null,seller:'Neprovereno',condition:null,costs:null}}});for(const price of ['1.001','-1','1e2','0','NaN'])assert.throws(()=>buildAutoCheckDraft({listing:'Fiktivni Golf 2017',sourceUrl:'',price,travel:'0',budget:'10000'},'sr',id));});
test('browser return query is only an order reference, not payment evidence',()=>{assert.equal(orderReference('?autocheck_order='+id+'&checkout=returned'),id);assert.equal(orderReference('?autocheck_order=https://evil.invalid&checkout=returned'),null);assert.equal(orderState({id,status:'pending',amount:2900,currency:'eur'}).download,false);assert.equal(orderState({id,status:'paid',amount:2900,currency:'eur'}).download,true);assert.equal(orderState({id,status:'revoked',amount:2900,currency:'eur'}).download,false);});
test('browser accepts only exact hosted Stripe test session URL',()=>{for(const p of ['c','g'])assert.equal(checkoutDestination({sessionId:session,url:'https://checkout.stripe.com/'+p+'/pay/'+session+'#fixture'}),'https://checkout.stripe.com/'+p+'/pay/'+session+'#fixture');for(const url of ['https://checkout.stripe.com/g/pay/cs_test_other','https://checkout.stripe.com/g/pay/'+session+'/extra','https://evil.invalid/g/pay/'+session,'https://checkout.stripe.com/g/pay/cs_live_other'])assert.throws(()=>checkoutDestination({sessionId:session,url}));});
test('browser supports same safe opaque hyphenated Stripe test ID',()=>{const sessionId='cs_test_fixture_uuid-with-dashes';assert.equal(checkoutDestination({sessionId,url:'https://checkout.stripe.com/c/pay/'+sessionId}),'https://checkout.stripe.com/c/pay/'+sessionId);});
test('paid approved test order automatically generates private candidate exactly through existing owner API',async()=>{
 const {resolvePaidCandidate}=await import('../../src/lib/autocheck-sandbox-client.mjs');
 const calls=[],send=async(p,b)=>{calls.push([p,b]);return {state:'complete'}};
 const order={id,status:'paid',amount:2900,currency:'eur'};
 assert.deepEqual(await resolvePaidCandidate({candidateGenerationEnabled:true},order,send),{state:'complete',path:'/api/academy/autocheck/orders/'+id+'/candidate-pdf'});
 assert.deepEqual(calls,[['orders/'+id+'/generate-candidate',{}]]);
 for(const [cfg,status] of [[{},'paid'],[{candidateGenerationEnabled:true},'pending'],[{candidateGenerationEnabled:true},'revoked']])assert.equal((await resolvePaidCandidate(cfg,{...order,status},send)).state,'disabled');
 assert.equal(calls.length,1);
});
test('failed or reserved generation never exposes candidate or substitutes the fixture',async()=>{
 const {resolvePaidCandidate}=await import('../../src/lib/autocheck-sandbox-client.mjs');
 const config={candidateGenerationEnabled:true},order={id,status:'paid',amount:2900,currency:'eur'};
 for(const v of ['reserved','failed'])assert.deepEqual(await resolvePaidCandidate(config,order,async()=>({state:v})),{state:v,path:null});
 await assert.rejects(resolvePaidCandidate(config,order,async()=>({state:'live'})),/invalid_candidate/);
});

test('paid purchase preparation includes validated category and part specification, never silently converts to car',()=>{
 const values={listing:'Fiktivni delovi za vozilo',sourceUrl:'',price:'900',travel:'20',budget:'1000',sector:'parts',partEquipment:'MAN TGX',partSpecification:'OEM 1234',partQuantity:'2',partCondition:'new',partDestination:'SR'};
 const d=buildAutoCheckDraft(values,'sr',id);assert.deepEqual(d.input.parts,{equipment:'MAN TGX',specification:'OEM 1234',quantity:2,condition:'new',destination:'SR'});assert.equal(d.input.sector,'parts');
 assert.throws(()=>buildAutoCheckDraft({...values,partQuantity:'0'},'sr',id));assert.throws(()=>buildAutoCheckDraft({...values,sector:'invalid'},'sr',id));assert.equal(buildAutoCheckDraft({...values,sector:'industrial'},'de',id).input.parts,null);
});

test('public URLs only probe sandbox on explicit owner QA URL; forged returns and other origins never mount',()=>{
 const publicOrigin='https://daninihub.com';
 assert.equal(isCommerceTestPage(publicOrigin,''),false);
 assert.equal(isCommerceTestPage(publicOrigin,'?autocheck_order=aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa&checkout=returned'),false);
 assert.equal(isCommerceTestPage(publicOrigin,'?danini_qa=1'),true);
 assert.equal(isCommerceTestPage('https://autodanini.de','?danini_qa=1'),false);
 assert.equal(isCommerceTestPage('https://www.daninihub.com','?danini_qa=1'),false);
});
