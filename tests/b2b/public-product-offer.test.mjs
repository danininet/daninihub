import test from 'node:test';
import assert from 'node:assert/strict';
import { publicOffer, fetchPublicOffer, displayOfferPrice } from '../../src/lib/public-product-offer.mjs';

const ready={enabled:true,mode:'live',sku:'ACADEMY-STARTER',amount:2400,currency:'eur'};
test('exact product and LIVE are mandatory; no test quote is exposed',()=>{
 assert.deepEqual(publicOffer('ACADEMY-STARTER',ready),{sku:'ACADEMY-STARTER',amount:2400,currency:'eur'});
 for(const payload of [{...ready,mode:'sandbox'},{...ready,enabled:false},{...ready,sku:'RFQ-10'},{...ready,amount:0},{...ready,amount:2400.5},{...ready,amount:'2400'},{...ready,currency:'usd'},null])assert.equal(publicOffer('ACADEMY-STARTER',payload),null);
 assert.equal(publicOffer('ENTRY', {...ready,sku:'ENTRY'}),null);
});
test('read-only public config uses explicit same-origin endpoint; no ready state on failure',async()=>{
 let seen;
 const fetcher=async (path,options)=>{seen={path,options};return {ok:true,json:async()=>({...ready,sku:'RFQ-10',amount:1234})}};
 assert.deepEqual(await fetchPublicOffer('RFQ-10',fetcher),{sku:'RFQ-10',amount:1234,currency:'eur'});
 assert.equal(seen.path,'/api/academy/rfq-credit/public-config');
 assert.equal(seen.options.cache,'no-store');
 assert.equal(seen.options.redirect,'error');
 assert.equal(seen.options.credentials,'omit');
 assert.equal(await fetchPublicOffer('RFQ-10',async()=>({ok:false})),null);
 assert.equal(await fetchPublicOffer('RFQ-10',async()=>{throw Error('offline')}),null);
 assert.equal(await fetchPublicOffer('ENTRY',()=>{throw Error('must not fetch')}),null);
});
test('DE/SR renders price only from validated live integer cents',()=>{
 for(const lang of ['de','sr'])assert.match(displayOfferPrice(lang,publicOffer('ACADEMY-STARTER',ready)),/24,00/);
 assert.equal(displayOfferPrice('de',null),'');
});
test('bilingual sales surfaces link the correct checkout and do not hardcode a price',async()=>{
 const {readFileSync}=await import('node:fs');
 const files=['src/pages/[locale]/akademija/starter-pack/index.astro','src/components/BusinessLanding.astro','src/pages/[locale]/wissen/produkte/index.astro'];
 const read=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
 const [starter,business,catalog]=files.map(read);
 assert.match(starter,/sku="ACADEMY-STARTER" href="#starter-pack-sandbox"/);
 assert.match(business,/id="rfq-manager"/);
 assert.match(business,/sku="RFQ-10" href="#rfq-credit-sandbox"/);
 assert.match(catalog,/business\/#rfq-manager/);
 for(const p of [starter,business,catalog])assert.doesNotMatch(p,/\b24[,.]00\s*€|\b12[,.]34\s*€/);
 const {offerDraft}=await import('../../src/lib/offer-draft.mjs');
 assert.match(offerDraft("CNC-Halter","100","4,80","25",{destination:"Essen",requestedDate:"Freitag"}).total,/505,00/);
 assert.match(offerDraft("CNC-Halter","100","","0",{requestedDate:"Freitag"}).text,/Lieferort/);
});

test('AUTO-CHECK accepts only an exact approved LIVE 29 EUR amount and exposes its own endpoint',async()=>{
 const live={enabled:true,mode:'live',sku:'AUTO-CHECK',amount:2900,amountCents:2900,currency:'eur'};
 assert.deepEqual(publicOffer('AUTO-CHECK',live),{sku:'AUTO-CHECK',amount:2900,currency:'eur'});
 for(const payload of [{...live,mode:'test'},{...live,amount:1234,amountCents:1234},{...live,amountCents:1},{...live,sku:'RFQ-10'},{...live,enabled:false}])assert.equal(publicOffer('AUTO-CHECK',payload),null);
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
 assert.match(p,/Business Office Pro/);
 assert.match(p,/Keine kostenpflichtige Mitgliedschaft buchbar/);
 assert.match(p,/Plaćeno članstvo nije dostupno za ugovaranje/);
 assert.match(p,/akademija\/builder\/#account/);
 assert.match(p,/Einzelkauf ohne Abonnement/);
 assert.match(p,/Jednokratna kupovina bez pretplate/);
});
