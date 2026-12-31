import test from 'node:test';
import assert from 'node:assert/strict';
import { publicOffer, fetchPublicOffer, displayOfferPrice, catalogPrice, APPROVED_CATALOG_PRICES } from '../../src/lib/public-product-offer.mjs';

const ready={enabled:true,mode:'live',sku:'ACADEMY-STARTER',amount:2400,currency:'eur'};
test('exact product and LIVE are mandatory; no test quote is exposed',()=>{
 assert.deepEqual(publicOffer('ACADEMY-STARTER',ready),{sku:'ACADEMY-STARTER',amount:2400,currency:'eur'});
 for(const payload of [{...ready,mode:'sandbox'},{...ready,enabled:false},{...ready,sku:'RFQ-10'},{...ready,amount:0},{...ready,amount:2300},{...ready,amount:2400.5},{...ready,amount:'2400'},{...ready,currency:'usd'},null])assert.equal(publicOffer('ACADEMY-STARTER',payload),null);
 assert.equal(publicOffer('ENTRY', {...ready,sku:'ENTRY'}),null);
});
test('read-only public config uses explicit same-origin endpoint; no ready state on failure',async()=>{
 let seen;
 const fetcher=async (path,options)=>{seen={path,options};return {ok:true,json:async()=>({...ready,sku:'RFQ-10',amount:1990})}};
 assert.deepEqual(await fetchPublicOffer('RFQ-10',fetcher),{sku:'RFQ-10',amount:1990,currency:'eur'});
 assert.equal(seen.path,'/api/academy/rfq-credit/public-config');
 assert.equal(seen.options.cache,'no-store');
 assert.equal(seen.options.redirect,'error');
 assert.equal(seen.options.credentials,'omit');
 assert.equal(await fetchPublicOffer('RFQ-10',async()=>({ok:false})),null);
 assert.equal(await fetchPublicOffer('RFQ-10',async()=>{throw Error('offline')}),null);
 assert.equal(await fetchPublicOffer('ENTRY',()=>{throw Error('must not fetch')}),null);
});
test('DE/SR catalog prices are approved, independent from checkout availability',()=>{
 for(const lang of ['de','sr'])assert.match(displayOfferPrice(lang,publicOffer('ACADEMY-STARTER',ready)),/24,00/);
 assert.equal(displayOfferPrice('de',null),'');
 assert.deepEqual(APPROVED_CATALOG_PRICES,{'AUTO-CHECK':2900,'RFQ-10':1990,'ACADEMY-STARTER':2400,'BUS-PRO':2990,'TEAM':7990,'AUTO-KIT-SR':990,'AUTO-KIT-DE':1990,'DPL-SR':2900});
 for(const [sku,amount] of Object.entries(APPROVED_CATALOG_PRICES))for(const lang of ['de','sr'])assert.ok(catalogPrice(lang,sku).includes((amount/100).toFixed(2).replace('.',',')));
 assert.equal(publicOffer('RFQ-10',{...ready,sku:'RFQ-10',amount:1234}),null);
 assert.equal(catalogPrice('sr','ENTRY'),'');
});
test('bilingual sales surfaces link correct checkout and approved price',async()=>{
 const {readFileSync}=await import('node:fs');
 const files=['src/pages/[locale]/akademija/starter-pack/index.astro','src/components/BusinessLanding.astro','src/pages/[locale]/wissen/produkte/index.astro'];
 const read=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
 const [starter,business,catalog]=files.map(read);
 assert.match(starter,/sku="ACADEMY-STARTER" href="#starter-pack-sandbox"/);
 assert.match(business,/id="rfq-manager"/);
 assert.match(business,/sku="RFQ-10" href="#rfq-credit-sandbox"/);
 assert.match(catalog,/business\/#rfq-manager/);
 for(const p of [starter,business,catalog])assert.doesNotMatch(p,/\b12[,.]34\s*€/);
 const gate=read('src/components/PublicProductOffer.astro');assert.match(gate,/data-catalog-price/);assert.match(gate,/data-offer-live hidden/);
 const home=read('src/components/Home.astro');assert.match(home,/id="autocheck-purchase"/);assert.match(home,/sku="AUTO-CHECK" href="#autocheck-sandbox"/);
 const {offerDraft}=await import('../../src/lib/offer-draft.mjs');
 assert.match(offerDraft("CNC-Halter","100","4,80","25",{destination:"Essen",requestedDate:"Freitag"}).total,/505,00/);
 assert.match(offerDraft("CNC-Halter","100","","0",{requestedDate:"Freitag"}).text,/Lieferort/);
});

test('AUTO-CHECK accepts only an exact approved LIVE 29 EUR amount and exposes its own endpoint',async()=>{
 const live={enabled:true,mode:'live',sku:'AUTO-CHECK',amount:2900,amountCents:2900,currency:'eur'};
 assert.deepEqual(publicOffer('AUTO-CHECK',live),{sku:'AUTO-CHECK',amount:2900,currency:'eur'});
 for(const payload of [{...live,mode:'test'},{...live,amount:1990,amountCents:1234},{...live,amountCents:1},{...live,sku:'RFQ-10'},{...live,enabled:false}])assert.equal(publicOffer('AUTO-CHECK',payload),null);
 let target;
 assert.deepEqual(await fetchPublicOffer('AUTO-CHECK',async(path)=>{target=path;return{ok:true,json:async()=>live}}),{sku:'AUTO-CHECK',amount:2900,currency:'eur'});
 assert.equal(target,'/api/academy/autocheck/public-config');
});
test('catalog highlights all three single-purchase packages and account choices before free tools',async()=>{
 const {readFileSync}=await import('node:fs');
 const p=readFileSync(new URL('../../src/pages/[locale]/wissen/produkte/index.astro',import.meta.url),'utf8');
 for(const id of ['id="autocheck-package"','id="starter-pack"','id="rfq-package"','id="membership"']){
  assert.ok(p.includes(id),id);assert.ok(p.indexOf(id)<p.indexOf('id="available"'),id);
 }
 assert.match(p,/sku="AUTO-CHECK" href=\{root\+"auto-check\/#autocheck-purchase"\}/);
 assert.match(p,/Business Office Pro/);assert.match(p,/DANINI Team/);assert.match(p,/catalogPrice\(locale,"BUS-PRO"\)/);assert.match(p,/catalogPrice\(locale,"TEAM"\)/);
 assert.match(p,/<OfficeMembership locale=\{locale\}\/>/);
 assert.match(p,/<OfficeMembership locale=\{locale\} sku="TEAM"\/>/);
 const member=readFileSync(new URL('../../src/components/OfficeMembership.astro',import.meta.url),'utf8');
 assert.match(member,/data-office-unavailable/);assert.match(member,/Keine Abbuchung/);assert.match(member,/Nema naplate/);
 assert.match(member,/data-office-ready hidden/);assert.match(member,/data-office-checkout hidden/);
 const {officeOffer}=await import('../../src/lib/office-membership-client.mjs');
 for(const [sku,amount] of [['BUS-PRO',2990],['TEAM',7990]]){
  const live={enabled:true,mode:'live',sku,amount,currency:'eur',interval:'month'};
  assert.equal(officeOffer(live,sku),true);
  for(const payload of [{...live,enabled:false},{...live,mode:'test'},{...live,amount:0},{...live,sku:'RFQ-10'},{...live,interval:'year'},null])assert.equal(officeOffer(payload,sku),false);
 }
 assert.match(p,/akademija\/builder\/#account/);
 assert.match(p,/Einzelkauf ohne Abonnement/);
 assert.match(p,/Jednokratna kupovina bez pretplate/);
});

test('visible AUTO-CHECK offer and protected order panel share one anonymous page probe',async()=>{
 const original=globalThis.fetch;let requests=0;
 try{
  globalThis.fetch=async(path,options)=>{requests++;assert.equal(path,'/api/academy/autocheck/public-config');assert.equal(options.credentials,'omit');return {ok:true,json:async()=>({enabled:true,mode:'live',sku:'AUTO-CHECK',amount:2900,amountCents:2900,currency:'eur'})}};
  const module=await import('../../src/lib/public-product-offer.mjs?single-probe-regression');
  const [a,b]=await Promise.all([module.fetchPublicOffer('AUTO-CHECK'),module.fetchPublicOffer('AUTO-CHECK')]);
  assert.deepEqual(a,{sku:'AUTO-CHECK',amount:2900,currency:'eur'});assert.deepEqual(a,b);assert.equal(requests,1);
 }finally{globalThis.fetch=original;}
});

test('paid ZIP packages are bound to their own SKU, live amount and delivery identity',async()=>{
 const {staticPackage,starterPackPrepared,validateStarterPackPrepared,sandboxProductPolicy,readStarterPackZip}=await import('../../core/academy-starter-pack.mjs');
 const actor={authenticated:true,userId:'12345678-1234-4234-8123-123456789abc'};
 const products={'AUTO-KIT-SR':[990,'auto-kit-sr'],'AUTO-KIT-DE':[1990,'auto-kit-de'],'DPL-SR':[2900,'digitalna-prodaja-lokacije']};
 const ids=new Set();
 for(const [sku,[amount,slug]] of Object.entries(products)){
  const cfg={sku,amount,mode:'live',production:true,liveApproved:true,taxMode:'none',taxApproved:true};
  assert.deepEqual(sandboxProductPolicy(cfg),{sku,amount});
  assert.throws(()=>sandboxProductPolicy({...cfg,amount:1}));
  assert.throws(()=>sandboxProductPolicy({...cfg,liveApproved:false}));
  const prep=starterPackPrepared(actor,'sr',sku);ids.add(prep.id);
  assert.equal(staticPackage(sku).slug,slug);validateStarterPackPrepared(actor,prep,sku);
  assert.throws(()=>validateStarterPackPrepared(actor,prep,'ACADEMY-STARTER'));
  await assert.rejects(readStarterPackZip('/nonexistent/paid-file.zip',sku),{code:'package_unavailable'});
  const data={enabled:true,mode:'live',sku,amount,currency:'eur'};
  let target;assert.deepEqual(await fetchPublicOffer(sku,async path=>{target=path;return{ok:true,json:async()=>data}}),{sku,amount,currency:'eur'});
  assert.equal(target,'/api/academy/'+slug+'/public-config');
  assert.equal(publicOffer(sku,{...data,amount:1}),null);
  assert.equal(publicOffer(sku,{...data,sku:'ACADEMY-STARTER'}),null);
 }
 assert.equal(ids.size,3);
});

test('transient read failure recovers without changing price or exposing checkout on wrong data',async()=>{
 const {fetchCommercePublicConfig,fetchPublicOfferConfig}=await import('../../src/lib/public-product-offer.mjs');
 let count=0;
 const result=await fetchPublicOfferConfig('RFQ-10',async()=>{count++;if(count===1)return {ok:false,status:503};return {ok:true,json:async()=>({...ready,sku:'RFQ-10',amount:1990,billingCountry:'DE',paymentAuthorization:'manual'})};});
 assert.equal(count,2);assert.equal(result.amount,1990);assert.equal(result.paymentAuthorization,'manual');
 count=0;assert.equal(await fetchPublicOfferConfig('RFQ-10',async()=>{count++;return {ok:true,json:async()=>({...ready,sku:'RFQ-10',amount:1})}}),null);assert.equal(count,1);
 count=0;assert.equal(await fetchPublicOfferConfig('RFQ-10',async()=>{count++;return {ok:false,status:404}}),null);assert.equal(count,1);
 for(const sku of ['BUS-PRO','TEAM']){
  const {officeOffer}=await import('../../src/lib/office-membership-client.mjs');
  count=0;const p=await fetchCommercePublicConfig('/api/academy/'+(sku==='TEAM'?'team':'office')+'-membership/public-config',data=>officeOffer(data,sku),async(_path,options)=>{assert.equal(options.credentials,'omit');assert.ok(options.signal);count++;if(count===1)throw Error('temporary connection failure');return {ok:true,json:async()=>({enabled:true,mode:'live',sku,amount:APPROVED_CATALOG_PRICES[sku],currency:'eur',interval:'month'})};});
  assert.equal(p.sku,sku);assert.equal(count,2);
 }
});
test('failed shared configuration is not permanently cached',async()=>{
 const original=globalThis.fetch;let count=0;
 try{
  globalThis.fetch=async()=>{count++;return count<=2?{ok:false,status:503}:{ok:true,json:async()=>ready};};
  const mod=await import('../../src/lib/public-product-offer.mjs?retry-cache-regression');
  const [a,b]=await Promise.all([mod.fetchPublicOffer('ACADEMY-STARTER'),mod.fetchPublicOfferConfig('ACADEMY-STARTER')]);
  assert.equal(a,null);assert.equal(b,null);assert.equal(count,2);
  assert.deepEqual(await mod.fetchPublicOffer('ACADEMY-STARTER'),{sku:'ACADEMY-STARTER',amount:2400,currency:'eur'});
  assert.equal(count,3);
 }finally{globalThis.fetch=original;}
});
