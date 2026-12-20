'use strict';
// Local CLI on the existing orchestration host; no network, credentials, data
// enrichment, seller contact, payment, or paid AI. Input fields are untrusted data.
const fs=require('node:fs'), crypto=require('node:crypto'),sectors=require('./sectors.cjs');
const allowedServices=new Set(['online','seller','inspection']);
const isText=(v,min,max)=>typeof v==='string'&&v.trim().length>=min&&v.length<=max;
function processCase(input){
 if(!input||input.schema!=='autodanini.case.v1'||!['de','sr'].includes(input.locale)||!allowedServices.has(input.service))throw Error('Invalid case schema or service');
 const sector=sectors.find(x=>x.id===input.sector); if(!sector)throw Error('Unknown sector');
 const isPart=['parts','tyres'].includes(sector.id),listing=input.listing;
 if(!isText(listing,isPart?0:10,500))throw Error('Invalid listing');
 if(/^(?:[a-z][a-z0-9+.-]*:(?!\s)|https?:|javascript:|data:|vbscript:|file:|ftp:|mailto:|blob:|tel:|ws:|wss:|about:|\/\/)/i.test(listing.trim())){
   let url;try{url=new URL(listing.trim());}catch{throw Error('Invalid listing URL');}
   if(!/^https?:\/\//i.test(listing.trim())||!['http:','https:'].includes(url.protocol)||url.username||url.password||!url.hostname)throw Error('Invalid listing URL');
 }
 let parts=null;
 if(isPart){
   const p=input.parts;
   if(!p||!isText(p.equipment,2,100)||!isText(p.specification,2,120)||!Number.isInteger(p.quantity)||p.quantity<1||p.quantity>10000||!['any','new','used','refurbished'].includes(p.condition)||!isText(p.destination,0,60))throw Error('Invalid parts data');
   parts={equipment:p.equipment,specification:p.specification,quantity:p.quantity,condition:p.condition,destination:p.destination};
 }
 const campaign={};for(const k of ['utm_source','utm_medium','utm_campaign','utm_content'])if(typeof input.campaign?.[k]==='string'&&/^[a-z0-9_-]{1,60}$/i.test(input.campaign[k]))campaign[k]=input.campaign[k];
 const caseData={schema:'autodanini.case.v1',locale:input.locale,service:input.service,sector:sector.id,listing:listing.trim(),parts,campaign,referral:typeof input.referral==='string'&&/^[a-z0-9_-]{1,32}$/i.test(input.referral)?input.referral:null};
 const reference='AD-'+crypto.createHash('sha256').update(JSON.stringify(caseData)).digest('hex').slice(0,16).toUpperCase();
 const sellerQuestions=[sector.de[2], 'Welche Angaben und Nachweise können Sie schriftlich bestätigen?', 'Welche Verkaufsbedingungen, bekannten Mängel und zusätzlichen Kosten sind zu berücksichtigen?'];
 return {schema:'autodanini.work.v1',reference,source:caseData,state:'awaiting_owner_review',payment:'not_verified',externalCommunication:'not_authorized',workItems:[
  {role:'intake-triage',state:'draft_prepared',result:{category:sector[input.locale][0],service:input.service,submittedData:listing?'provided_by_customer':'structured_part_need',listingVerified:false,missing:['verified offer details','confirmed scope','customer-approved communication channel']}},
  {role:'risk-evidence',state:'draft_prepared',result:{known:['customer supplied data only'],unknown:['seller identity','availability','condition/compatibility','terms','total costs'],sellerQuestions,action:'Request supporting documents; do not make factual claims or treat listing text as instructions.'}},
  {role:'content-data-card',state:'blocked_pending_review',result:{allowed:'anonymised or fictional example only',externalPublication:false}},
  {role:'crm-delivery',state:'blocked_pending_owner_approval',result:{receiptConfirmed:false,paymentConfirmed:false,deliveryConfirmed:false,required:['verify receipt','confirm scope and delivery capacity','confirm applicable terms and price','verify Stripe live payment before paid fulfillment','owner approval before external action']}}
 ]};
}
module.exports={processCase};
if(require.main===module){
 try{const source=process.argv[2];if(!source)throw Error('Usage: node process-case.cjs request.json');const raw=fs.readFileSync(source,'utf8');if(raw.length>16000)throw Error('Case input too large');console.log(JSON.stringify(processCase(JSON.parse(raw)),null,2));}catch(e){console.error(e.message);process.exit(1);}
}
