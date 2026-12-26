import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {prepareInquiryQueue,queueCsv,queueText} from '../../scripts/business-setup-inquiry.mjs';
const example=JSON.parse(readFileSync(new URL('../../docs/products/setup-inquiry/example.json',import.meta.url)));
test('SETUP uses existing Core and places real reviewed intent above incomplete and expired cases',()=>{
 const r=prepareInquiryQueue(example);
 assert.deepEqual(r.result.items.map(i=>[i.key,i.qualified,i.next]),[['inbound:request-a',true,'prepare_for_review'],['inbound:request-b',false,'research_only'],['official_portal:request-c',false,'archive']]);
 assert.equal(r.result.items[0].score,100); assert.equal(r.result.duplicateCount,1); assert.equal(r.usage.ai_calls,0);
 assert(r.result.items.every(i=>i.externalCommunication==='not_authorized'));
 assert.equal(prepareInquiryQueue(example).idempotency_key,r.idempotency_key);
 assert.match(queueCsv(r,'de'),/Zur manuellen Prüfung vorbereiten/);
 assert.match(queueText(r,'sr'),/Pripremiti za ručnu proveru/);
});
test('unknown contact field and invalid batch fail without output',()=>{
 assert.throws(()=>prepareInquiryQueue({...example,signals:[{...example.signals[0],email:'not-used@example.invalid'}]}),/invalid_input/);
 assert.throws(()=>prepareInquiryQueue({...example,batch:'=BAD'}),/invalid_batch/);
 assert.throws(()=>queueCsv(prepareInquiryQueue(example),'xx'),/invalid_locale/);
});
test('CLI creates actual localized CSV and text and audit, refuses existing destination',()=>{
 const base=mkdtempSync(join(tmpdir(),'business-setup-')); try{
 const dest=join(base,'result');
 const args=['scripts/business-setup-inquiry.mjs','docs/products/setup-inquiry/example.json',dest];
 const result=spawnSync(process.execPath,args,{encoding:'utf8'}); assert.equal(result.status,0,result.stderr);
 for(const f of ['queue-de.csv','queue-sr.csv','queue-de.txt','queue-sr.txt','audit.json']) assert(existsSync(join(dest,f)));
 const audit=JSON.parse(readFileSync(join(dest,'audit.json'),'utf8'));
 assert.equal(audit.usage.model,null); assert.equal(audit.usage.ai_calls,0);
 assert.equal(spawnSync(process.execPath,args,{encoding:'utf8'}).status,1);
 }finally{rmSync(base,{recursive:true,force:true})}
});
