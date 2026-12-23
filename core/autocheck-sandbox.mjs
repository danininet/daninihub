// DAN-107 isolated domain slice. Intentionally NOT mounted, no I/O, no checkout,
// no ledger, no model invocation. Caller must use existing server authentication,
// transactional order store and verified Stripe adapter before real sandbox use.
import {randomUUID} from 'node:crypto';
import legacy from '../docs/launch/autodanini-de/process-case.cjs';
const {processCase}=legacy;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const fail=code=>{throw Object.assign(new Error(code),{code});};
const exact=(v,ks)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k)&&Object.hasOwn(Object.getOwnPropertyDescriptor(v,k),'value'));
const bounded=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max&&!/[\x00-\x1f\x7f]/.test(v);
const cents=v=>Number.isSafeInteger(v)&&v>=0&&v<=1_000_000_000;
const allowedHosts=new Set(['mobile.de','www.mobile.de','suchen.mobile.de','autoscout24.de','www.autoscout24.de']);
const safeSource=value=>{if(value==='')return null;let u;try{u=new URL(value)}catch{fail('invalid_source_url')}if(u.protocol!=='https:'||u.username||u.password||u.port||!allowedHosts.has(u.hostname))fail('invalid_source_url');return u.href;};
const labels={de:{documents:'Unterlagen',seller:'Verkäufer',condition:'Zustand',costs:'Kosten',notice:'Mit KI erstellt — MOCK. Angaben des Kunden, nicht unabhängig geprüft. Kein Gutachten, Rechtsrat oder VIN-Zertifikat.',support:'Bei fehlendem Ergebnis: Support mit Bestellreferenz kontaktieren.'},sr:{documents:'Dokumentacija',seller:'Prodavac',condition:'Stanje',costs:'Troškovi',notice:'Kreirano uz AI — MOCK. Podaci korisnika, nisu nezavisno provereni. Nije stručni pregled, pravni savet ni VIN sertifikat.',support:'Ako rezultat nedostaje, kontaktirati podršku sa referencom narudžbine.'}};
const fields=['documents','seller','condition','costs'];
// Narrow, language-aware evidence states. Nonempty statements remain unverified;
// explicit unknown answers are open, not proof. Never reinterpret negative damage claims.
const unknownAnswer=v=>v===null||typeof v==='string'&&/^(?:nepoznato|nije poznato|nije potvrđeno|nije provereno|nedostaje|unknown|not known|nicht bekannt|unbekannt|nicht bestätigt|nicht geprüft|fehlt)[.!?]?$/iu.test(v.trim());
function validateInput(input){
 if(!exact(input,['language','listing','sourceUrl','priceCents','travelCents','budgetCents','answers'])||!['de','sr'].includes(input.language)||!bounded(input.listing,500)||!cents(input.priceCents)||input.priceCents===0||!cents(input.travelCents)||!cents(input.budgetCents)||input.budgetCents===0||typeof input.sourceUrl!=='string'||input.sourceUrl.length>800)fail('invalid_input');
 const source=safeSource(input.sourceUrl);
 if(!exact(input.answers,fields)||fields.some(k=>input.answers[k]!==null&&!bounded(input.answers[k],300)))fail('invalid_answers');
 return source;
}
// Only enumerated states and an over-budget flag are eligible for optional
// external wording assistance. Raw listing, URL, identity, answers and costs
// never leave this function.
export function autoCheckQuestionFacts(input){
 validateInput(input);
 return {language:input.language,fields:Object.fromEntries(fields.map(k=>[k,unknownAnswer(input.answers[k])?'unknown':'customer_claim'])),budgetOver:input.priceCents+input.travelCents>input.budgetCents};
}
const fixtureQuestions={
 sr:{documents:'Koja originalna dokumenta postoje?',seller:'Kako prodavac može pisano dokazati pravo prodaje?',condition:'Koji poznati nedostaci i servisni dokazi mogu biti potvrđeni?',costs:'Koji dodatni troškovi još nisu potvrđeni?',over:'Poznati međuzbir prelazi budžet. Šta konkretno još treba uračunati?'},
 de:{documents:'Welche Originalunterlagen liegen vor?',seller:'Wie kann der Verkäufer seine Verkaufsberechtigung schriftlich belegen?',condition:'Welche bekannten Mängel und Wartungsnachweise lassen sich belegen?',costs:'Welche zusätzlichen Kosten sind noch nicht bestätigt?',over:'Die bekannte Zwischensumme übersteigt das Budget. Welche weiteren Kosten fehlen?'}
};
export function makeAutoCheckFixtureQuestions(input){
 const f=autoCheckQuestionFacts(input), words=fixtureQuestions[f.language];
 const priority=[...(f.budgetOver?['costs']:[]),...fields.filter(k=>f.fields[k]==='unknown'),...fields];
 const selected=[...new Set(priority)].slice(0,3);
 return {mode:'MOCK',language:f.language,questions:selected.map(field=>({field,text:field==='costs'&&f.budgetOver?words.over:words[field]}))};
}
function owner(actor){if(actor?.authenticated!==true||!uuid.test(actor.userId||''))fail('verified_identity_required');return actor.userId;}
function owns(actor,order){if(owner(actor)!==order?.ownerId)fail('not_found');}
function validateAI(ai,locale){
 // The fixture is marked MOCK; real model outputs may not be passed off as this.
 if(!exact(ai,['mode','language','questions'])||ai.mode!=='MOCK'||ai.language!==locale||!Array.isArray(ai.questions)||ai.questions.length<1||ai.questions.length>3)fail('model_result_unavailable');
 const seen=new Set();return ai.questions.map(q=>{if(!exact(q,['field','text'])||!fields.includes(q.field)||seen.has(q.field)||!bounded(q.text,250))fail('invalid_model_result');seen.add(q.field);return {field:q.field,text:q.text.trim()};});
}
export function prepareAutoCheckMock(actor,input,ai){
 const ownerId=owner(actor);
 const source=validateInput(input); // reference only: absolutely no URL fetch
 const work=processCase({schema:'autodanini.case.v1',locale:input.language,service:'online',sector:'cars',listing:input.listing,parts:null});
 const questions=validateAI(ai,input.language);
 const total=input.priceCents+input.travelCents; const lang=labels[input.language];
 const report={schema:'autodanini.autocheck.mock.v1',mode:'MOCK',language:input.language,listing:input.listing.trim(),source:{url:source,verification:'customer_supplied_not_verified'},questions,documentation:fields.map(k=>({field:k,label:lang[k],value:input.answers[k],status:unknownAnswer(input.answers[k])?'unknown':'customer_claim'})),costs:{currency:'EUR',priceCents:input.priceCents,travelCents:input.travelCents,knownSubtotalCents:total,budgetRemainderCents:input.budgetCents-total,unpricedCosts:'unknown',complete:false},sellerQuestions:work.workItems[1].result.sellerQuestions,notice:lang.notice,support:lang.support};
 return {id:randomUUID(),ownerId,mode:'MOCK',status:'prepared',report,coreReference:work.reference};
}
export function prepareMockOrder(actor,draft,config){
 owns(actor,draft);if(draft.mode!=='MOCK'||draft.status!=='prepared'||config?.mode!=='MOCK'||typeof config.account!=='string'||!config.account.startsWith('acct_fixture_')||typeof config.priceId!=='string'||!config.priceId.startsWith('price_fixture_'))fail('mock_only');
 return {...structuredClone(draft),orderId:randomUUID(),sku:'AUTO-CHECK',priceId:config.priceId,account:config.account,amount:2900,currency:'eur',status:'pending',intent:null,eventIds:[],deliveryCount:0};
}
// Accepted input is a verified *normalised* fixture event from the test adapter.
// A real Stripe adapter must verify the raw signature and provider-side intent,
// checkout/line item/price, account and refund state. Do not mount this reducer.
export function applyVerifiedMockEvent(order,event){
 if(order?.mode!=='MOCK'||!exact(event,['mode','id','type','account','orderId','ownerId','sku','priceId','amount','currency','intent'])||event.mode!=='MOCK_VERIFIED'||!bounded(event.id,100)||!bounded(event.intent,100)||!event.intent.startsWith('pi_fixture_')||event.account!==order.account||event.orderId!==order.orderId||event.ownerId!==order.ownerId||event.sku!==order.sku||event.priceId!==order.priceId||event.amount!==order.amount||event.currency!==order.currency||!['succeeded','failed','refunded'].includes(event.type))fail('event_mismatch');
 if(order.eventIds.includes(event.id))return order;
 if(order.intent!==null&&order.intent!==event.intent)fail('intent_mismatch');
 if(order.eventIds.length>=32)fail('review_required');
 const next={...order,intent:event.intent,eventIds:[...order.eventIds,event.id]};
 if(event.type==='refunded'){next.status='revoked';return next;}
 if(order.status==='revoked')return next;
 if(event.type==='failed'){if(order.status!=='paid')next.status='payment_failed';return next;}
 if(order.status!=='paid'){next.status='paid';next.deliveryCount=1;}
 return next;
}
export function readMockResult(actor,order){owns(actor,order);if(order.mode!=='MOCK'||order.status!=='paid')fail('entitlement_required');return {orderId:order.orderId,report:structuredClone(order.report)};}
