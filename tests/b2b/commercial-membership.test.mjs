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
