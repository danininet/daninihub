import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,randomUUID} from 'node:crypto';
import {daniniBrandLogo} from '../../src/lib/danini-brand-logo.ts';
import {readFileSync} from 'node:fs';
import Stripe from 'stripe';
import {embeddedPool} from './qa-pool.mjs';
import academy from '../../hostinger-academy-db.cjs';
import {createSandboxOrderStore,initializeSandboxOrders} from '../../core/autocheck-sandbox-orders.mjs';
import {autoCheckSandboxRoute,STAGING_ORIGIN} from '../../src/academy/autocheck-sandbox-route.mjs';
const a='c1111111-2222-4333-8444-555555555555',b='d1111111-2222-4333-8444-555555555555',secret='fixture-secret-'.repeat(6),tokenA='c'.repeat(64),tokenB='d'.repeat(64);
const sdk=new Stripe('sk_test_fixture_only'),config={mode:'sandbox',production:false,enabled:true,fixtureOnly:true,taxApproved:true,taxMode:'none',account:'acct_fixture_danini',priceId:'price_fixture_auto',signingSecret:'whsec_fixture_only'};
let pool,db,store,env;
const assets={regular:readFileSync('private/autocheck-assets/DejaVuSans.ttf'),bold:readFileSync('private/autocheck-assets/DejaVuSans-Bold.ttf'),logo:Buffer.from(daniniBrandLogo.split(',')[1],'base64')};
const P='/api/academy/autocheck/';
const ss=new Map(),idempotency=new Map();let calls=0,creates=0,failCreate=false,badCheckout=false;
const client={
 webhooks:sdk.webhooks,accounts:{retrieveCurrent:async()=>({id:config.account})},
 prices:{retrieve:async()=>({id:config.priceId,livemode:false,active:true,type:'one_time',currency:'eur',unit_amount:2900,tax_behavior:'unspecified',metadata:{danini_sku:'AUTO-CHECK',environment:'sandbox'}})},
 checkout:{sessions:{
  create:async(params,opts)=>{calls++;assert.equal(params.line_items[0].price,config.priceId);assert.equal(params.line_items[0].quantity,1);assert.equal(params.automatic_tax.enabled,false);assert.match(opts.idempotencyKey,/^autocheck-sandbox:/);assert.equal(params.success_url.split('?')[0],STAGING_ORIGIN+'/'+(params.locale==='de'?'de':'sr')+'/akademija/builder/');assert.equal(params.metadata.sku,'AUTO-CHECK');if(failCreate)throw Error('fixture transient');if(idempotency.has(opts.idempotencyKey))return structuredClone(ss.get(idempotency.get(opts.idempotencyKey)));
   creates++;const id='cs_test_fixture_'+params.metadata.order_id,pi='pi_fixture_'+id,ch='ch_fixture_'+id,metadata=params.metadata;
   const s={id,livemode:false,mode:'payment',status:'open',payment_status:'unpaid',currency:'eur',amount_total:2900,automatic_tax:{enabled:false},total_details:{amount_tax:0},metadata,url:badCheckout?'https://evil.invalid/pay':'https://checkout.stripe.com/c/pay/'+id,payment_intent:{id:pi,livemode:false,status:'requires_payment_method',amount_received:0,currency:'eur',latest_charge:{id:ch,object:'charge',livemode:false,paid:false,refunded:false,amount_refunded:0,payment_intent:pi,amount:2900,currency:'eur'}},line_items:{has_more:false,data:[{quantity:1,price:{id:config.priceId,livemode:false,currency:'eur',unit_amount:2900,type:'one_time'}}]}};
   ss.set(id,s);idempotency.set(opts.idempotencyKey,id);return structuredClone(s);
  },
  retrieve:async id=>structuredClone(ss.get(id))
 }},
 charges:{retrieve:async id=>{for(const s of ss.values())if(s.payment_intent.latest_charge.id===id)return structuredClone(s.payment_intent.latest_charge);throw Error('not_found')}}
};
function sign(event){const raw=JSON.stringify(event);return {raw,signature:sdk.webhooks.generateTestHeaderString({payload:raw,secret:config.signingSecret,timestamp:Math.floor(Date.now()/1000)})};}
function pay(id){const s=ss.get(id);s.status='complete';s.payment_status='paid';s.payment_intent.status='succeeded';s.payment_intent.amount_received=2900;s.payment_intent.latest_charge.paid=true;return {id:'evt_fixture_'+id,type:'checkout.session.completed',livemode:false,data:{object:{id,object:'checkout.session',metadata:s.metadata,payment_intent:s.payment_intent.id}}};}
function refund(id){const s=ss.get(id);s.payment_intent.latest_charge.refunded=true;s.payment_intent.latest_charge.amount_refunded=2900;return {id:'evt_refund_'+id,type:'charge.refunded',livemode:false,data:{object:s.payment_intent.latest_charge}};}
before(async()=>{pool=embeddedPool();db=await academy.initializeAcademy(pool,false);await initializeSandboxOrders(pool,config);store=createSandboxOrderStore(pool,config);env={ACADEMY_AUTH_ENABLED:'true',ACADEMY_AUTH_SECRET:secret,SITE_ORIGIN:STAGING_ORIGIN,DANINI_TURNSTILE_SITEKEY:'fixture',DANINI_TURNSTILE_SECRET:'fixture',BREVO_API_KEY:'fixture',DANINI_BREVO_SENDER:'fixture',ACADEMY_INVITE_ONLY:'true',MAIL_TEST_RECIPIENT:'fixture@example.invalid',DANINI_DB:db};for(const [id,t] of [[a,tokenA],[b,tokenB]]){await pool.execute('INSERT INTO academy_users(id,created_at) VALUES (?,?)',[id,1]);await pool.execute('INSERT INTO academy_sessions(id,user_id,token_hash,expires_at,created_at) VALUES (?,?,?,?,?)',[randomUUID(),id,createHmac('sha256',secret).update('session:'+t).digest('hex'),Math.floor(Date.now()/1000)+3600,1]);}});
after(async()=>{if(pool)await pool.end()});
function req(path,{method='GET',token=tokenA,origin=STAGING_ORIGIN,host=STAGING_ORIGIN,body,raw,signature,type='application/json',extraHeaders={}}={}){const headers={...extraHeaders};if(token)headers.cookie='danini_academy_session='+token;if(origin)headers.origin=origin;if(type)headers['content-type']=type;if(signature)headers['stripe-signature']=signature;return new Request(host+P+path,{method,headers,...(body===undefined&&raw===undefined?{}:{body:raw??JSON.stringify(body)})});}
function route(r,c=config){return autoCheckSandboxRoute(r,env,{store,client,config:c,assets})}
function body(locale='sr',listing='FIKTIVNI GOLF čćž',draftId=randomUUID()){return {draftId,input:{language:locale,listing,sourceUrl:'https://www.mobile.de/',priceCents:locale==='sr'?890000:1200000,travelCents:20000,budgetCents:1500000,answers:{documents:null,seller:null,condition:null,costs:null}}};}
async function create(token=tokenA,locale='sr',listing='FIKTIVNI GOLF čćž',d=body(locale,listing)){const r=await route(req('orders',{method:'POST',token,body:d}));assert.equal(r.status,201);const j=await r.json();return j.order}
async function checkout(id,token=tokenA){const r=await route(req('orders/'+id+'/checkout',{method:'POST',token,body:{}}));assert.equal(r.status,200);return r.json();}
const hook=(e)=>{const s=sign(e);return route(req('webhook',{method:'POST',token:null,origin:null,raw:s.raw,signature:s.signature}));};
test('dormant or public hostname or stale tax authorization fails closed, no provider call',async()=>{const n=calls;for(const c of [{...config,production:true},{...config,enabled:false},{...config,taxApproved:false},{...config,fixtureOnly:false}])assert.equal((await route(req('orders',{method:'POST',body:body()}),c)).status,404);assert.equal((await route(req('orders',{method:'POST',host:'https://daninihub.com',body:body()}))).status,404);assert.equal(calls,n)});
test('auth origin and strict draft payload before processing; unauthorized and forged owner/price rejected',async()=>{const d=body();assert.equal((await route(req('orders',{method:'POST',token:null,body:d}))).status,401);assert.equal((await route(req('orders',{method:'POST',origin:'https://evil.invalid',body:d}))).status,403);assert.equal((await route(req('orders',{method:'POST',body:{...d,ownerId:b,amount:1}}))).status,400);assert.equal((await route(req('orders',{method:'POST',type:'text/plain',body:d}))).status,415);assert.equal((await route(req('orders',{method:'POST',raw:'x'.repeat(16000)}))).status,413);});
test('repeated draft and checkout safe; same provider session not a second order, no pdf before payment',async()=>{const d=body(),n=creates;const [x,y]=await Promise.all([create(tokenA,'sr','',d),create(tokenA,'sr','',d)]);assert.equal(x.id,y.id);assert.equal(x.report,undefined);const [p,q]=await Promise.all([checkout(x.id),checkout(x.id)]);assert.equal(p.url,q.url);assert.equal(creates,n+1);const s=await route(req('orders/'+x.id));assert.equal(s.status,200);assert.equal((await s.json()).order.report,undefined);assert.equal((await route(req('orders/'+x.id+'/download'))).status,403);assert.equal((await route(req('orders/'+x.id,{token:tokenB}))).status,404);assert.equal((await route(req('orders/'+x.id+'/checkout',{method:'POST',token:tokenB,body:{}}))).status,404)});
test('raw signed webhook and two different owner-specific PDF responses, no false delivery on browser return',async()=>{const x=await create(),y=await create(tokenB,'de','FIKTIVER MERCEDES üöä');const q=await checkout(x.id),p=await checkout(y.id,tokenB);const xid=q.sessionId,yid=p.sessionId;
 assert.equal((await route(req('orders/'+x.id+'/download'))).status,403);
 assert.equal((await hook(pay(xid))).status,200);assert.equal((await hook(pay(yid))).status,200);
 const z=await route(req('orders/'+x.id+'/download'));const w=await route(req('orders/'+y.id+'/download',{token:tokenB}));assert.equal(z.status,200);assert.equal(w.status,200);assert.match(z.headers.get('content-type'),/application\/pdf/);assert.match(z.headers.get('cache-control'),/private.*no-store/);assert.match(z.headers.get('content-disposition'),/attachment/);const az=Buffer.from(await z.arrayBuffer()),aw=Buffer.from(await w.arrayBuffer());assert.equal(az.subarray(0,5).toString(),'%PDF-');assert.equal(aw.subarray(0,5).toString(),'%PDF-');assert.notDeepEqual(az,aw);
 assert.equal((await route(req('orders/'+x.id+'/download',{token:tokenB}))).status,404);
 assert.equal((await hook(refund(xid))).status,200);assert.equal((await route(req('orders/'+x.id+'/download'))).status,403);assert.equal((await route(req('orders/'+y.id+'/download',{token:tokenB}))).status,200);});
test('tampered webhook, live event, unknown route and invalid redirect identities never unlock',async()=>{const x=await create(),q=await checkout(x.id),e=pay(q.sessionId),s=sign(e);assert.equal((await route(req('webhook',{method:'POST',token:null,origin:null,raw:JSON.stringify({...e,id:'evt_tampered'}),signature:s.signature}))).status,400);assert.equal((await hook({...e,livemode:true})).status,400);assert.equal((await route(req('orders/'+x.id+'/download'))).status,403);assert.equal((await route(req('orders/'+x.id+'/anything'))).status,404);});
test('provider transient failure preserves same attempt, stale reservation cannot generate second provider session',async()=>{const x=await create();failCreate=true;try{assert.equal((await route(req('orders/'+x.id+'/checkout',{method:'POST',body:{}}))).status,503);}finally{failCreate=false;}await pool.execute('UPDATE academy_autocheck_sandbox_orders SET checkout_started_at=? WHERE id=?',[Date.now()-24*3600000,x.id]);const n=calls;assert.equal((await route(req('orders/'+x.id+'/checkout',{method:'POST',body:{}}))).status,409);assert.equal(calls,n);});
test('provider malicious checkout link is rejected; no user-controlled redirect or incoming price',async()=>{const x=await create();badCheckout=true;try{assert.equal((await route(req('orders/'+x.id+'/checkout',{method:'POST',body:{}}))).status,503);}finally{badCheckout=false;}assert.equal((await route(req('orders/'+x.id+'/checkout',{method:'POST',body:{priceId:'price_entry'}}))).status,400);});
test('late signed paid callback after refund is acknowledged without restoring access or triggering endless retries',async()=>{
 const x=await create(),q=await checkout(x.id),e=pay(q.sessionId);assert.equal((await hook(e)).status,200);
 assert.equal((await hook(refund(q.sessionId))).status,200);
 const z=await hook({...e,id:'evt_late_'+q.sessionId});assert.equal(z.status,200);assert.equal((await z.json()).ignored,true);
 assert.equal((await route(req('orders/'+x.id+'/download'))).status,403);
});

test('no-VAT sandbox refuses accidental automatic tax or nonzero tax readback, without touching order',async()=>{
 const x=await create(),q=await checkout(x.id),e=pay(q.sessionId),s=ss.get(q.sessionId);
 s.automatic_tax.enabled=true;assert.equal((await hook(e)).status,400);assert.equal((await route(req('orders/'+x.id+'/download'))).status,403);
 s.automatic_tax.enabled=false;s.total_details.amount_tax=1;assert.equal((await hook(e)).status,400);
 s.total_details.amount_tax=0;assert.equal((await hook(e)).status,200);assert.equal((await route(req('orders/'+x.id+'/download'))).status,200);
});
test('sandbox price must be dedicated AUTO-CHECK metadata, not configured wrong product',async()=>{
 const original=client.prices.retrieve;client.prices.retrieve=async()=>({...await original(),metadata:{danini_sku:'ENTRY',environment:'sandbox'}});
 try{const x=await create();const n=creates;assert.equal((await route(req('orders/'+x.id+'/checkout',{method:'POST',body:{}}))).status,503);assert.equal(creates,n);}finally{client.prices.retrieve=original}
});
