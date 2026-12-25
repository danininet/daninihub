import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {createSandboxOrderStore} from '../../core/autocheck-sandbox-orders.mjs';
import {autoCheckSandboxRoute,STAGING_ORIGIN} from '../../src/academy/autocheck-sandbox-route.mjs';

const owner='a1111111-2222-4333-8444-555555555555',other='b1111111-2222-4333-8444-555555555555',id='c1111111-2222-4333-8444-555555555555';
const config={mode:'sandbox',enabled:true,production:false,fixtureOnly:true,taxApproved:true,taxMode:'none',account:'acct_fixture',priceId:'price_fixture',signingSecret:'whsec_fixture'};
const actor={authenticated:true,userId:owner};
const token='a'.repeat(64),secret='synthetic-internal-fixture-secret-'.repeat(3),hash=createHmac('sha256',secret).update('session:'+token).digest('hex');
const env={ACADEMY_AUTH_ENABLED:'true',ACADEMY_AUTH_SECRET:secret,SITE_ORIGIN:STAGING_ORIGIN,DANINI_TURNSTILE_SITEKEY:'fixture',DANINI_TURNSTILE_SECRET:'fixture',BREVO_API_KEY:'fixture',DANINI_BREVO_SENDER:'fixture',ACADEMY_INVITE_ONLY:'true',MAIL_TEST_RECIPIENT:'fixture@example.invalid',DANINI_DB:{prepare(){return {bind(h){return {first:async()=>h===hash?{user_id:owner}:null}}}}}};
const rows=[{id,language:'sr',state:'paid',created_at:1766664000000}];
const expected=[{id,language:'sr',status:'paid',createdAt:1766664000000}];
test('recover recent orders scoped to signed-in owner and exact product, without report or Stripe identifiers',async()=>{
 let calls=0;
 const pool={execute:async(sql,args)=>{calls++;assert.match(sql,/SELECT id,language,state,created_at FROM academy_autocheck_sandbox_orders WHERE owner_user_id=\? AND sku=\? AND account_id=\? AND price_id=\? AND amount_cents=\? AND currency=\? ORDER BY created_at DESC,id DESC LIMIT 20/);assert.deepEqual(args,[owner,'AUTO-CHECK','acct_fixture','price_fixture',2900,'eur']);return [rows];}};
 const store=createSandboxOrderStore(pool,config);
 await assert.rejects(async()=>store.listRecent(null),{code:'verified_identity_required'});
 assert.deepEqual(await store.listRecent(actor),expected);assert.equal(calls,1);
});
test('recover from a new browser only with the existing authenticated account and no provider calls',async()=>{
 let calls=0;const store={listRecent:async(a)=>{calls++;assert.equal(a.userId,owner);return expected;}};
 const client=new Proxy({},{get(){assert.fail('provider called for order recovery');}});
 const call=(origin,t,query='')=>autoCheckSandboxRoute(new Request(origin+'/api/academy/autocheck/orders'+query,{headers:t?{cookie:'danini_academy_session='+t}:{}}),env,{store,client,config});
 assert.equal((await call(STAGING_ORIGIN,null)).status,401);
 assert.equal((await call('https://daninihub.com',token)).status,404);
 assert.equal((await call(STAGING_ORIGIN,token,'?ownerId='+other)).status,400);
 const res=await call(STAGING_ORIGIN,token);assert.equal(res.status,200);assert.equal(res.headers.get('cache-control'),'private, no-store');assert.deepEqual(await res.json(),{orders:expected});assert.equal(calls,1);
});
test('browser recovery accepts only bounded valid order references, language, status and dates',async()=>{
 const {recentOrders}=await import('../../src/lib/autocheck-sandbox-client.mjs');
 assert.deepEqual(recentOrders({orders:expected}),expected);
 assert.throws(()=>recentOrders({orders:[{...expected[0],id:'javascript:alert(1)'}]}),/invalid_orders/);
 assert.throws(()=>recentOrders({orders:[{...expected[0],report:'private'}]}),/invalid_orders/);
 assert.throws(()=>recentOrders({orders:Array(21).fill(expected[0])}),/invalid_orders/);
 assert.throws(()=>recentOrders({orders:[expected[0],expected[0]]}),/invalid_orders/);
});
