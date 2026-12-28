import {test} from 'node:test';import assert from 'node:assert/strict';
import originModule from '../../hostinger-test-origin.cjs';import commerce from '../../hostinger-commerce-qa.cjs';import academy from '../../hostinger-academy.cjs';
import {isAutoCheckStage} from '../../src/lib/autocheck-sandbox-client.mjs';import {sandboxOrigin} from '../../src/academy/autocheck-sandbox-route.mjs';
const {testOrigin,LEGACY}=originModule;const target='https://fixture-new-test-17.hostingersite.com';const env={DANINI_HOSTINGER_TEST_ORIGIN:target,DANINI_NATIVE_TEST_PILOT:'true'};
test('new private stage uses exact configured origin; production and fake hosts rejected',()=>{assert.equal(testOrigin({}),LEGACY);assert.equal(testOrigin(env),target);for(const patch of [{DANINI_NATIVE_TEST_PILOT:'false'},{HOSTINGER_PUBLIC_DOMAIN_ENABLED:'true'},{HOSTINGER_COMMERCE_LIVE_ENABLED:'true'},{HOSTINGER_B2B_PUBLIC_ENABLED:'true'},{DANINI_HOSTINGER_TEST_ORIGIN:target+'.evil.invalid'}])assert.equal(testOrigin({...env,...patch}),null);const ctx=academy.academyContext(env,new URL(target).hostname);assert.equal(ctx.origin,target);assert.equal(ctx.production,false);assert.equal(academy.academyContext(env,new URL(LEGACY).hostname),null);assert.equal(academy.academyContext(env,'daninihub.com'),null);const c=commerce.sandboxHostPolicy(env,ctx,LEGACY);assert.deepEqual(c,{sandboxOrigin:target,isolatedTest:true});assert.equal(sandboxOrigin({...c,mode:'sandbox',production:false}),target);assert.equal(sandboxOrigin({...c,mode:'live',production:true}),null);assert.equal(isAutoCheckStage(target,target),true);assert.equal(isAutoCheckStage('https://evil.invalid',target),false);assert.equal(isAutoCheckStage(target,'https://evil.invalid'),false);});

test('all additional digital packs only accept explicit isolated runtime and exact approved TEST amounts',async()=>{
 const {stageStarterPackConfig}=await import('../../hostinger-starter-pack-stage.cjs');
 const {sandboxProductPolicy}=await import('../../core/academy-starter-pack.mjs');
 const origin='https://sizable-firebrick-fish-32.hostingersite.com';
 for(const [sku,key,amount] of [['AUTO-KIT-SR','HOSTINGER_AUTO_KIT_SR',990],['AUTO-KIT-DE','HOSTINGER_AUTO_KIT_DE',1990],['DPL-SR','HOSTINGER_DPL_SR',2900]]){
  const env={DANINI_HOSTINGER_TEST_ORIGIN:origin,DANINI_NATIVE_TEST_PILOT:'true'};
  for(const [suffix,val] of Object.entries({SANDBOX_ENABLED:'true',SANDBOX_APPROVED:'true',SANDBOX_TAX_APPROVED:'true',SANDBOX_TAX_MODE:'none',STRIPE_TEST_KEY:'sk_test_example',STRIPE_ACCOUNT:'acct_example',STRIPE_TEST_PRICE:'price_example',STRIPE_WEBHOOK_SECRET:'whsec_example',TEST_AMOUNT_CENTS:String(amount),PRIVATE_ZIP:'/var/lib/danini/private.zip'}))env[key+'_'+suffix]=val;
  const ctx={production:false,origin};
  const found=stageStarterPackConfig(env,ctx,sku);assert.equal(found.config.sku,sku);assert.deepEqual(sandboxProductPolicy(found.config),{sku,amount});
  assert.equal(stageStarterPackConfig({...env,DANINI_NATIVE_TEST_PILOT:'false'},ctx,sku),null);
  assert.equal(stageStarterPackConfig(env,{...ctx,origin:'https://other.hostingersite.com'},sku),null);
  assert.equal(stageStarterPackConfig({...env,[key+'_STRIPE_TEST_KEY']:'sk_live_example'},ctx,sku),null);
  assert.throws(()=>sandboxProductPolicy({...found.config,amount:1}),{code:'sandbox_required'});
  assert.throws(()=>sandboxProductPolicy({...found.config,isolatedTest:false}),{code:'sandbox_required'});
 }
});
