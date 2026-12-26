// DAN-107 isolated domain slice. Intentionally NOT mounted, no I/O, no checkout,
// no ledger, no model invocation. Caller must use existing server authentication,
// transactional order store and verified Stripe adapter before real sandbox use.
import {randomUUID} from 'node:crypto';
import legacy from '../docs/launch/autodanini-de/process-case.cjs';
import sectors from '../docs/launch/autodanini-de/sectors.cjs';
const {processCase}=legacy;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const fail=code=>{throw Object.assign(new Error(code),{code});};
const exact=(v,ks)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k)&&Object.hasOwn(Object.getOwnPropertyDescriptor(v,k),'value'));
const bounded=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max&&!/[\x00-\x1f\x7f]/.test(v);
const cents=v=>Number.isSafeInteger(v)&&v>=0&&v<=1_000_000_000;
const allowedHosts=new Set(['mobile.de','www.mobile.de','suchen.mobile.de','autoscout24.de','www.autoscout24.de','truckscout24.de','www.truckscout24.de','machineryline.de','www.machineryline.de','machineryline.com','www.machineryline.com','agriaffaires.de','www.agriaffaires.de']);
const safeSource=value=>{if(value==='')return null;let u;try{u=new URL(value)}catch{fail('invalid_source_url')}if(u.protocol!=='https:'||u.username||u.password||u.port||!allowedHosts.has(u.hostname))fail('invalid_source_url');return u.href;};
const labels={de:{documents:'Unterlagen',seller:'Verkäufer',condition:'Zustand',costs:'Kosten',notice:'Mit KI erstellt — MOCK. Angaben des Kunden, nicht unabhängig geprüft. Kein Gutachten, Rechtsrat oder VIN-Zertifikat.',support:'Bei fehlendem Ergebnis: Support mit Bestellreferenz kontaktieren.'},sr:{documents:'Dokumentacija',seller:'Prodavac',condition:'Stanje',costs:'Troškovi',notice:'Kreirano uz AI — MOCK. Podaci korisnika, nisu nezavisno provereni. Nije stručni pregled, pravni savet ni VIN sertifikat.',support:'Ako rezultat nedostaje, kontaktirati podršku sa referencom narudžbine.'}};
const fields=['documents','seller','condition','costs'];
const inputKeys=['language','listing','sourceUrl','priceCents','travelCents','budgetCents','answers'];
const sectorById=new Map(sectors.map(s=>[s.id,s]));
const partsKinds=new Set(['parts','tyres']);
const partConditions=new Set(['any','new','used','refurbished']);
function category(input){
 const extended=exact(input,[...inputKeys,'sector','parts']);
 if(!extended&&!exact(input,inputKeys))fail('invalid_input');
 const id=extended?input.sector:'cars';
 if(!sectorById.has(id))fail('invalid_input');
 let parts=null;
 if(partsKinds.has(id)){const p=input.parts;
  if(!exact(p,['equipment','specification','quantity','condition','destination'])||!bounded(p.equipment,100)||!bounded(p.specification,120)||!Number.isInteger(p.quantity)||p.quantity<1||p.quantity>10000||!partConditions.has(p.condition)||typeof p.destination!=='string'||p.destination.length>60||/[\x00-\x1f\x7f]/.test(p.destination))fail('invalid_input');
  parts={equipment:p.equipment.trim(),specification:p.specification.trim(),quantity:p.quantity,condition:p.condition,destination:p.destination.trim()};
 }else if(extended&&input.parts!==null)fail('invalid_input');
 return {id,label:sectorById.get(id)[input.language]?.[0],parts};
}
// Narrow, language-aware evidence states. Nonempty statements remain unverified;
// explicit unknown answers are open, not proof. Never reinterpret negative damage claims.
const unknownAnswer=v=>v===null||typeof v==='string'&&/^(?:nepoznato|nije poznato|nije potvrđeno|nije provereno|nedostaje|unknown|not known|nicht bekannt|unbekannt|nicht bestätigt|nicht geprüft|fehlt)[.!?]?$/iu.test(v.trim());
function validateInput(input){
 if((!exact(input,inputKeys)&&!exact(input,[...inputKeys,'sector','parts']))||!['de','sr'].includes(input.language)||!bounded(input.listing,500)||!cents(input.priceCents)||input.priceCents===0||!cents(input.travelCents)||!cents(input.budgetCents)||input.budgetCents===0||typeof input.sourceUrl!=='string'||input.sourceUrl.length>800)fail('invalid_input');
 category(input);
 const source=safeSource(input.sourceUrl);
 if(!exact(input.answers,fields)||fields.some(k=>input.answers[k]!==null&&!bounded(input.answers[k],300)))fail('invalid_answers');
 return source;
}
// Only enumerated states and an over-budget flag are eligible for optional
// external wording assistance. Raw listing, URL, identity, answers and costs
// never leave this function.
export function autoCheckQuestionFacts(input){
 validateInput(input);
 return {language:input.language,fields:Object.fromEntries(fields.map(k=>[k,unknownAnswer(input.answers[k])?'unknown':'customer_claim'])),budgetOver:input.priceCents+input.travelCents>input.budgetCents,...(input.sector&&input.sector!=='cars'?{sector:input.sector}:{})};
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
// A useful, individualized decision brief from supplied evidence only. Not a
// diagnosis, valuation, confirmation of condition or a decision to buy.
export function buyerPurchasePlan(r){
 const de=r.language==='de',L=(sr,ger)=>de?ger:sr;
 const open=r.documentation.filter(d=>d.status==='unknown').map(d=>d.field);
 const over=r.costs.budgetRemainderCents<0;
 const tasks=[];
 if(over)tasks.push({field:'budget',title:L('Poznati troškovi prelaze budžet','Bekannte Kosten überschreiten das Budget'),action:L('Ne obavezujte se dok ne razjasnite cenu i sve dodatne troškove.','Keine Zusage, bevor Preis und weitere Kosten geklärt sind.')});
 const checks={
  documents:[L('Dokumentacija pre plaćanja','Unterlagen vor der Zahlung'),L('Zatražite odgovarajuće originalne dokumente ili proverljive kopije.','Fordern Sie passende Originalunterlagen oder überprüfbare Kopien an.')],
  seller:[L('Pravo prodaje i uslovi','Verkaufsberechtigung und Bedingungen'),L('Tražite pisanu potvrdu prava na prodaju, ugovornih uslova i ukupne cene.','Lassen Sie Verkaufsberechtigung, Vertragsbedingungen und Gesamtpreis schriftlich bestätigen.')],
  condition:[L('Stanje i prikladnost','Zustand und Eignung'),L('Tražite proverljive dokaze o stanju ili kompatibilnosti; po potrebi dogovorite nezavisan pregled.','Fordern Sie nachvollziehbare Zustands- oder Kompatibilitätsnachweise an; bei Bedarf fachlich prüfen lassen.')],
  costs:[L('Ukupna cena i dodatni troškovi','Gesamtpreis und Nebenkosten'),L('Tražite pismenu ponudu sa svim dostupnim troškovima; nepoznate stavke nisu nula.','Fordern Sie ein schriftliches Angebot mit allen bekannten Kosten an; unbekannte Positionen sind nicht null.')],
 };
 for(const field of [...open,...fields.filter(k=>!open.includes(k))]){
  const [title,action]=checks[field];tasks.push({field,title,action,priority:open.includes(field)?'clarify':'verify'});
 }
 const categoryQuestion=r.sellerQuestions?.[0];
 return {state:over?'budget_hold':open.length?'evidence_hold':'verify_before_commitment',
  headline:over?L('Prvo razjasnite budžet','Zuerst Budget klären'):open.length?L('Prvo razjasnite otvorene dokaze','Zuerst offene Nachweise klären'):L('Navodi su popunjeni, ali nisu provereni','Angaben liegen vor, sind aber nicht verifiziert'),
  openCount:open.length,knownSubtotalCents:r.costs.knownSubtotalCents,budgetRemainderCents:r.costs.budgetRemainderCents,
  next:L('Prikupite pisane odgovore, proverite dokaze i tek potom odlučite da li nastavljate kupovinu.','Schriftliche Antworten einholen, Nachweise prüfen und erst dann über den Kauf entscheiden.'),
  categoryQuestion:typeof categoryQuestion==='string'?categoryQuestion:null,tasks};
}
export function prepareAutoCheckMock(actor,input,ai){
 const ownerId=owner(actor);
 const source=validateInput(input); // reference only: absolutely no URL fetch
 const cat=category(input);
 const work=processCase({schema:'autodanini.case.v1',locale:input.language,service:'online',sector:cat.id,listing:input.listing,parts:cat.parts});
 const questions=validateAI(ai,input.language);
 const total=input.priceCents+input.travelCents; const lang=labels[input.language];
 const report={schema:'autodanini.autocheck.mock.v1',mode:'MOCK',language:input.language,category:{id:cat.id,label:cat.label},parts:cat.parts,listing:input.listing.trim(),source:{url:source,verification:'customer_supplied_not_verified'},questions,documentation:fields.map(k=>({field:k,label:lang[k],value:input.answers[k],status:unknownAnswer(input.answers[k])?'unknown':'customer_claim'})),costs:{currency:'EUR',priceCents:input.priceCents,travelCents:input.travelCents,knownSubtotalCents:total,budgetRemainderCents:input.budgetCents-total,unpricedCosts:'unknown',complete:false},sellerQuestions:work.workItems[1].result.sellerQuestions,notice:lang.notice,support:lang.support};
 report.purchasePlan=buyerPurchasePlan(report);
 return {id:randomUUID(),ownerId,mode:'MOCK',status:'prepared',report,coreReference:work.reference};
}
// Real personalized preparation: exact buyer inputs, no independent inspection
// or model claim. The actual validated model questions are reserved/generated
// separately before any live checkout; no MOCK result is sold.
export function prepareAutoCheckCommercial(actor,input){
 const d=prepareAutoCheckMock(actor,input,makeAutoCheckFixtureQuestions(input)),r=d.report;
 const notice=r.language==='de'?'Mit KI erstellt, Angaben des Kunden nicht unabhängig verifiziert. Kein Gutachten, Rechtsrat oder FIN-Zertifikat.':'Kreirano uz AI, podaci kupca nisu nezavisno provereni. Nije stručni pregled, pravni savet ni VIN sertifikat.';
 return {...d,mode:'LIVE_DOSSIER',report:{...r,mode:'LIVE_DOSSIER',schema:'autodanini.autocheck.dossier.v1',questions:[],notice}};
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
