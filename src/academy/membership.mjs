// Existing Academy principal; only provider-verified, unexpired membership records confer access.
// No client-selected plan, amount, seat count, or privilege. Existing free workspace unchanged.
import {checkoutVatParams,checkoutVatRateReady,checkoutVatMatches,invoiceVatMatches} from '../../core/commercial-vat.mjs';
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
 if(!skuSet.includes(sku)||config?.mode!=='live'||typeof order?.id!=='string'||!order.id||amount!==prices[sku]||!UUID.test(owner||'')||!/^sub_[A-Za-z0-9_]+$/.test(subId||'')||!/^price_[A-Za-z0-9_]+$/.test(priceId||'')||!/^acct_[A-Za-z0-9_]+$/.test(account||''))fail();
 const merchant=await stripe.accounts.retrieveCurrent();
 if(merchant?.id!==account||merchant.charges_enabled!==true)fail();
 const sub=await stripe.subscriptions.retrieve(subId,{expand:['items.data.price']});
 const item=sub?.items?.data?.[0],price=item?.price,invoiceId=idOf(sub?.latest_invoice);
 if(sub?.id!==subId||sub.livemode!==true||sub.status!=='active'||sub.pause_collection||sub.metadata?.owner_id!==owner||sub.metadata?.sku!==sku||sub.metadata?.order_id!==order.id||sub.items?.has_more!==false||sub.items.data.length!==1||item.quantity!==1||price?.id!==priceId||price.livemode!==true||price.currency!=='eur'||price.unit_amount!==amount||price.recurring?.interval!=='month'||price.recurring.interval_count!==1||!Number.isSafeInteger(item.current_period_end)||item.current_period_end*1000<=now||!/^in_[A-Za-z0-9_]+$/.test(invoiceId||''))fail();
 if(config.taxMode==='stripe_auto_de'){
  if(sub.automatic_tax?.enabled!==true||sub.metadata?.vat_country!=='DE'||sub.metadata?.vat_customer!==idOf(sub.customer))fail();
  await verifyMembershipTaxCustomer(stripe,config,order,idOf(sub.customer));
 }
 const invoice=await stripe.invoices.retrieve(invoiceId);
 const linked=idOf(invoice?.parent?.subscription_details?.subscription)||idOf(invoice?.subscription);
 const line=invoice?.lines?.data?.[0],linePrice=line?.pricing?.price_details?.price||idOf(line?.price);
 if(invoice?.id!==invoiceId||invoice.livemode!==true||invoice.status!=='paid'||invoice.currency!=='eur'||invoice.amount_paid!==amount||invoice.amount_due!==amount||invoice.amount_remaining!==0||!invoiceVatMatches(invoice,config)||linked!==subId||idOf(invoice.customer)!==idOf(sub.customer)||invoice.lines?.has_more!==false||invoice.lines.data.length!==1||linePrice!==priceId||line.period?.end!==item.current_period_end)fail();
 const paid=await stripe.invoicePayments.list({invoice:invoiceId,status:'paid',limit:2});
 const payment=paid?.data?.[0],piId=idOf(payment?.payment?.payment_intent);
 if(paid?.has_more!==false||paid.data.length!==1||payment.status!=='paid'||payment.amount_paid!==amount||payment.currency!=='eur'||payment.payment?.type!=='payment_intent'||!piId)fail();
 const pi=await stripe.paymentIntents.retrieve(piId,{expand:['latest_charge']});
 const charge=pi?.latest_charge;
 if(pi?.id!==piId||pi.livemode!==true||pi.status!=='succeeded'||pi.amount_received!==amount||pi.currency!=='eur'||idOf(pi.customer)!==idOf(sub.customer)||typeof charge!=='object'||charge.livemode!==true||charge.paid!==true||charge.refunded!==false||charge.amount_refunded!==0||charge.disputed!==false)fail();
 return Object.freeze({owner_user_id:owner,sku,status:'active',currency:'eur',amount_cents:amount,subscription_id:subId,invoice_id:invoiceId,price_id:priceId,account_id:account,valid_until:item.current_period_end*1000});
}

export function membershipCheckoutParams(config,order,language,contractHash,customerId){
 if(config?.mode!=='live'||!skuSet.includes(config.sku)||config.amount!==prices[config.sku]||config.origin!=='https://daninihub.com'||!UUID.test(order?.ownerId||'')||!UUID.test(order?.id||'')||!['de','sr'].includes(language))fail();
 const automatic=config.taxMode==='stripe_auto_de';
 if(automatic&&!/^cus_[A-Za-z0-9_]+$/.test(customerId||''))fail();
 const metadata={owner_id:order.ownerId,order_id:order.id,sku:config.sku,...(automatic?{vat_customer:customerId,vat_country:'DE'}:{}),...(contractHash?{contract_snapshot:contractHash,contract_language:language}:{})};
 const page=config.origin+'/'+language+'/wissen/produkte/',anchor=config.sku==='TEAM'?'#team-membership':'#office-membership';
 return {mode:'subscription',...checkoutVatParams(config),...(automatic?{customer:customerId,customer_update:{address:'never',name:'auto'}}:{}),payment_method_types:['card'],locale:language==='de'?'de':'auto',client_reference_id:order.id,metadata,subscription_data:{metadata},consent_collection:{terms_of_service:'required'},success_url:page+'?membership_order='+order.id+anchor,cancel_url:page+anchor};
}
export async function membershipPriceReady(stripe,c){
 const [account,p]=await Promise.all([stripe.accounts.retrieveCurrent(),stripe.prices.retrieve(c.priceId)]);
 await checkoutVatRateReady(stripe,c);
 return account?.id===c.account&&account.charges_enabled===true&&p?.id===c.priceId&&p.active===true&&p.livemode===true&&p.currency==='eur'&&p.unit_amount===c.amount&&p.tax_behavior==='unspecified'&&p.type==='recurring'&&p.recurring?.interval==='month'&&p.recurring.interval_count===1&&p.metadata?.danini_sku===c.sku&&p.metadata?.environment==='live';
}
export function normalizeMembershipAddress(value){
 if(!value||value.country!=='DE'||value.confirmed!==true||typeof value.postal_code!=='string'||!/^\d{5}$/.test(value.postal_code.trim()))throw Error('invalid_input');
 const clean=x=>typeof x==='string'&&x.trim().length>=2&&x.trim().length<=100&&!/[\x00-\x1f\x7f]/.test(x)?x.trim():null;
 const line1=clean(value.line1),city=clean(value.city);
 if(!line1||!city)throw Error('invalid_input');
 return {country:'DE',postal_code:value.postal_code.trim(),line1,city};
}
export async function verifyMembershipTaxCustomer(stripe,c,o,id){
 if(!/^cus_[A-Za-z0-9_]+$/.test(id||''))fail();
 const customer=await stripe.customers.retrieve(id);
 if(customer?.id!==id||customer.deleted||customer.livemode!==true||customer.address?.country!=='DE'||customer.metadata?.owner_id!==o.ownerId||customer.metadata?.order_id!==o.id||customer.metadata?.sku!==c.sku)fail();
 return customer;
}
export async function createMembershipTaxCustomer(stripe,c,o,address){
 const normalized=normalizeMembershipAddress(address);
 const customer=await stripe.customers.create({address:normalized,metadata:{owner_id:o.ownerId,order_id:o.id,sku:c.sku},tax:{validate_location:'immediately'}},{idempotencyKey:'danini-membership-tax-customer:'+c.sku+':'+o.id});
 const verified=await verifyMembershipTaxCustomer(stripe,c,o,customer?.id);
 if(['line1','city','postal_code','country'].some(k=>verified.address[k]!==normalized[k]))fail();
 // Preview is not an invoice or charge. Refuse to expose checkout if tax or gross price differs.
 const preview=await stripe.invoices.createPreview({customer:customer.id,automatic_tax:{enabled:true},subscription_details:{items:[{price:c.priceId,quantity:1}]}});
 if(!invoiceVatMatches(preview,c))fail();
 return customer.id;
}
function sessionMatches(s,c,o){
 if(c.taxMode==='stripe_auto_de'&&(s?.metadata?.vat_country!=='DE'||!/^cus_[A-Za-z0-9_]+$/.test(s.metadata?.vat_customer||'')||idOf(s.customer)!==s.metadata.vat_customer))return false;
 return s?.livemode===true&&s.mode==='subscription'&&s.currency==='eur'&&s.amount_total===c.amount&&checkoutVatMatches(s,c,{completed:s.status==='complete'})&&s.metadata?.owner_id===o.ownerId&&s.metadata?.sku===c.sku&&s.metadata?.order_id===o.id&&s.client_reference_id===o.id&&/^cs_live_[A-Za-z0-9_]+$/.test(s.id||'');
}
export function membershipSessionUrl(s,c,o){
 if(!sessionMatches(s,c,o)||s.status!=='open'||s.payment_status!=='unpaid')fail();
 const url=new URL(s.url);
 if(url.origin!=='https://checkout.stripe.com'||url.username||url.password||!['/c/pay/'+s.id,'/g/pay/'+s.id].includes(url.pathname))fail();
 return url.href;
}
export async function completeMembershipSession(stripe,c,o,sessionId,now=Date.now()){
 if(!/^cs_live_[A-Za-z0-9_]+$/.test(sessionId||''))fail();
 const s=await stripe.checkout.sessions.retrieve(sessionId);
 if(!sessionMatches(s,c,o)||s.id!==sessionId||s.status!=='complete'||s.payment_status!=='paid'||s.consent?.terms_of_service!=='accepted')fail();
 const subscriptionId=idOf(s.subscription);
 return verifyMembershipPurchase(stripe,c,{...o,subscriptionId},now);
}

// A replacement is allowed only after the provider confirms the previous
// session or subscription is terminal. A timeout, unpaid invoice or unknown state
// is never evidence that a replacement is safe.
export async function membershipCanReplace(stripe,c,o){
 if(!o?.sessionId||o.sku!==c.sku)return false;
 const s=await stripe.checkout.sessions.retrieve(o.sessionId);
 if(!sessionMatches(s,c,o)||s.id!==o.sessionId)return false;
 if(s.status==='expired'&&!o.subscriptionId&&!s.subscription&&s.payment_status==='unpaid')return true;
 const subId=idOf(s.subscription);
 if(s.status!=='complete'||!/^sub_[A-Za-z0-9_]+$/.test(subId||'')||(o.subscriptionId&&subId!==o.subscriptionId))return false;
 const sub=await stripe.subscriptions.retrieve(subId);
 return sub?.id===subId&&sub.livemode===true&&sub.metadata?.owner_id===o.ownerId&&sub.metadata?.sku===c.sku&&sub.metadata?.order_id===o.id&&['canceled','incomplete_expired'].includes(sub.status);
}

// Existing Academy MySQL database, no second identity or checkout service.
async function transaction(pool,fn){const c=await pool.getConnection();try{await c.beginTransaction();const value=await fn(c);await c.commit();return value;}catch(e){try{await c.rollback()}catch{}throw e;}finally{c.release();}}
const asOrder=r=>r?{id:r.id,ownerId:r.owner_user_id,sku:r.sku,state:r.state,sessionId:r.session_id,subscriptionId:r.subscription_id,createdAt:Number(r.created_at)}:null;
export function membershipStore(pool,config,confirmation){
 const read=async(c,owner,lock=false)=>{const [rows]=await c.execute('SELECT * FROM academy_membership_orders WHERE owner_user_id=? AND sku=? AND state<>? ORDER BY created_at DESC LIMIT 1'+(lock?' FOR UPDATE':''),[owner,config.sku,'retired']);return asOrder(rows[0]);};
 return {
  async prepareContract(o,language){if(!confirmation)throw Error('contract_confirmation_required');return confirmation.prepare({...o,amount:config.amount,language,seats:config.seats});},
  async confirmContract(o,stripe){if(!confirmation)throw Error('contract_confirmation_required');const s=await stripe.checkout.sessions.retrieve(o.sessionId);if(!sessionMatches(s,config,o)||s.id!==o.sessionId||s.status!=='complete'||s.payment_status!=='paid'||s.consent?.terms_of_service!=='accepted')fail();return confirmation.confirm({...o,amount:config.amount,language:s.metadata?.contract_language},{sessionId:s.id,snapshotHash:s.metadata?.contract_snapshot,termsAccepted:true,email:s.customer_details?.email,paidAt:Date.now()});},
  async cancelMembership(o,stripe){if(!confirmation?.settlement)throw Error('settlement_unverified');return confirmation.settlement.cancellation(stripe,config,o,{allowRequest:true});},
  async confirmCanceled(o,stripe){if(!confirmation?.settlement)throw Error('settlement_unverified');return confirmation.settlement.cancellation(stripe,config,o);},
  async refundNotice(o,stripe,charge,intent,amount){if(!confirmation?.settlement)throw Error('settlement_unverified');return confirmation.settlement.refunds(stripe,config,o,charge,intent,amount);},
  async read(owner){return read(pool,owner);},
  async byId(id){const [rows]=await pool.execute('SELECT * FROM academy_membership_orders WHERE id=? AND sku=?',[id,config.sku]);return asOrder(rows[0]);},
  async bySubscription(id){const [rows]=await pool.execute('SELECT * FROM academy_membership_orders WHERE subscription_id=? AND sku=?',[id,config.sku]);return asOrder(rows[0]);},
  async reserve(owner,replacedId=null){return transaction(pool,async c=>{const [users]=await c.execute('SELECT id FROM academy_users WHERE id=? FOR UPDATE',[owner]);if(users.length!==1)fail();const existing=await read(c,owner,true);if(existing&&existing.id!==replacedId)return existing;if(existing){await c.execute('UPDATE academy_membership_orders SET state=? WHERE id=?',['retired',existing.id]);if(existing.subscriptionId)await c.execute('DELETE FROM academy_memberships WHERE owner_user_id=? AND sku=? AND subscription_id=?',[owner,config.sku,existing.subscriptionId]);}const id=crypto.randomUUID(),now=Date.now();await c.execute('INSERT INTO academy_membership_orders(id,owner_user_id,sku,created_at,state) VALUES (?,?,?,?,?)',[id,owner,config.sku,now,'pending']);return {id,ownerId:owner,sku:config.sku,state:'pending',sessionId:null,subscriptionId:null,createdAt:now};});},
  async bindSession(o,sessionId){return transaction(pool,async c=>{const r=await read(c,o.ownerId,true);if(r?.id!==o.id||(r.sessionId&&r.sessionId!==sessionId))fail();await c.execute('UPDATE academy_membership_orders SET session_id=? WHERE id=?',[sessionId,o.id]);});},
  async grant(o,proof){return transaction(pool,async c=>{const r=await read(c,o.ownerId,true);if(r?.id!==o.id||!r.sessionId||r.sessionId!==o.sessionId||(r.subscriptionId&&r.subscriptionId!==proof.subscription_id)||proof.owner_user_id!==o.ownerId||proof.sku!==config.sku||proof.price_id!==config.priceId||proof.account_id!==config.account)fail();const [bound]=await c.execute('SELECT owner_user_id,sku,subscription_id FROM academy_memberships WHERE subscription_id=? OR (owner_user_id=? AND sku=?) FOR UPDATE',[proof.subscription_id,o.ownerId,config.sku]);if(bound.some(x=>x.owner_user_id!==o.ownerId||x.sku!==config.sku||x.subscription_id!==proof.subscription_id))fail();await c.execute('INSERT INTO academy_memberships(owner_user_id,sku,status,currency,amount_cents,subscription_id,invoice_id,price_id,account_id,valid_until) VALUES (?,?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE status=VALUES(status),invoice_id=VALUES(invoice_id),valid_until=VALUES(valid_until)',[proof.owner_user_id,proof.sku,proof.status,proof.currency,proof.amount_cents,proof.subscription_id,proof.invoice_id,proof.price_id,proof.account_id,proof.valid_until]);await c.execute('UPDATE academy_membership_orders SET subscription_id=?,state=? WHERE id=?',[proof.subscription_id,'active',o.id]);});},
  async revoke(o){return transaction(pool,async c=>{const r=await read(c,o.ownerId,true);if(r?.id!==o.id)return;await c.execute('UPDATE academy_memberships SET status=? WHERE owner_user_id=? AND sku=? AND subscription_id=?',['revoked',o.ownerId,config.sku,r.subscriptionId]);});}
 };
}
