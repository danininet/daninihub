/** Explicit Stripe TEST fixture checkout. Owner-only QA on the canonical public host is separately gated.
 * Reuses existing Academy auth, order ledger, existing PDF renderer and Stripe
 * verifier; no client-supplied actor, payment amount, price, redirect or report.
 * A real provider sandbox must be separately authorized; no production mode.
 */
import {checkoutVatParams,checkoutVatRateReady,checkoutVatMatches,checkoutVatConfigured} from '../../core/commercial-vat.mjs';
import {authenticate,isConfigured} from './auth.mjs';
import {sandboxProductPolicy,staticPackage} from '../../core/academy-starter-pack.mjs';
import {prepareAutoCheckMock,makeAutoCheckFixtureQuestions,prepareAutoCheckCommercial} from '../../core/autocheck-sandbox.mjs';
export const STAGING_ORIGIN='https://gleaming-orangered-crow-58.hostingersite.com';

const QA_ORIGIN='https://daninihub.com';
export function sandboxOrigin(config){
 if(config?.mode==='live'&&config.production===true&&config.liveApproved===true&&config.publicOrigin===QA_ORIGIN&&(['RFQ-10','AUTO-CHECK'].includes(config.sku)||staticPackage(config.sku))&&!config.qaOwnerId&&!config.qaActorId)return QA_ORIGIN;
 if(config?.sandboxOrigin===undefined&&config?.qaOwnerId===undefined&&config?.qaActorId===undefined)return STAGING_ORIGIN;
 if(config?.sandboxOrigin===QA_ORIGIN&&uuid.test(config.qaOwnerId||'')&&uuid.test(config.qaActorId||'')&&config.qaOwnerId.toLowerCase()!==config.qaActorId.toLowerCase())return QA_ORIGIN;
 return null;
}
export async function sandboxActor(req,env,config){
 let actor;
 try{actor=await authenticate(req,env);}
 catch(e){if(config.qaOwnerId&&[401,403,404].includes(e.status))fail('not_found',404);throw e;}
 if(!config.qaOwnerId)return actor;
 if(actor.userId?.toLowerCase()!==config.qaOwnerId)fail('not_found',404);
 return {authenticated:true,userId:config.qaActorId};
}

const P='/api/academy/autocheck/';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const headers={'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer','x-frame-options':'DENY'};
function result(value,status=200){return new Response(JSON.stringify(value),{status,headers});}
function error(status,code){return result({error:code},status);}
function fail(code,status){throw Object.assign(Error(code),{code,status});}
const plain=x=>x!==null&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype;
const exact=(x,keys)=>plain(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const enabled=(env,c)=>isConfigured(env)&&sandboxOrigin(c)!==null&&env.SITE_ORIGIN===sandboxOrigin(c)&&((c?.mode==='sandbox'&&c.production===false&&c.fixtureOnly===true)||(c?.mode==='live'&&c.production===true&&c.fixtureOnly===false&&c.aiCandidateGenerationApproved===true))&&c.enabled===true&&c.taxApproved===true&&checkoutVatConfigured(c);
async function bytes(req,max){
 const len=req.headers.get('content-length');if(len!==null&&(!/^\d+$/.test(len)||Number(len)>max))fail('too_large',413);
 const reader=req.body?.getReader();if(!reader)return Buffer.alloc(0);let n=0;const chunks=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>max){await reader.cancel();fail('too_large',413);}chunks.push(Buffer.from(value));}}
 finally{reader.releaseLock();}
 return Buffer.concat(chunks,n);
}
async function json(req,max=15000){
 if(!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')||''))fail('json_required',415);
 try{return JSON.parse((await bytes(req,max)).toString('utf8'));}catch(e){if(e.status)throw e;fail('invalid_json',400);}
}
function checkSession(session,o,c){
 const live=o.mode==='live';
 if(!session||session.livemode!==live||session.mode!=='payment'||session.status!=='open'||session.payment_status!=='unpaid'||session.currency!=='eur'||session.amount_total!==o.amount||!checkoutVatMatches(session,c)||typeof session.id!=='string'||!session.id.startsWith(live?'cs_live_':'cs_test_')||session.id.length>200||session.metadata?.order_id!==o.id||session.metadata?.owner_id!==o.ownerId||session.metadata?.sku!==o.sku||(live&&session.metadata?.digital_delivery_consent!=='yes')||(o.sessionId&&session.id!==o.sessionId))fail('checkout_response_invalid',503);
 let url;try{url=new URL(session.url)}catch{fail('checkout_response_invalid',503)}
 // Stripe hosted Checkout serves both /c/pay/ and /g/pay/ (observed
 // provider sandbox). Bind either exact path to the server-verified test
 // session; never allow a redirect to a different Checkout session.
 if(url.protocol!=='https:'||url.hostname!=='checkout.stripe.com'||url.port||url.username||url.password||
   !(live?/^cs_live_[A-Za-z0-9_-]+$/:/^cs_test_[A-Za-z0-9_-]+$/).test(session.id)||
   !['/c/pay/'+session.id,'/g/pay/'+session.id].includes(url.pathname))fail('checkout_response_invalid',503);
 return url.href;
}
async function checkout(store,client,c,actor,id){
 const o=await store.reserveCheckout(actor,id);
 const live=c.mode==='live';const p=sandboxProductPolicy(c);if(o.mode!==c.mode||o.sku!==p.sku||o.amount!==p.amount||o.currency!=='eur')fail('checkout_response_invalid',503);
 const acct=await client.accounts.retrieveCurrent();
 if(acct?.id!==c.account||(live&&acct.charges_enabled!==true))fail('account_mismatch',503);
 const contractHash=live?await store.prepareContract(o):undefined;
 let session;
 if(o.sessionId){session=await client.checkout.sessions.retrieve(o.sessionId);}
 else {
  const price=await client.prices.retrieve(c.priceId);
  if(price?.id!==c.priceId||price.active!==true||price.livemode!==live||price.type!=='one_time'||price.currency!=='eur'||price.unit_amount!==o.amount||(live?price.tax_behavior!=='unspecified':!['unspecified','inclusive'].includes(price.tax_behavior))||price.metadata?.danini_sku!==o.sku||price.metadata?.environment!==c.mode)fail('price_configuration_invalid',503);
  await checkoutVatRateReady(client,c);
  const metadata={order_id:o.id,owner_id:o.ownerId,sku:o.sku,...(live?{digital_delivery_consent:'yes',contract_snapshot:contractHash}:{})};
  const starter=o.sku==='ACADEMY-STARTER',rfq=o.sku==='RFQ-10',pkg=staticPackage(o.sku);
  const page=sandboxOrigin(c)+'/'+o.language+(starter?'/akademija/starter-pack/':pkg?'/wissen/produkte/'+pkg.slug+'/':rfq?'/business/':'/auto-check/');
  const ref=pkg?'starter_pack_order':rfq?'rfq_credit_order':'autocheck_order',anchor=pkg?'#starter-pack-sandbox':rfq?'#rfq-credit-sandbox':'#autocheck-sandbox';
  session=await client.checkout.sessions.create({mode:'payment',...checkoutVatParams(c),
   payment_method_types:['card'],locale:o.language==='de'?'de':'auto',
   client_reference_id:o.id,metadata,payment_intent_data:{metadata,...(live&&c.manualCapture===true?{capture_method:'manual'}:{})},
   ...(live?{consent_collection:{terms_of_service:'required'}}:{}),
   ...(live&&c.manualCapture===true?{custom_text:{submit:{message:o.language==='de'?'Nur für Kunden mit Rechnungsadresse und Kartenausgabe in Deutschland. Ihr Kartenbetrag wird zunächst reserviert und erst nach erfolgreicher Prüfung eingezogen.':'Samo za kupce sa adresom za račun i karticom izdatom u Nemačkoj. Iznos se prvo rezerviše, a naplaćuje tek nakon uspešne provere.'}}}:{}),
   success_url:page+'?'+ref+'='+o.id+'&checkout=returned'+(c.qaOwnerId?'&danini_qa=1':'')+anchor,cancel_url:page+'?'+ref+'='+o.id+'&checkout=cancelled'+(c.qaOwnerId?'&danini_qa=1':'')+anchor},
   {idempotencyKey:(pkg?'starter-pack-sandbox:':rfq?'rfq-credit-sandbox:':'autocheck-sandbox:')+o.id});
 }
 if(live&&session?.metadata?.contract_snapshot!==contractHash)fail('contract_confirmation_required',503);
 const url=checkSession(session,o,c);await store.bindCheckout(actor,id,session.id);
 return {sessionId:session.id,url}; // checkout return is not proof of payment
}
async function webhook(req,store,client,c){
 if(!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')||''))fail('json_required',415);
 const rawBody=await bytes(req,100000),signature=req.headers.get('stripe-signature')||'';
 if(!signature||signature.length>2048)fail('signature_invalid',400);
 let event;try{event=client.webhooks.constructEvent(rawBody,signature,c.signingSecret,300)}catch{fail('signature_invalid',400)}
 if(event.livemode!==(c.mode==='live')||(event.account!=null&&event.account!==c.account))fail('event_mismatch',400);
 if(event.type==='checkout.session.completed'){
  // Subscription/setup sessions are not one-time Checkout orders.
  const session=event.data?.object;
  if(session?.mode==='subscription'||session?.mode==='setup')return result({received:true,ignored:true});
  const eventSku=session?.metadata?.sku;
  if(c.qaActorId&&event.data?.object?.metadata?.owner_id!==c.qaActorId)return result({received:true,ignored:true});
  // Stripe sends account-wide Checkout/refund events to every enabled endpoint.
  // Membership SKUs belong exclusively to their membership webhook routes.
  if((['AUTO-CHECK','RFQ-10','BUS-PRO','TEAM'].includes(eventSku)||staticPackage(eventSku))&&eventSku!==(c.sku||'AUTO-CHECK'))return result({received:true,ignored:true});
  const id=event.data?.object?.metadata?.order_id;if(!uuid.test(id||''))fail('event_mismatch',400);
  // The outer signature/account gate already passed; a late completion cannot
  // restore an irrevocably revoked order. Acknowledge it to stop provider retry.
  try{const out=await store.verifyPay(id,client,{rawBody,signature});return result({received:true,duplicate:out.duplicate});}
  catch(e){if(e.code==='revoked')return result({received:true,ignored:true});throw e;}
 }
 if(event.type==='charge.refunded'){
  const eventSku=event.data?.object?.metadata?.sku;
  if(c.qaActorId&&event.data?.object?.metadata?.owner_id!==c.qaActorId)return result({received:true,ignored:true});
  // Stripe sends account-wide Checkout/refund events to every enabled endpoint.
  // Membership SKUs belong exclusively to their membership webhook routes.
  if((['AUTO-CHECK','RFQ-10','BUS-PRO','TEAM'].includes(eventSku)||staticPackage(eventSku))&&eventSku!==(c.sku||'AUTO-CHECK'))return result({received:true,ignored:true});
  const id=await store.findOrderByCharge(event.data?.object?.id);
  if(!id)fail('refund_reconciliation_required',503); // provider retry, not a false acknowledgment
  const out=await store.verifyRefund(id,client,{rawBody,signature});return result({received:true,duplicate:out.duplicate});
 }
 return result({received:true,ignored:true}); // authenticated but unrelated event, no effect
}
function errorResponse(e){
 const code=e.code||e.message;
 const codes={not_found:404,verified_identity_required:401,login_required:401,entitlement_required:403,
  ai_not_configured:404,candidate_unavailable:409,draft_conflict:409,checkout_unavailable:409,checkout_reconciliation_required:409,session_already_bound:409,
  signature_invalid:400,event_mismatch:400,event_collision:409,checkout_mismatch:400,refund_mismatch:400,revoked:409,
  invalid_input:400,fixture_only:400,invalid_answers:400,invalid_source_url:400,invalid_model_result:400};
 if(codes[code])return error(codes[code],code);
 if(Number.isInteger(e.status)&&[400,401,403,404,409,413,415,503].includes(e.status))
  return error(e.status,e.status===503?'autocheck_service_unavailable':code);
 return error(503,'autocheck_service_unavailable');
}
export async function autoCheckSandboxRoute(req,env,{store,client,config,assets}={}){
 const u=new URL(req.url),path=u.pathname,method=req.method;
 if(!enabled(env,config)||u.origin!==sandboxOrigin(config)||!path.startsWith(P)||!store||!client)return error(404,'not_found');
 try{
  if(path===P+'webhook'&&method==='POST')return await webhook(req,store,client,config);
  if(path===P+'public-config'&&method==='GET'){
   if(config.mode!=='live')return error(404,'not_found');
   const origin=req.headers.get('origin'),autoOrigin=['https://autodanini.de','https://www.autodanini.de'].includes(origin);if(origin&&origin!==QA_ORIGIN&&!autoOrigin)return error(403,'invalid_origin');
   const body=await commercialPublicConfig(client,config);
   return new Response(JSON.stringify(body),{headers:{...headers,...(autoOrigin?{'access-control-allow-origin':origin,vary:'Origin'}:{})}});
  }
  if(method!=='GET'&&req.headers.get('origin')!==sandboxOrigin(config))return error(403,'invalid_origin');
  if(method==='GET'&&req.headers.has('origin')&&req.headers.get('origin')!==sandboxOrigin(config))return error(403,'invalid_origin');
  const actor=await sandboxActor(req,env,config);
  if(path===P+'config'&&method==='GET')return result({enabled:true,mode:config.mode,fixtureOnly:config.fixtureOnly,...(config.mode==='live'?{sku:'AUTO-CHECK',amount:config.amount,currency:'eur',...(config.manualCapture===true?{billingCountry:'DE',paymentAuthorization:'manual'}:{})}:{}),...(config.aiCandidateApproved===true&&config.aiCandidateGenerationApproved===true&&config.aiCandidateDeliveryApproved===true?{candidateGenerationEnabled:true}:{})});
  if(path===P+'orders'&&method==='GET'){
   if(u.search)return error(400,'invalid_input');
   return result({orders:await store.listRecent(actor)});
  }
  if(path===P+'orders'&&method==='POST'){
   const data=await json(req);
   if(!exact(data,['draftId','input'])||typeof data.draftId!=='string'||!uuid.test(data.draftId)||(!exact(data.input,['language','listing','sourceUrl','priceCents','travelCents','budgetCents','answers'])&&!exact(data.input,['language','listing','sourceUrl','priceCents','travelCents','budgetCents','answers','sector','parts'])))return error(400,'invalid_input');
   const language=data.input.language;
   let prepared;try{prepared=config.mode==='live'?prepareAutoCheckCommercial(actor,data.input):prepareAutoCheckMock(actor,data.input,makeAutoCheckFixtureQuestions(data.input))}catch{return error(400,'invalid_input');}
   const order=await store.create(actor,{...prepared,id:data.draftId,language});return result({order},201);
  }
  const m=path.match(/^\/api\/academy\/autocheck\/orders\/([0-9a-f-]{36})(?:\/(checkout|download|candidate|candidate-pdf|generate-candidate))?$/i);
  if(!m||!uuid.test(m[1]))return error(404,'not_found');
  const [,id,action]=m;
  if(!action&&method==='GET')return result({order:await store.read(actor,id)});
  if(action==='checkout'&&method==='POST'){
   const consent=await json(req,1000);if(config.mode==='live'?(!exact(consent,['immediateDeliveryConsent'])||consent.immediateDeliveryConsent!==true):!exact(consent,[]))return error(400,'invalid_input');
   return result(await checkout(store,client,config,actor,id));
  }
  if(action==='generate-candidate'&&method==='POST'){
   if(config.aiCandidateApproved!==true||config.aiCandidateGenerationApproved!==true)return error(404,'not_found');
   if(!exact(await json(req,1000),[]))return error(400,'invalid_input');
   return result(await store.generateCandidate(actor,id));
  }
  if((action==='candidate'||action==='candidate-pdf')&&method==='GET'){
   if(config.mode==='live'||config.aiCandidateApproved!==true||config.aiCandidateDeliveryApproved!==true)return error(404,'not_found');
   if(action==='candidate')return result({result:await store.candidateReview(actor,id)});
   const out=await store.downloadCandidate(actor,id,assets);
   return new Response(out.body,{headers:{...headers,'content-type':out.contentType,'cache-control':out.cacheControl,'content-disposition':out.disposition}});
  }
  if(action==='download'&&method==='GET'){
   const out=await store.download(actor,id,assets);
   return new Response(out.body,{headers:{...headers,'content-type':out.contentType,'cache-control':out.cacheControl,'content-disposition':out.disposition}});
  }
  return error(405,'method_not_allowed');
 }catch(e){return errorResponse(e);}
}

const publicReady=new WeakMap();
// Retry only non-mutating Stripe reads after explicit transport/provider failures.
// Authentication, configuration/price mismatches and rate limits never retry.
async function readinessRead(read){
 try{return await read();}
 catch(e){
  if(e?.type!=='StripeConnectionError'&&!(e?.type==='StripeAPIError'&&Number.isInteger(e.statusCode)&&e.statusCode>=500&&e.statusCode<=599))throw e;
  return read();
 }
}
export async function commercialPublicConfig(client,c){
 if(c?.mode!=='live'||sandboxOrigin(c)!==QA_ORIGIN||c.enabled!==true)fail('not_found',404);
 const p=sandboxProductPolicy(c),cached=publicReady.get(client),cacheKey=[c.priceId,c.taxMode,c.vatPolicy?.taxRateId,c.manualCapture===true].join(':');
 if(cached&&cached.key===cacheKey&&cached.until>Date.now())return cached.promise;
 let stage='account_price';
 const promise=(async()=>{
  const [account,price]=await Promise.all([readinessRead(()=>client.accounts.retrieveCurrent()),readinessRead(()=>client.prices.retrieve(c.priceId))]);
  if(account?.id!==c.account||account.charges_enabled!==true||price?.id!==c.priceId||price.active!==true||price.livemode!==true||price.type!=='one_time'||price.currency!=='eur'||price.unit_amount!==p.amount||price.tax_behavior!=='unspecified'||price.metadata?.danini_sku!==p.sku||price.metadata?.environment!=='live')fail('not_found',404);
  stage='vat_rate'; await readinessRead(()=>checkoutVatRateReady(client,c));
  return {enabled:true,mode:'live',sku:p.sku,amount:p.amount,amountCents:p.amount,currency:'eur',...(c.manualCapture===true?{billingCountry:'DE',paymentAuthorization:'manual'}:{})};
 })().catch(e=>{const code=typeof e?.code==='string'&&/^[A-Za-z_]{3,80}$/.test(e.code)?e.code:'unclassified';const kind=typeof e?.type==='string'&&/^[A-Za-z]{3,60}$/.test(e.type)?e.type:(typeof e?.name==='string'&&/^[A-Za-z]{3,60}$/.test(e.name)?e.name:'Error');console.error(JSON.stringify({event:'commercial_public_config_error',sku:c.sku,stage,code,kind,status:Number.isSafeInteger(e?.statusCode)?e.statusCode:undefined}));throw e;});
 // Keep concurrent requests coalesced through the probe itself, including a
 // slow retry. Cache the outcome (success or failure) for the normal 30s window.
 const entry={key:cacheKey,until:Infinity,promise};
 publicReady.set(client,entry);
 const settle=()=>{entry.until=Date.now()+30000;};
 void promise.then(settle,settle);
 return promise;
}
// Shared signed Stripe checkout primitives; the caller must enforce stage, origin and auth.
export {checkout as verifiedSandboxCheckout, webhook as verifiedSandboxWebhook, json as sandboxJSON, errorResponse as sandboxErrorResponse};
