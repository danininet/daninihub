// AUTO-CHECK sandbox-only verification boundary. No order mutation, checkout,
// refund or result delivery here. Server supplies authorized immutable order
// and dedicated test Stripe client; caller owns DB transaction and idempotency.
import {checkoutVatMatches,checkoutVatQuote} from './commercial-vat.mjs';
import {sandboxProductPolicy,staticPackage} from './academy-starter-pack.mjs';
const fail=code=>{throw Object.assign(new Error(code),{code});};
const nonempty=v=>typeof v==='string'&&v.length>0&&v.length<=200;
const id=v=>typeof v==='string'?v:v?.id;
const metadataMatches=(m,o)=>m?.order_id===o.id&&m.owner_id===o.ownerId&&m.sku===o.sku&&(o.mode!=='live'||m.digital_delivery_consent==='yes');
// An approved domestic manual-capture checkout can only capture after
// checking the saved contract, the exact order and independent card/billing evidence.
// The runtime must separately authorize this mode after provider QA.
export async function authorizeDomesticCapture({stripe,config,order,session,expectedContractHash}){
 const q=checkoutVatQuote(config),pi=session?.payment_intent,charge=pi?.latest_charge;
 const validId=/^pi_[A-Za-z0-9_]+$/;
 if(config.mode!=='live'||config.manualCapture!==true||!(['AUTO-CHECK','RFQ-10'].includes(config.sku)||staticPackage(config.sku))||!q||
    session?.id!==order.sessionId||session.livemode!==true||session.status!=='complete'||session.mode!=='payment'||
    !metadataMatches(session.metadata,order)||!metadataMatches(pi?.metadata,order)||pi?.capture_method!=='manual'||
    !validId.test(pi?.id||'')||pi.livemode!==true||pi.amount!==q.gross||pi.currency!==q.currency||
    charge?.payment_intent!==pi.id||charge.livemode!==true||charge.amount!==q.gross||charge.currency!==q.currency||
    !nonempty(charge.id))fail('checkout_mismatch');
 if(pi.status==='canceled'&&pi.amount_received===0)return 'canceled';
 if(charge.refunded!==false||charge.amount_refunded!==0)fail('checkout_mismatch');
 const email=session?.customer_details?.email;
 const allowed=checkoutVatMatches(session,config)&&session.customer_details?.address?.country===q.country&&
    charge.billing_details?.address?.country===q.country&&charge.payment_method_details?.card?.country===q.country&&
    session.consent?.terms_of_service==='accepted'&&typeof expectedContractHash==='string'&&/^[a-f0-9]{64}$/.test(expectedContractHash)&&
    session.metadata?.contract_snapshot===expectedContractHash&&pi.metadata?.contract_snapshot===expectedContractHash&&
    typeof email==='string'&&email.length<=254&&/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email);
 if(pi.status==='succeeded'){
    if(!allowed||pi.amount_received!==q.gross||charge.captured!==true)fail('checkout_mismatch');
    return 'captured';
 }
 if(pi.status!=='requires_capture'||pi.amount_capturable!==q.gross||pi.amount_received!==0||charge.captured!==false)fail('checkout_mismatch');
 if(!allowed){
    const canceled=await stripe.paymentIntents.cancel(pi.id,{cancellation_reason:'abandoned'},{idempotencyKey:'danini-domestic-cancel:'+order.id});
    if(canceled?.id!==pi.id||canceled.status!=='canceled'||canceled.amount_received!==0)fail('checkout_mismatch');
    return 'canceled';
 }
 const captured=await stripe.paymentIntents.capture(pi.id,{amount_to_capture:q.gross},{idempotencyKey:'danini-domestic-capture:'+order.id});
 if(captured?.id!==pi.id||captured.status!=='succeeded'||captured.amount_received!==q.gross)fail('checkout_mismatch');
 return 'captured';
}
export async function verifySandboxCheckout({stripe,config,order,rawBody,signature,expectedContractHash,allowCapture=false}){
  const policy=sandboxProductPolicy(config),live=config?.mode==='live';
  if(!['sandbox','live'].includes(config?.mode)||order?.mode!==config.mode||order.sku!==policy.sku||
    order.amount!==policy.amount||order.currency!=='eur'||!nonempty(order.id)||!nonempty(order.ownerId)||
    !nonempty(order.sessionId)||!order.sessionId.startsWith(live?'cs_live_':'cs_test_')||
    !nonempty(config.account)||!nonempty(config.priceId)||!nonempty(config.signingSecret))fail('sandbox_required');
  if(!Buffer.isBuffer(rawBody)||rawBody.length===0||rawBody.length>100000||typeof signature!=='string'||signature.length===0||signature.length>2048)fail('signature_invalid');
  let event;
  try {event=stripe.webhooks.constructEvent(rawBody,signature,config.signingSecret,300);}
  catch{fail('signature_invalid');}
  const emitted=event.data?.object;
  if(event.livemode!==live||event.type!=='checkout.session.completed'||!nonempty(event.id)||
     (event.account!=null&&event.account!==config.account)||emitted?.object!=='checkout.session'||
     emitted.id!==order.sessionId||!metadataMatches(emitted.metadata,order)||!nonempty(id(emitted.payment_intent)))fail('event_mismatch');
  const account=await stripe.accounts.retrieveCurrent();
  if(account?.id!==config.account)fail('account_mismatch');
  const readSession=()=>stripe.checkout.sessions.retrieve(order.sessionId,{expand:['line_items.data.price','payment_intent.latest_charge']});
  let s=await readSession();
  if(live&&config.manualCapture===true){
    const pi=s?.payment_intent,lines=s?.line_items,price=lines?.data?.[0]?.price;
    if(pi?.id!==id(emitted.payment_intent)||lines?.has_more!==false||lines?.data?.length!==1||lines.data[0].quantity!==1||
        price?.id!==config.priceId||price.livemode!==true||price.type!=='one_time'||price.currency!==order.currency||price.unit_amount!==order.amount)fail('checkout_mismatch');
    if(allowCapture){
      const state=await authorizeDomesticCapture({stripe,config,order,session:s,expectedContractHash});
      if(state==='canceled')return Object.freeze({canceled:true,eventId:event.id});
      s=await readSession();
    }
    if(s?.payment_intent?.capture_method!=='manual'||s?.payment_intent?.latest_charge?.captured!==true)fail('checkout_mismatch');
  }
  const pi=s?.payment_intent,charge=pi?.latest_charge,lines=s?.line_items;
  const line=lines?.data?.[0],price=line?.price;
  if(s?.id!==order.sessionId||s.livemode!==live||s.status!=='complete'||s.payment_status!=='paid'||
     s.mode!=='payment'||(live&&s.consent?.terms_of_service!=='accepted')||s.currency!==order.currency||s.amount_total!==order.amount||!checkoutVatMatches(s,config,{completed:true})||!metadataMatches(s.metadata,order)||
     lines?.has_more!==false||!Array.isArray(lines.data)||lines.data.length!==1||line.quantity!==1||
     price?.id!==config.priceId||price.livemode!==live||price.currency!==order.currency||price.unit_amount!==order.amount||price.type!=='one_time'||
     typeof pi!=='object'||pi?.id!==id(emitted.payment_intent)||pi.livemode!==live||pi.status!=='succeeded'||
     pi.amount_received!==order.amount||pi.currency!==order.currency||typeof charge!=='object'||charge?.livemode!==live||
     !nonempty(charge.id)||charge.paid!==true||charge.refunded!==false||charge.amount_refunded!==0)fail('checkout_mismatch');
  return Object.freeze({mode:config.mode,eventId:event.id,account:config.account,orderId:order.id,ownerId:order.ownerId,
    sku:order.sku,priceId:config.priceId,amount:order.amount,currency:order.currency,sessionId:s.id,intent:pi.id,charge:charge.id,...(live?{contract:{sessionId:s.id,snapshotHash:s.metadata?.contract_snapshot,termsAccepted:s.consent?.terms_of_service==='accepted',immediateDeliveryConsent:s.metadata?.digital_delivery_consent==='yes',email:s.customer_details?.email,paidAt:Date.now()}}:{})});
}
