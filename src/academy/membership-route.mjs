import {authenticate,isConfigured} from './auth.mjs';
import {membershipCheckoutParams,membershipPriceReady,membershipSessionUrl,completeMembershipSession,verifyMembershipPurchase,membershipCanReplace,normalizeMembershipAddress,createMembershipTaxCustomer,verifyMembershipTaxCustomer} from './membership.mjs';
const prefix=c=>'/api/academy/'+(c.sku==='TEAM'?'team-membership':'office-membership')+'/';
const headers={'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow'};
const result=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
const notFound=()=>result({error:'not_found'},404);
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const providerId=(x,p)=>typeof x==='string'&&x.startsWith(p)&&x.length<=200;
const valid=(o,actor,c)=>o?.ownerId===actor.userId&&o.sku===c.sku;
async function body(req){
 if(!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')||''))throw Error('invalid_input');
 const t=await req.text();if(t.length>1000)throw Error('invalid_input');return JSON.parse(t);
}
const idOf=x=>typeof x==='string'?x:x?.id;
async function subscriptionRefund(v,store,stripe,c){
 if(v?.currency!=='eur')return;
 const pi=idOf(v.payment_intent);
 if(!providerId(v?.id,'ch_')||!providerId(pi,'pi_')||v.livemode!==true||!Number.isSafeInteger(v.amount)||v.amount<=0||!Number.isSafeInteger(v.amount_refunded)||v.amount_refunded<=0||v.amount_refunded>v.amount)throw Error('settlement_unverified');
 const payments=await stripe.invoicePayments.list({payment:{type:'payment_intent',payment_intent:pi},status:'paid',limit:2});
 if(payments?.has_more!==false||!Array.isArray(payments.data)||payments.data.length>1)throw Error('settlement_unverified');
 if(!payments.data.length)return;
 const p=payments.data[0],invoiceId=idOf(p.invoice);
 if(p.livemode!==true||p.status!=='paid'||p.currency!=='eur'||p.payment?.type!=='payment_intent'||idOf(p.payment.payment_intent)!==pi||!providerId(invoiceId,'in_'))throw Error('settlement_unverified');
 const invoice=await stripe.invoices.retrieve(invoiceId),subId=idOf(invoice?.parent?.subscription_details?.subscription||invoice?.subscription);
 if(!providerId(subId,'sub_'))return;
 const o=await store.bySubscription(subId);if(!o)return;
 const sub=await stripe.subscriptions.retrieve(subId),item=invoice?.lines?.data?.[0],linePrice=item?.pricing?.price_details?.price||idOf(item?.price);
 if(sub?.id!==subId||sub.livemode!==true||sub.metadata?.sku!==c.sku||sub.metadata?.owner_id!==o.ownerId||sub.metadata?.order_id!==o.id||invoice?.id!==invoiceId||invoice.livemode!==true||invoice.status!=='paid'||invoice.currency!=='eur'||invoice.amount_paid!==c.amount||!idOf(invoice.customer)||idOf(invoice.customer)!==idOf(sub.customer)||p.amount_paid!==c.amount||v.amount!==c.amount||invoice.lines?.has_more!==false||invoice.lines.data.length!==1||linePrice!==c.priceId)throw Error('settlement_unverified');
 const outcome=await store.refundNotice(o,stripe,v.id,pi,v.amount);if(outcome.pending)throw Error('settlement_unverified');
 await reconcile(o,store,stripe,c);
}
async function reconcile(o,store,stripe,c){
 if(!o?.sessionId||o.state==='retired')return false;
 try{
  const proof=o.subscriptionId?await verifyMembershipPurchase(stripe,c,o):await completeMembershipSession(stripe,c,o,o.sessionId);
  await store.confirmContract(o,stripe);
  await store.grant(o,proof);return true;
 }catch(e){if(e.message==='membership_payment_unverified'){await store.revoke(o);return false;}throw e;}
}
export async function freshOfficeEntitlement(store,stripe,c,actor){
 try{const o=await store.read(actor.userId);return valid(o,actor,c)&&await reconcile(o,store,stripe,c);}catch{return false;}
}
export async function membershipRoute(req,env,{store,stripe,config:c}={}){
 const u=new URL(req.url),p=u.pathname,method=req.method,PREFIX=c?prefix(c):'';
 if(!isConfigured(env)||!store||!stripe||c?.mode!=='live'||!['BUS-PRO','TEAM'].includes(c.sku)||u.origin!==c.origin||env.SITE_ORIGIN!==c.origin||!p.startsWith(PREFIX))return notFound();
 try{
  if(p===PREFIX+'webhook'&&method==='POST'){
   const raw=Buffer.from(await req.arrayBuffer()),sig=req.headers.get('stripe-signature')||'';if(raw.length>100000||!sig||sig.length>2048)return result({error:'signature_invalid'},400);
   let event;try{event=stripe.webhooks.constructEvent(raw,sig,c.signingSecret,300)}catch{return result({error:'signature_invalid'},400)}
   if(event.livemode!==true||(event.account!=null&&event.account!==c.account))return result({error:'event_mismatch'},400);
   const v=event.data?.object;
   if(event.type==='checkout.session.completed'){
    if(v?.mode!=='subscription'||v.metadata?.sku!==c.sku)return result({received:true,ignored:true});
    const id=v.metadata?.order_id;if(!UUID.test(id||''))return result({error:'event_mismatch'},400);
    const o=await store.byId(id);
    if(!o||o.ownerId!==v.metadata.owner_id||o.sku!==c.sku||o.sessionId!==v.id)return result({error:'reconciliation_required'},503);
    if(o.state==='retired')return result({received:true,ignored:true});
    if(!await reconcile(o,store,stripe,c))return result({error:'reconciliation_required'},503);
   }else if(event.type==='charge.refunded'){
    await subscriptionRefund(v,store,stripe,c);
   }else if(['customer.subscription.updated','customer.subscription.deleted','invoice.paid','invoice.payment_failed'].includes(event.type)){
    const subId=event.type.startsWith('customer.subscription.')?v?.id:(v?.parent?.subscription_details?.subscription||v?.subscription);
    if(!providerId(subId,'sub_'))return result({received:true,ignored:true});
    const o=await store.bySubscription(subId);if(o){if(event.type.startsWith('customer.subscription.'))await store.confirmCanceled(o,stripe);await reconcile(o,store,stripe,c);}
   }
   // Refund/dispute access also fails immediately on each authorized read by current provider reconciliation.
   return result({received:true});
  }
  if(req.headers.has('origin')&&req.headers.get('origin')!==c.origin)return result({error:'invalid_origin'},403);
  if(p===PREFIX+'public-config'&&method==='GET')return await membershipPriceReady(stripe,c)?result({enabled:true,mode:'live',sku:c.sku,amount:c.amount,currency:'eur',interval:'month',...(c.taxMode==='stripe_auto_de'?{taxMode:c.taxMode,country:'DE',...(c.sku==='TEAM'?{seats:c.seats}:{})}:{})}):notFound();
  if(method!=='GET'&&req.headers.get('origin')!==c.origin)return result({error:'invalid_origin'},403);
  const actor=await authenticate(req,env);
  if(p===PREFIX+'config'&&method==='GET'){
   const o=await store.read(actor.userId);if(!o)return result({enabled:true,active:false,state:'none'});
   const active=await reconcile(o,store,stripe,c);const replaceable=!active&&await membershipCanReplace(stripe,c,o);return result({enabled:true,active,state:active?'active':replaceable?'replaceable':o.state,cancellable:!replaceable&&!!o.subscriptionId});
  }
  if(p===PREFIX+'checkout'&&method==='POST'){
   const b=await body(req), automatic=c.taxMode==='stripe_auto_de';
   if(!['de','sr'].includes(b?.language)||Object.keys(b).length!==(automatic?2:1))return result({error:'invalid_input'},400);
   if(automatic)normalizeMembershipAddress(b.address);
   if(!await membershipPriceReady(stripe,c))return notFound();
   const previous=await store.read(actor.userId);
   const replaceable=previous&&await membershipCanReplace(stripe,c,previous);
   const o=await store.reserve(actor.userId,replaceable?previous.id:null);
   if(!valid(o,actor,c)||o.subscriptionId||o.state==='active')return result({error:'existing_membership'},409);
   // One checkout per local order. Do not silently mint a new session after provider idempotency expiration.
   if(!o.sessionId&&Date.now()-o.createdAt>23*3600000)return result({error:'reconciliation_required'},409);
   const contractHash=await store.prepareContract(o,b.language);
   let s;
   if(o.sessionId){s=await stripe.checkout.sessions.retrieve(o.sessionId);if(automatic){const saved=await verifyMembershipTaxCustomer(stripe,c,o,idOf(s.customer)),input=normalizeMembershipAddress(b.address);if(['line1','city','postal_code','country'].some(k=>saved.address[k]!==input[k]))return result({error:'existing_checkout_address'},409);}}
   else{
    const customerId=automatic?await createMembershipTaxCustomer(stripe,c,o,b.address):undefined;
    s=await stripe.checkout.sessions.create(membershipCheckoutParams(c,o,b.language,contractHash,customerId),{idempotencyKey:'danini-membership:'+c.sku+':'+o.id});
   }
   if(s.metadata?.contract_snapshot!==contractHash||s.metadata?.contract_language!==b.language)return result({error:'contract_confirmation_required'},503);
   const url=membershipSessionUrl(s,c,o);await store.bindSession(o,s.id);return result({url});
  }
  if(p===PREFIX+'cancel'&&method==='POST'){
   const b=await body(req);if(b?.confirm!==true||Object.keys(b).length!==1)return result({error:'invalid_input'},400);
   const o=await store.read(actor.userId);if(!valid(o,actor,c)||!o.subscriptionId)return notFound();
   const receipt=await store.cancelMembership(o,stripe);
   if(!receipt||!Number.isSafeInteger(receipt.effectiveAt))return result({error:'cancellation_unconfirmed'},503);
   return result({cancelAtPeriodEnd:true,effectiveAt:receipt.effectiveAt,receipt:receipt.receipt,emailConfirmation:receipt.emailConfirmation});
  }
  return notFound();
 }catch(e){if(e.status===401)return result({error:'login_required'},401);if(e.message==='invalid_input'||e instanceof SyntaxError)return result({error:'invalid_input'},400);return result({error:'membership_unavailable'},503);}
}
