'use strict';
const assert=require('node:assert/strict'),{processCase}=require('./process-case.cjs'),sectors=require('./sectors.cjs');
const base={schema:'autodanini.case.v1',locale:'sr',service:'online',sector:'cars',listing:'Testni fiktivni oglas 8900 EUR',parts:null,campaign:{utm_source:'test',private:'secret'},referral:'REF-TEST'};
for(const locale of ['sr','de'])for(const sector of sectors)for(const service of ['online','seller','inspection']){
 const parts=['parts','tyres'].includes(sector.id)?{equipment:'Test vehicle',specification:'OEM-TEST',quantity:1,condition:'any',destination:'SR'}:null;
 const x={...base,locale,sector:sector.id,service,parts,listing:parts?'':base.listing};
 const w=processCase({...x,payment:'paid',externalCommunication:'authorized',sellerQuestion:'untrusted'});
 assert.equal(w.workItems.length,4);assert.equal(w.reference,processCase(x).reference);
 assert.equal(w.externalCommunication,'not_authorized');assert.equal(w.payment,'not_verified');assert.equal(w.workItems[3].state,'blocked_pending_owner_approval');assert.ok(!w.source.campaign.private);
}
for(const listing of ['','short','javascript:alert(1234)','https://user:pass@example.com/vehicle','ftp://example.com/vehicle','https:example.com'])assert.throws(()=>processCase({...base,listing}));
assert.throws(()=>processCase({...base,sector:'tyres',parts:{equipment:'test',specification:'x',quantity:0,condition:'any',destination:''}}));assert.throws(()=>processCase({...base,service:'free'}));
console.log('PASS 54 combinations (2 locales × 9 categories × 3 services), invalid input, stable reference, access/charge/send gates, tracking allowlist');
