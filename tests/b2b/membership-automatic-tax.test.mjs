import {test} from 'node:test';
import assert from 'node:assert/strict';
import {membershipCheckoutParams,membershipPriceReady,membershipSessionUrl,normalizeMembershipAddress,createMembershipTaxCustomer} from '../../src/academy/membership.mjs';
import {checkoutVatMatches,invoiceVatMatches} from '../../core/commercial-vat.mjs';
import {membershipConfig} from '../../hostinger-membership.cjs';
const config={sku:'BUS-PRO',mode:'live',amount:2990,priceId:'price_real',account:'acct_real',origin:'https://daninihub.com',taxMode:'stripe_auto_de',vatPolicy:{country:'DE',rate:19,approved:true,checkoutAuthorized:true,registrationId:'taxreg_real'}};
const order={id:'11111111-1111-4111-8111-111111111111',ownerId:'22222222-2222-4222-8222-222222222222',sku:'BUS-PRO'};
const address={country:'DE',postal_code:'47051',line1:'Musterstraße 1',city:'Duisburg',confirmed:true};
const invoice={customer_address:{country:'DE'},total:2990,automatic_tax:{enabled:true,status:'complete'},total_taxes:[{amount:477,tax_behavior:'inclusive',taxability_reason:'standard_rated'}]};
test('automatic tax only with explicit release, registered country and approved seat count',()=>{
 const env={HOSTINGER_COMMERCE_DIRECT_LIVE_APPROVED:'true',HOSTINGER_COMMERCE_LIVE_ENABLED:'true',HOSTINGER_COMMERCE_PUBLIC_REGISTRATION_APPROVED:'true',HOSTINGER_COMMERCE_LEGAL_APPROVED:'true',HOSTINGER_RFQ_PUBLIC_ENABLED:'true',HOSTINGER_BUSINESS_PRO_STRIPE_LIVE_KEY:'sk_live_fixture',HOSTINGER_BUSINESS_PRO_STRIPE_LIVE_WEBHOOK_SECRET:'whsec_fixture',HOSTINGER_BUSINESS_PRO_STRIPE_LIVE_ACCOUNT:'acct_real',HOSTINGER_BUSINESS_PRO_STRIPE_LIVE_PRICE:'price_real',HOSTINGER_BUSINESS_PRO_LIVE_AMOUNT_CENTS:'2990',HOSTINGER_TEAM_STRIPE_LIVE_KEY:'sk_live_fixture',HOSTINGER_TEAM_STRIPE_LIVE_WEBHOOK_SECRET:'whsec_fixture',HOSTINGER_TEAM_STRIPE_LIVE_ACCOUNT:'acct_real',HOSTINGER_TEAM_STRIPE_LIVE_PRICE:'price_team',HOSTINGER_TEAM_LIVE_AMOUNT_CENTS:'7990',HOSTINGER_MEMBERSHIP_AUTO_TAX_LIVE_APPROVED:'true',HOSTINGER_MEMBERSHIP_STRIPE_TAX_REGISTRATION_ID:'taxreg_real',HOSTINGER_TEAM_APPROVED_SEATS:'5'};
 const ctx={production:true,hostname:'daninihub.com',origin:'https://daninihub.com'};
 assert.equal(membershipConfig(env,ctx).config.taxMode,'stripe_auto_de');assert.equal(membershipConfig(env,ctx,'TEAM').config.seats,5);
 assert.equal(membershipConfig({...env,HOSTINGER_MEMBERSHIP_AUTO_TAX_LIVE_APPROVED:'false'},ctx),null);assert.equal(membershipConfig({...env,HOSTINGER_TEAM_APPROVED_SEATS:'0'},ctx,'TEAM'),null);assert.equal(membershipConfig(env,{...ctx,hostname:'example.com'}),null);
});
test('validated domestic address, locked Stripe customer and exact VAT preview before checkout',async()=>{
 assert.throws(()=>normalizeMembershipAddress({...address,country:'RS'}));assert.throws(()=>normalizeMembershipAddress({...address,confirmed:false}));assert.throws(()=>normalizeMembershipAddress({...address,postal_code:'1'}));
 const customer={id:'cus_live_demo',livemode:true,address:normalizeMembershipAddress(address),metadata:{owner_id:order.ownerId,order_id:order.id,sku:config.sku}};
 let calls=0;const stripe={customers:{create:async(p,o)=>{calls++;assert.equal(p.tax.validate_location,'immediately');assert.equal(p.address.country,'DE');assert.match(o.idempotencyKey,/danini-membership-tax-customer/);return customer;},retrieve:async()=>customer},invoices:{createPreview:async(p)=>{assert.deepEqual(p.automatic_tax,{enabled:true});return invoice;}}};
 assert.equal(await createMembershipTaxCustomer(stripe,config,order,address),customer.id);
 await assert.rejects(createMembershipTaxCustomer(stripe,config,order,{...address,country:'FR'}));assert.equal(calls,1);
 stripe.invoices.createPreview=async()=>({...invoice,total_taxes:[]});await assert.rejects(createMembershipTaxCustomer(stripe,config,order,address));
 const p=membershipCheckoutParams(config,order,'de','hash',customer.id);assert.equal(p.customer,customer.id);assert.equal(p.customer_update.address,'never');assert.equal(p.automatic_tax.enabled,true);assert.equal(p.line_items[0].tax_rates,undefined);assert.equal(p.subscription_data.metadata.vat_customer,customer.id);assert.throws(()=>membershipCheckoutParams(config,order,'de','hash'));
 const s={id:'cs_live_demo',livemode:true,mode:'subscription',currency:'eur',amount_total:2990,automatic_tax:{enabled:true,status:'complete'},total_details:{amount_tax:477},metadata:p.metadata,client_reference_id:order.id,status:'open',payment_status:'unpaid',customer:customer.id,url:'https://checkout.stripe.com/c/pay/cs_live_demo'};
 assert.equal(membershipSessionUrl(s,config,order),s.url);assert.throws(()=>membershipSessionUrl({...s,customer:'cus_wrong'},config,order));assert.throws(()=>membershipSessionUrl({...s,total_details:{amount_tax:19}},config,order));
 assert.equal(checkoutVatMatches({...s,status:'complete',payment_status:'paid'},config,{completed:true}),true);
 assert.equal(checkoutVatMatches({...s,status:'complete',payment_status:'paid',total_details:{amount_tax:0}},config,{completed:true}),false);
 assert.equal(invoiceVatMatches(invoice,config),true);assert.equal(invoiceVatMatches({...invoice,customer_address:{country:'FR'}},config),false);assert.equal(invoiceVatMatches({...invoice,total_taxes:[]},config),false);
});
test('price readiness refuses missing or inactive German Tax registration',async()=>{
 const stripe={accounts:{retrieveCurrent:async()=>({id:config.account,charges_enabled:true})},prices:{retrieve:async()=>({id:config.priceId,active:true,livemode:true,currency:'eur',unit_amount:2990,tax_behavior:'unspecified',type:'recurring',recurring:{interval:'month',interval_count:1},metadata:{danini_sku:'BUS-PRO',environment:'live'}})},tax:{registrations:{retrieve:async()=>({id:'taxreg_real',livemode:true,status:'active',country:'DE'})},settings:{retrieve:async()=>({status:'active',head_office:{address:{country:'DE'}},defaults:{tax_behavior:'inferred_by_currency'}})}}};
 assert.equal(await membershipPriceReady(stripe,config),true);stripe.tax.registrations.retrieve=async()=>({id:'taxreg_real',livemode:true,status:'expired',country:'DE'});await assert.rejects(membershipPriceReady(stripe,config));
});
