// Existing Academy principal; only provider-verified, unexpired membership records confer access.
// No client-selected plan, amount, seat count, or privilege. Existing free workspace unchanged.
import prices from '../../core/commercial-prices.json' with {type:'json'};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const skuSet=['BUS-PRO','TEAM'];
export function membershipStatus(row,sku,now=Date.now()){
 if(!skuSet.includes(sku)||row?.sku!==sku||row.status!=='active'||row.currency!=='eur'||Number(row.amount_cents)!==prices[sku]||!/^sub_[A-Za-z0-9_]+$/.test(row.subscription_id||'')||!/^in_[A-Za-z0-9_]+$/.test(row.invoice_id||'')||!/^price_[A-Za-z0-9_]+$/.test(row.price_id||'')||!/^acct_[A-Za-z0-9_]+$/.test(row.account_id||'')||!Number.isSafeInteger(Number(row.valid_until))||Number(row.valid_until)<=now)return false;
 return true;
}
export async function activeMembership(db,actor,sku,expectedPrice,expectedAccount,now=Date.now()){
 if(actor?.authenticated!==true||!UUID.test(actor.userId||'')||!skuSet.includes(sku)||!/^price_[A-Za-z0-9_]+$/.test(expectedPrice||'')||!/^acct_[A-Za-z0-9_]+$/.test(expectedAccount||''))return false;
 const row=await db.prepare('SELECT sku,status,currency,amount_cents,subscription_id,invoice_id,price_id,account_id,valid_until FROM academy_memberships WHERE owner_user_id=? AND sku=?').bind(actor.userId,sku).first();
 return row?.price_id===expectedPrice&&row?.account_id===expectedAccount&&membershipStatus(row,sku,now);
}

// Reconcile from Stripe's current records, never from a browser or metadata alone.
// An invoice paid out-of-band, credited, partially paid, disputed or refunded is not entitlement.
const idOf=x=>typeof x==='string'?x:x?.id;
const fail=()=>{throw Error('membership_payment_unverified')};
export async function verifyMembershipPurchase(stripe,config,order,now=Date.now()){
 const {sku,amount,priceId,account}=config||{},owner=order?.ownerId,subId=order?.subscriptionId;
 if(!skuSet.includes(sku)||config?.mode!=='live'||amount!==prices[sku]||!UUID.test(owner||'')||!/^sub_[A-Za-z0-9_]+$/.test(subId||'')||!/^price_[A-Za-z0-9_]+$/.test(priceId||'')||!/^acct_[A-Za-z0-9_]+$/.test(account||''))fail();
 const merchant=await stripe.accounts.retrieveCurrent();
 if(merchant?.id!==account||merchant.charges_enabled!==true)fail();
 const sub=await stripe.subscriptions.retrieve(subId,{expand:['items.data.price']});
 const item=sub?.items?.data?.[0],price=item?.price,invoiceId=idOf(sub?.latest_invoice);
 if(sub?.id!==subId||sub.livemode!==true||sub.status!=='active'||sub.pause_collection||sub.metadata?.owner_id!==owner||sub.metadata?.sku!==sku||sub.metadata?.order_id!==order.id||sub.items?.has_more!==false||sub.items.data.length!==1||item.quantity!==1||price?.id!==priceId||price.livemode!==true||price.currency!=='eur'||price.unit_amount!==amount||price.recurring?.interval!=='month'||price.recurring.interval_count!==1||!Number.isSafeInteger(item.current_period_end)||item.current_period_end*1000<=now||!/^in_[A-Za-z0-9_]+$/.test(invoiceId||''))fail();
 const invoice=await stripe.invoices.retrieve(invoiceId);
 const linked=idOf(invoice?.parent?.subscription_details?.subscription)||idOf(invoice?.subscription);
 const line=invoice?.lines?.data?.[0],linePrice=line?.pricing?.price_details?.price||idOf(line?.price);
 if(invoice?.id!==invoiceId||invoice.livemode!==true||invoice.status!=='paid'||invoice.currency!=='eur'||invoice.amount_paid!==amount||invoice.amount_due!==amount||invoice.amount_remaining!==0||linked!==subId||idOf(invoice.customer)!==idOf(sub.customer)||invoice.lines?.has_more!==false||invoice.lines.data.length!==1||linePrice!==priceId||line.period?.end!==item.current_period_end)fail();
 const paid=await stripe.invoicePayments.list({invoice:invoiceId,status:'paid',limit:2});
 const payment=paid?.data?.[0],piId=idOf(payment?.payment?.payment_intent);
 if(paid?.has_more!==false||paid.data.length!==1||payment.status!=='paid'||payment.amount_paid!==amount||payment.currency!=='eur'||payment.payment?.type!=='payment_intent'||!piId)fail();
 const pi=await stripe.paymentIntents.retrieve(piId,{expand:['latest_charge']});
 const charge=pi?.latest_charge;
 if(pi?.id!==piId||pi.livemode!==true||pi.status!=='succeeded'||pi.amount_received!==amount||pi.currency!=='eur'||idOf(pi.customer)!==idOf(sub.customer)||typeof charge!=='object'||charge.livemode!==true||charge.paid!==true||charge.refunded!==false||charge.amount_refunded!==0||charge.disputed!==false)fail();
 return Object.freeze({owner_user_id:owner,sku,status:'active',currency:'eur',amount_cents:amount,subscription_id:subId,invoice_id:invoiceId,price_id:priceId,account_id:account,valid_until:item.current_period_end*1000});
}
