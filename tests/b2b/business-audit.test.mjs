import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const load=()=>import('../../src/lib/business-audit.mjs');
const process={name:'Angebote',count:40,before:30,after:12,rate:30,monthly:25,setup:150,evidence:'estimate',owner:'Office'};
test('turns the supplied process into transparent time, cost and payback estimates',async()=>{
 const {auditProcesses}=await load(), result=auditProcesses([process]);
 assert.equal(result.rows[0].hours,12);
 assert.equal(result.rows[0].gross,360);
 assert.equal(result.rows[0].net,335);
 assert.equal(result.rows[0].payback,150/335);
 assert.equal(result.total.net,335);
 assert.equal(result.rows[0].status,'model');
});
test('unknown cost is not zero, cannot produce net or payback',async()=>{
 const {auditProcesses}=await load(), result=auditProcesses([{...process,monthly:null},{...process,name:'Invoices',before:null}]);
 assert.equal(result.rows[0].net,null);
 assert.equal(result.rows[0].payback,null);
 assert.equal(result.rows[1].hours,null);
 assert.equal(result.total.net,null);
 assert.equal(result.total.unknown,2);
});
test('unprofitable workflows are separated and no fictitious payback is calculated',async()=>{
 const {auditProcesses}=await load(), result=auditProcesses([{...process,after:35},{...process,name:'Support',monthly:1000}]);
 assert.equal(result.rows[0].status,'review');
 assert.equal(result.rows[0].hours,-(40*5/60));
 assert.equal(result.rows[0].payback,null);
 assert.equal(result.rows[1].net,-640);
 assert.equal(result.rows[1].payback,null);
});
test('validates names, ranges and evidence; never invents measurements',async()=>{
 const {auditProcesses}=await load();
 for(const x of [{...process,count:-1},{...process,rate:Infinity},{...process,before:''},{...process,name:'  '},{...process,evidence:'verified'}])assert.throws(()=>auditProcesses([x]),TypeError);
 assert.throws(()=>auditProcesses([]),TypeError);
});
test('produces individualized reports and spreadsheet-safe CSV in both languages',async()=>{
 const {auditProcesses,auditReport,auditCsv}=await load();
 const result=auditProcesses([{...process,name:'=HYPERLINK("https://example.org")'}]);
 for(const locale of ['de','sr']){
  const report=auditReport(result,locale);
  assert.match(report,/DANINI Business Audit/);
  assert.match(report,/HYPERLINK/);
  assert.match(report,/335/);
  assert.match(report,locale==='de'?/Schätzung/:/procena/i);
  assert.match(auditCsv(result,locale),/"'=HYPERLINK/);
 }
});
test('existing digital audit is available through actual form, results and downloadable HTML/CSV',()=>{
 const page=readFileSync(new URL('../../src/components/BusinessCheck.astro',import.meta.url),'utf8');
 const component=readFileSync(new URL('../../src/components/BusinessProcessAudit.astro',import.meta.url),'utf8');
 const client=readFileSync(new URL('../../src/lib/business-audit-client.mjs',import.meta.url),'utf8');
 assert.match(page,/<BusinessProcessAudit locale=\{locale\}\s*\/>/);
 assert.match(component,/data-business-audit/);
 assert.match(component,/data-audit-csv/);
 assert.match(component,/data-audit-html/);
 assert.doesNotMatch(client,/fetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage/);
 assert.match(client,/textContent/);
});
