import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,createHmac} from 'node:crypto';
import Stripe from 'stripe';
import {createSandboxOrderStore} from '../../core/autocheck-sandbox-orders.mjs';
import {starterPackSandboxRoute,STAGING_ORIGIN} from '../../src/academy/starter-pack-sandbox-route.mjs';
import {STARTER_PACK_SHA} from '../../core/academy-starter-pack.mjs';
const a='a1111111-2222-4333-8444-555555555555',b='b1111111-2222-4333-8444-555555555555';
const secret='fixture-secret-'.repeat(6)
const tokenA='a'.repeat(64),tokenB='b'.repeat(64),P='/api/academy/starter-pack/';
const env={ACADEMY_AUTH_ENABLED:'true',ACADEMY_AUTH_SECRET:secret,SITE_ORIGIN:STAGING_ORIGIN,DANINI_TURNSTILE_SITEKEY:'fixture',DANINI_TURNSTILE_SECRET:'fixture',BREVO_API_KEY:'fixture',DANINI_BREVO_SENDER:'fixture',ACADEMY_INVITE_ONLY:'true',MAIL_TEST_RECIPIENT:'fixture@example.invalid',DANINI_DB:{prepare(sql){assert.match(sql,/SELECT user_id FROM academy_sessions/);return {bind(h){return {async first(){for(const [token,user_id] of [[tokenA,a],[tokenB,b]])if(createHmac('sha256',secret).update('session:'+token).digest('hex')===h)return {user_id};return null;}}}}}}};
const config={mode:'sandbox',production:false,enabled:true,sku:'ACADEMY-STARTER',amount:1234,taxApproved:true,taxMode:'none',account:'acct_fixture_danini',priceId:'price_fixture_starter',signingSecret:'whsec_fixture_only',privateZipPath:process.env.DANINI_QA_STARTER_ZIP};
// SQL protocol double. No claim of InnoDB isolation or an actual external purchase.
function fakePool(){
 const rows=new Map(),events=new Map();const pool={
 async execute(sql,x){
  if(sql.startsWith('INSERT INTO academy_autocheck_sandbox_orders')){const [id,owner_user_id,draft_id,report_hash,language,sku,account_id,price_id,amount_cents,currency,state,report_json,created_at,updated_at]=x;if(![...rows.values()].some(r=>r.owner_user_id===owner_user_id&&r.draft_id===draft_id))rows.set(id,{id,owner_user_id,draft_id,report_hash,language,sku,account_id,price_id,amount_cents,currency,state,report_json,created_at,updated_at,checkout_started_at:null,session_id:null,intent_id:null,charge_id:null,delivery_count:0});return [{}]}
  if(sql.startsWith('SELECT id,language,state,created_at FROM academy_autocheck_sandbox_orders WHERE owner_user_id='))return [[...rows.values()].filter(r=>r.owner_user_id===x[0]&&r.sku===x[1]&&r.account_id===x[2]&&r.price_id===x[3]&&r.amount_cents===x[4]&&r.currency===x[5]).sort((a,b)=>b.created_at-a.created_at).slice(0,20).map(({id,language,state,created_at})=>({id,language,state,created_at}))];
  if(sql.startsWith('SELECT * FROM academy_autocheck_sandbox_orders WHERE owner_user_id=? AND draft_id=?'))return [[...rows.values()].filter(r=>r.owner_user_id===x[0]&&r.draft_id===x[1]).map(r=>({...r}))];
  if(sql.startsWith('SELECT * FROM academy_autocheck_sandbox_orders WHERE id=?'))return [[...rows.values()].filter(r=>r.id===x[0]&&(x.length<2||r.owner_user_id===x[1])).map(r=>({...r}))];
  if(sql.startsWith('UPDATE academy_autocheck_sandbox_orders SET checkout_started_at=')){rows.get(x[2]).checkout_started_at=x[0];return [{}]}
  if(sql.startsWith('UPDATE academy_autocheck_sandbox_orders SET session_id=')){rows.get(x[2]).session_id=x[0];return [{}]}
  if(sql.startsWith('SELECT order_id,event_type,fingerprint FROM academy_autocheck_sandbox_events'))return [events.has(x[0])?[events.get(x[0])]:[]];
  if(sql.startsWith('INSERT INTO academy_autocheck_sandbox_events')){events.set(x[0],{order_id:x[1],event_type:x[2],fingerprint:x[3]});return [{}]}
  if(sql.startsWith('UPDATE academy_autocheck_sandbox_orders SET state=?,intent_id=')){Object.assign(rows.get(x[4]),{state:x[0],intent_id:x[1],charge_id:x[2],delivery_count:1});return [{}]}
  if(sql.startsWith('SELECT id FROM academy_autocheck_sandbox_orders WHERE charge_id='))return [[...rows.values()].filter(r=>r.charge_id===x[0]&&r.sku===x[1]).map(r=>({id:r.id}))];
  if(sql.startsWith('UPDATE academy_autocheck_sandbox_orders SET state=?,updated_at=')){rows.get(x[2]).state=x[0];return [{}]}
  throw Error('unhandled '+sql);
 },async getConnection(){return {...pool,async beginTransaction(){},async commit(){},async rollback(){},release(){}}}
 };return pool;
}
function provider(){
 const sdk=new Stripe('sk_test_fixture_only'),sessions=new Map();let creates=0;
 const client={webhooks:sdk.webhooks,accounts:{retrieveCurrent:async()=>({id:config.account})},prices:{retrieve:async()=>({id:config.priceId,livemode:false,active:true,type:'one_time',currency:'eur',unit_amount:config.amount,tax_behavior:'unspecified',metadata:{danini_sku:config.sku,environment:'sandbox'}})},checkout:{sessions:{create:async(p,o)=>{creates++;assert.equal(o.idempotencyKey,'starter-pack-sandbox:'+p.metadata.order_id);assert.match(p.success_url,/\/akademija\/starter-pack\//);assert.equal(p.line_items[0].price,config.priceId);const id='cs_test_'+p.metadata.order_id,pi='pi_'+id,ch='ch_'+id;
 const s={id,livemode:false,mode:'payment',status:'open',payment_status:'unpaid',currency:'eur',amount_total:config.amount,automatic_tax:{enabled:false},total_details:{amount_tax:0},metadata:p.metadata,url:'https://checkout.stripe.com/c/pay/'+id,payment_intent:{id:pi,livemode:false,status:'requires_payment_method',amount_received:0,currency:'eur',latest_charge:{id:ch,object:'charge',livemode:false,paid:false,refunded:false,amount_refunded:0,payment_intent:pi,amount:config.amount,currency:'eur'}},line_items:{has_more:false,data:[{quantity:1,price:{id:config.priceId,livemode:false,currency:'eur',unit_amount:config.amount,type:'one_time'}}]}};
 sessions.set(id,s);return structuredClone(s)},retrieve:async id=>structuredClone(sessions.get(id))}},charges:{retrieve:async id=>structuredClone([...sessions.values()].find(s=>s.payment_intent.latest_charge.id===id)?.payment_intent.latest_charge)}};
 return {client,get creates(){return creates},pay(id){const s=sessions.get(id);s.status='complete';s.payment_status='paid';s.payment_intent.status='succeeded';s.payment_intent.amount_received=config.amount;s.payment_intent.latest_charge.paid=true;return {id:'evt_'+id,type:'checkout.session.completed',livemode:false,data:{object:{id,object:'checkout.session',metadata:s.metadata,payment_intent:s.payment_intent.id}}}},
 refund(id){const s=sessions.get(id);s.payment_intent.latest_charge.refunded=true;s.payment_intent.latest_charge.amount_refunded=config.amount;return {id:'evt_refund_'+id,type:'charge.refunded',livemode:false,data:{object:s.payment_intent.latest_charge}}},
 signed(e){const raw=JSON.stringify(e);return {raw,signature:sdk.webhooks.generateTestHeaderString({payload:raw,secret:config.signingSecret})}}};
}
function request(p,{method='GET',token=tokenA,origin=STAGING_ORIGIN,host=STAGING_ORIGIN,body,raw,signature}={}){const headers={};if(token)headers.cookie='danini_academy_session='+token;if(origin)headers.origin=origin;if(method==='POST')headers['content-type']='application/json';if(signature)headers['stripe-signature']=signature;return new Request(host+P+p,{method,headers,...(body===undefined&&raw===undefined?{}:{body:raw??JSON.stringify(body)})});}
test('stage route owner-private actual ZIP, no client amount, fake provider signed pay/refund + replay, same package in both locales',{skip:!config.privateZipPath},async()=>{
 const p=provider(),store=createSandboxOrderStore(fakePool(),config),route=(r,c=config)=>starterPackSandboxRoute(r,env,{store,client:p.client,config:c}),post=(path,body,token)=>route(request(path,{method:'POST',body,token}));
 assert.equal((await route(request('config',{host:'https://daninihub.com'}))).status,404);
 assert.equal((await post('orders',{language:'sr'},null)).status,401);
 assert.equal((await post('orders',{language:'sr',amount:1})).status,400);
 const one=await post('orders',{language:'sr'});assert.equal(one.status,201);const {order}=await one.json();
 assert.equal(order.sku,'ACADEMY-STARTER');
 const again=await post('orders',{language:'de'});assert.equal((await again.json()).order.id,order.id);
 const base='orders/'+order.id;
 assert.equal((await route(request(base+'/download'))).status,403);
 assert.equal((await route(request(base,{token:tokenB}))).status,404);
 const c=await post(base+'/checkout',{});assert.equal(c.status,200);const {sessionId}=await c.json();
 const second=await post(base+'/checkout',{});assert.equal((await second.json()).sessionId,sessionId);assert.equal(p.creates,1);
 const e=p.pay(sessionId),signed=p.signed(e),hook=v=>route(request('webhook',{method:'POST',token:null,origin:null,...v}));
 assert.equal((await hook({...signed,signature:'wrong'})).status,400);
 assert.equal((await route(request(base+'/download'))).status,403);
 assert.equal((await hook(signed)).status,200);assert.equal((await hook(signed)).status,200);
 assert.equal((await route(request(base+'/download',{token:tokenB}))).status,404);
 // A new browser has no return query yet can recover the paid order.
 const list=await route(request('orders'));assert.equal(list.status,200);assert.match(list.headers.get('cache-control'),/no-store/);
 assert.deepEqual((await list.json()).orders.map(({id,status})=>({id,status})),[{id:order.id,status:'paid'}]);
 assert.deepEqual((await (await route(request('orders',{token:tokenB}))).json()).orders,[]);
 assert.equal((await route(request('orders',{token:null}))).status,401);
 assert.equal((await route(request('orders?owner='+b))).status,400);
 assert.equal(p.creates,1);
 const zip=await route(request(base+'/download'));assert.equal(zip.status,200);assert.equal(zip.headers.get('content-type'),'application/zip');assert.match(zip.headers.get('cache-control'),/no-store/);
 assert.equal(createHash('sha256').update(Buffer.from(await zip.arrayBuffer())).digest('hex'),STARTER_PACK_SHA);
 assert.equal((await hook(p.signed(p.refund(sessionId)))).status,200);
 assert.equal((await route(request(base+'/download'))).status,403);
 assert.equal((await (await route(request('orders'))).json()).orders[0].status,'revoked');
 assert.equal((await hook(p.signed({...e,id:'evt_late'}))).status,200);
 assert.equal((await route(request(base+'/download'))).status,403);
});
