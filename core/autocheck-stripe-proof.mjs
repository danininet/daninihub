// AUTO-CHECK sandbox-only verification boundary. No order mutation, checkout,
// refund or result delivery here. Server supplies authorized immutable order
// and dedicated test Stripe client; caller owns DB transaction and idempotency.
import {checkoutVatMatches} from './commercial-vat.mjs';
import {sandboxProductPolicy} from './academy-starter-pack.mjs';
const fail=code=>{throw Object.assign(new Error(code),{code});};
const nonempty=v=>typeof v==='string'&&v.length>0&&v.length<=200;
const id=v=>typeof v==='string'?v:v?.id;
const metadataMatches=(m,o)=>m?.order_id===o.id&&m.owner_id===o.ownerId&&m.sku===o.sku&&(o.mode!=='live'||m.digital_delivery_consent==='yes');
export async function verifySandboxCheckout({stripe,config,order,rawBody,signature}){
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
  const s=await stripe.checkout.sessions.retrieve(order.sessionId,{expand:['line_items.data.price','payment_intent.latest_charge']});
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
