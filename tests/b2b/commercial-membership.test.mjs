import {test} from 'node:test';
import assert from 'node:assert/strict';
import {membershipStatus,activeMembership} from '../../src/academy/membership.mjs';
import {academyTableScope} from '../../hostinger-academy-db.cjs';
const actor={authenticated:true,userId:'11111111-1111-4111-8111-111111111111'},now=1700000000000;
const row={sku:'BUS-PRO',status:'active',currency:'eur',amount_cents:2990,subscription_id:'sub_real',invoice_id:'in_real',price_id:'price_real',account_id:'acct_real',valid_until:now+1000};
test('membership grants only exact current paid plan; wrong price, expired, unpaid and refund fail closed',()=>{
 assert.equal(membershipStatus(row,'BUS-PRO',now),true);
 for(const p of [{status:'revoked'},{status:'past_due'},{status:'trialing'},{valid_until:now},{amount_cents:1},{invoice_id:''},{sku:'TEAM'}])assert.equal(membershipStatus({...row,...p},'BUS-PRO',now),false);
 assert.equal(membershipStatus({...row,sku:'TEAM',amount_cents:7990},'TEAM',now),true);
});
test('existing verified user must own the subscription and match configured provider account and price',async()=>{
 const db={prepare(q){assert.match(q,/WHERE owner_user_id=\? AND sku=\?/);return{bind(owner,sku){return{async first(){return owner===actor.userId&&sku==='BUS-PRO'?row:null}}}}}};
 assert.equal(await activeMembership(db,actor,'BUS-PRO','price_real','acct_real',now),true);
 for(const [a,sku,price,account] of [[{...actor,userId:'22222222-2222-4222-8222-222222222222'},'BUS-PRO','price_real','acct_real'],[actor,'BUS-PRO','price_wrong','acct_real'],[actor,'BUS-PRO','price_real','acct_wrong'],[actor,'TEAM','price_real','acct_real'],[{...actor,authenticated:false},'BUS-PRO','price_real','acct_real']])assert.equal(await activeMembership(db,a,sku,price,account,now),false);
});
test('production membership tables remain physically isolated from test',async()=>{
 const seen=[];await academyTableScope({async execute(q){seen.push(q)}},true).execute('SELECT * FROM academy_memberships JOIN academy_users ON 1=1');assert.match(seen[0],/danini_public_academy_memberships/);assert.match(seen[0],/danini_public_academy_users/);
});
test('recurring entitlement requires real provider proof of current paid unreversed invoice',async()=>{
 const {verifyMembershipPurchase}=await import('../../src/academy/membership.mjs');
 const end=now/1000+1000,config={sku:'BUS-PRO',amount:2990,priceId:'price_real',account:'acct_real',mode:'live'};
 const order={id:'order_real',ownerId:actor.userId,subscriptionId:'sub_real'};
 const fixture=()=>{
 const sub={id:'sub_real',livemode:true,status:'active',customer:'cus_real',metadata:{owner_id:actor.userId,sku:'BUS-PRO',order_id:order.id},latest_invoice:'in_real',items:{has_more:false,data:[{quantity:1,current_period_end:end,price:{id:'price_real',livemode:true,currency:'eur',unit_amount:2990,recurring:{interval:'month',interval_count:1}}}]}};
 const invoice={id:'in_real',livemode:true,status:'paid',currency:'eur',amount_paid:2990,amount_due:2990,amount_remaining:0,parent:{subscription_details:{subscription:'sub_real'}},customer:'cus_real',lines:{has_more:false,data:[{pricing:{price_details:{price:'price_real'}},period:{end}}]}};
 const ip={has_more:false,data:[{status:'paid',currency:'eur',amount_paid:2990,payment:{type:'payment_intent',payment_intent:'pi_real'}}]};
 const pi={id:'pi_real',livemode:true,status:'succeeded',amount_received:2990,currency:'eur',customer:'cus_real',latest_charge:{livemode:true,paid:true,refunded:false,amount_refunded:0,disputed:false}};
 const client={accounts:{retrieveCurrent:async()=>({id:'acct_real',charges_enabled:true})},subscriptions:{retrieve:async()=>sub},invoices:{retrieve:async()=>invoice},invoicePayments:{list:async()=>ip},paymentIntents:{retrieve:async()=>pi}};
 return {sub,invoice,ip,pi,client};
 };
 assert.equal((await verifyMembershipPurchase(fixture().client,config,order,now)).valid_until,end*1000);
 for(const mutate of [f=>f.sub.status='past_due',f=>f.sub.metadata.owner_id='other',f=>f.invoice.amount_paid=0,f=>f.invoice.lines.data[0].period.end=0,f=>f.ip.data[0].payment.type='payment_record',f=>f.pi.latest_charge.amount_refunded=1,f=>f.pi.latest_charge.disputed=true,f=>f.sub.items.data[0].price.unit_amount=1]){
 const f=fixture();mutate(f);await assert.rejects(verifyMembershipPurchase(f.client,config,order,now),/membership_payment_unverified/);
 }
});
test('Office recurring checkout binds authenticated order, price, locale and validated Stripe destination',async()=>{
 const {membershipCheckoutParams,membershipSessionUrl,membershipPriceReady}=await import('../../src/academy/membership.mjs');
 const {officeConfig}=await import('../../hostinger-membership.cjs');
 const origin='https://daninihub.com',ctx={production:true,hostname:'daninihub.com',origin};
 const env={HOSTINGER_COMMERCE_LIVE_ENABLED:'true',HOSTINGER_COMMERCE_PUBLIC_REGISTRATION_APPROVED:'true',HOSTINGER_COMMERCE_LEGAL_APPROVED:'true',HOSTINGER_BUSINESS_PRO_LIVE_APPROVED:'true',HOSTINGER_BUSINESS_PRO_LIVE_TAX_APPROVED:'true',HOSTINGER_BUSINESS_PRO_LIVE_TAX_MODE:'none',HOSTINGER_BUSINESS_PRO_DELIVERY_APPROVED:'true',HOSTINGER_RFQ_PUBLIC_ENABLED:'true',HOSTINGER_BUSINESS_PRO_STRIPE_LIVE_KEY:'sk_live_fixture',HOSTINGER_BUSINESS_PRO_STRIPE_LIVE_WEBHOOK_SECRET:'whsec_fixture',HOSTINGER_BUSINESS_PRO_STRIPE_LIVE_ACCOUNT:'acct_real',HOSTINGER_BUSINESS_PRO_STRIPE_LIVE_PRICE:'price_real',HOSTINGER_BUSINESS_PRO_LIVE_AMOUNT_CENTS:'2990'};
 const c=officeConfig(env,ctx).config,o={id:actor.userId,ownerId:actor.userId,sku:'BUS-PRO'};
 for(const v of [{HOSTINGER_BUSINESS_PRO_DELIVERY_APPROVED:'false'},{HOSTINGER_BUSINESS_PRO_LIVE_AMOUNT_CENTS:'1'},{HOSTINGER_BUSINESS_PRO_STRIPE_LIVE_KEY:'sk_test_example'}])assert.equal(officeConfig({...env,...v},ctx),null);
 assert.equal(officeConfig(env,{...ctx,hostname:'example.invalid'}),null);
 const p=membershipCheckoutParams(c,o,'sr');assert.equal(p.mode,'subscription');assert.deepEqual(p.line_items,[{price:'price_real',quantity:1}]);assert.match(p.success_url,/\/sr\/wissen\/produkte\//);assert.equal(p.subscription_data.metadata.owner_id,actor.userId);
 const stripe={accounts:{retrieveCurrent:async()=>({id:c.account,charges_enabled:true})},prices:{retrieve:async()=>({id:c.priceId,active:true,livemode:true,currency:'eur',unit_amount:2990,tax_behavior:'unspecified',type:'recurring',recurring:{interval:'month',interval_count:1},metadata:{danini_sku:c.sku,environment:'live'}})}};
 assert.equal(await membershipPriceReady(stripe,c),true);
 const s={id:'cs_live_example',livemode:true,mode:'subscription',currency:'eur',amount_total:2990,automatic_tax:{enabled:false},total_details:{amount_tax:0},metadata:p.metadata,client_reference_id:o.id,status:'open',payment_status:'unpaid',url:'https://checkout.stripe.com/c/pay/cs_live_example'};
 assert.equal(membershipSessionUrl(s,c,o),s.url);assert.throws(()=>membershipSessionUrl({...s,url:'https://evil.invalid/c/pay/cs_live_example'},c,o));assert.throws(()=>membershipSessionUrl({...s,livemode:false},c,o));
 const {officeOffer,officeCheckoutUrl}=await import('../../src/lib/office-membership-client.mjs');assert.equal(officeOffer({enabled:true,mode:'live',sku:'BUS-PRO',amount:2990,currency:'eur',interval:'month'}),true);assert.equal(officeOffer({enabled:true,mode:'live',sku:'TEAM',amount:2990,currency:'eur',interval:'month'}),false);assert.equal(officeCheckoutUrl({url:s.url}),s.url);assert.throws(()=>officeCheckoutUrl({url:'https://checkout.stripe.com/c/pay/cs_test_example'}));
});
test('expired checkout or terminated subscription can be replaced; unverified, active, unpaid or mismatched orders cannot',async()=>{
 const {membershipCanReplace}=await import('../../src/academy/membership.mjs');
 const c={sku:'TEAM',amount:7990},o={id:'order_real',ownerId:actor.userId,sku:'TEAM',sessionId:'cs_live_example',subscriptionId:null};
 const s={id:o.sessionId,livemode:true,mode:'subscription',currency:'eur',amount_total:7990,automatic_tax:{enabled:false},total_details:{amount_tax:0},metadata:{owner_id:o.ownerId,sku:o.sku,order_id:o.id},client_reference_id:o.id,status:'expired',payment_status:'unpaid',subscription:null};
 const sub={id:'sub_real',livemode:true,status:'canceled',metadata:s.metadata};
 const stripe={checkout:{sessions:{retrieve:async()=>s}},subscriptions:{retrieve:async()=>sub}};
 assert.equal(await membershipCanReplace(stripe,c,o),true);
 s.status='open';assert.equal(await membershipCanReplace(stripe,c,o),false);
 s.status='complete';s.subscription=sub.id;s.payment_status='paid';
 const paid={...o,subscriptionId:sub.id};
 assert.equal(await membershipCanReplace(stripe,c,paid),true);
 assert.equal(await membershipCanReplace(stripe,c,o),true); // prior webhook may never have bound the subscription
 for(const status of ['active','past_due','incomplete','unpaid']){sub.status=status;assert.equal(await membershipCanReplace(stripe,c,paid),false)}
 sub.status='canceled';s.metadata={...s.metadata,owner_id:'other'};assert.equal(await membershipCanReplace(stripe,c,paid),false);
});
